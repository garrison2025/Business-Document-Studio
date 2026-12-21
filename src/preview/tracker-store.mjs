import {checkDepositReferences} from "./core/advance-payment.mjs";
import {invoiceKey} from "./core/tracker-csv.mjs";
import {migrateLegacy} from "./workspace-migration.mjs";
import {openEnabledCleaningQuoteWorkspace} from "./core/r51-storage-compat.mjs";
import {mergeBackup,parseBackup} from "./core/backup.mjs";
import {moveDeposit,validateAllocationPairs,createTrackedInvoice,addTrackedEvent,voidTrackedInvoice} from "./core/tracker.mjs";
// Store one record per invoice. Unique business+number index rejects duplicate invoices;
// update within a single readwrite transaction, with revision checks across tabs.
function openLegacy(){return new Promise((resolve,reject)=>{const r=indexedDB.open("bds-private-tracker",4);r.onupgradeneeded=e=>{const db=r.result;if(e.oldVersion<1){const s=db.createObjectStore("invoices",{keyPath:"id"});s.createIndex("businessNumber",["businessKey","numberKey"],{unique:true})}if(e.oldVersion<2){r.transaction.objectStore("invoices").createIndex("sourceRoot","sourceRoot",{unique:true});const s=db.createObjectStore("documents",{keyPath:"id"});s.createIndex("workflowKey","workflowKey",{unique:true});s.createIndex("sourceDocumentId","sourceDocumentId")}if(e.oldVersion<3)db.createObjectStore("operations",{keyPath:"id"});if(e.oldVersion<4){db.createObjectStore("entries",{keyPath:"key"});db.createObjectStore("workspace")}};r.onsuccess=async()=>{const db=r.result;db.onversionchange=()=>db.close();try{await migrateLegacy(db);resolve(db)}catch(e){db.close();reject(e)}};r.onerror=()=>reject(r.error);r.onblocked=()=>reject(Error("Storage blocked by another tab"))})}
async function open(){
 try{return await openLegacy()}
 catch(e){if(e?.name!=="VersionError")throw e}
 return openEnabledCleaningQuoteWorkspace();
}
async function tx(mode,operation,withDocuments=false){const db=await open();try{return await new Promise((resolve,reject)=>{const t=db.transaction(withDocuments?["documents","invoices"]:"invoices",mode),s=t.objectStore("invoices");let result,err;const fail=e=>{err=e;try{t.abort()}catch{reject(e)}};t.oncomplete=()=>resolve(result);t.onabort=()=>reject(err||t.error||Error("Storage transaction aborted"));t.onerror=()=>{};try{operation(s,v=>result=v,fail)}catch(e){fail(e)}})}finally{db.close()}}
function allInvoices(){return tx("readonly",(s,done,fail)=>{const r=s.getAll();r.onsuccess=()=>done(r.result);r.onerror=()=>fail(r.error)})}
function saveIssued(input,asOf){const record=createTrackedInvoice(input,crypto.randomUUID(),asOf);record.businessKey=record.business.normalize("NFKC").toLowerCase();record.numberKey=record.number.normalize("NFKC").toLowerCase();return tx("readwrite",(s,done,fail)=>{const r=s.add(record);r.onsuccess=()=>done(record);r.onerror=()=>fail(Error(r.error?.name==="ConstraintError"?"Invoice number already exists for this business.":"Invoice could not be saved."))})}
// Serialize tracker writes with deposits saved by the industry editor in another tab.
function withDepositCheck(store,rows,fail,commit){
 const request=store.transaction.objectStore("documents").getAll();
 request.onerror=()=>fail(request.error);
 request.onsuccess=()=>{
  try{checkDepositReferences(request.result,rows);commit()}catch(error){fail(error)}
 };
}
function recordEvent(id,revision,event,asOf){
 const check=event.kind==="payment"&&typeof event.reference==="string"&&!!event.reference.trim();
 return tx("readwrite",(s,done,fail)=>{
  const r=s.get(id);
  r.onerror=()=>fail(r.error);
  r.onsuccess=()=>{
   try{
    const v=r.result;
    if(!v||v.revision!==revision)throw Error("Invoice changed in another tab. Refresh and retry.");
    if(event.kind==="credit"&&(typeof event.reason!=="string"||!event.reason.trim()||typeof event.reference!=="string"||!event.reference.trim()))throw Error("Credit note number and reason are required.");
    const next=addTrackedEvent(v,{...event,id:crypto.randomUUID()},asOf);
    const write=()=>{const w=s.put(next);w.onsuccess=()=>done(next);w.onerror=()=>fail(w.error)};
    if(!check)return write();
    const all=s.getAll();
    all.onerror=()=>fail(all.error);
    all.onsuccess=()=>{
     const deposits=all.result.map(row=>({...row,events:row.events.filter(e=>e.advanceDocumentId!==undefined)}));
     withDepositCheck(s,[...deposits,{...next,events:[next.events.at(-1)]}],fail,write);
    };
   }catch(e){fail(e)}
  };
 },check);
}
function importBackup(raw,asOf){
 const incoming=parseBackup(raw,asOf);
 return tx("readwrite",(s,done,fail)=>{
  const q=s.getAll();
  q.onerror=()=>fail(q.error);
  q.onsuccess=()=>{
   try{
    const rows=mergeBackup(q.result,incoming);
    withDepositCheck(s,[...q.result,...rows],fail,()=>{
     for(const row of rows){const w=s.add(row);w.onerror=()=>fail(w.error)}
     done(rows.length);
    });
   }catch(e){fail(e)}
  };
 },true);
}
export {open,allInvoices,saveIssued,recordEvent,importBackup};

async function voidInvoice(id,revision,details,asOf){
 const db=await open();
 try{return await new Promise((resolve,reject)=>{
  const t=db.transaction(["invoices","documents"],"readwrite"),invoices=t.objectStore("invoices"),documents=t.objectStore("documents");let result,error;
  const fail=e=>{error=e;try{t.abort()}catch{reject(e)}};
  const q=(r,fn)=>{r.onerror=()=>fail(r.error);r.onsuccess=()=>{try{fn(r.result)}catch(e){fail(e)}}};
  t.oncomplete=()=>resolve(result);t.onabort=()=>reject(error||t.error||Error("Void transaction aborted"));
  q(invoices.get(id),old=>{
   const next=voidTrackedInvoice(old,revision,details,asOf),write=()=>q(invoices.put(next),()=>{result=next});
   if(!old.sourceDocumentId){write();return}
   q(documents.get(old.sourceDocumentId),doc=>{
    if(!doc){write();return} // tracker-only imports may have a detached source
    if(doc.status!=="issued"||doc.trackerId!==old.id||doc.rootId!==old.sourceRoot||doc.voidInfo)throw Error("Linked invoice state mismatch.");
    const commit=()=>q(documents.put({...doc,voidInfo:next.voidInfo}),write);
    if(doc.industryInput?.mode!=="progress")return commit();
    q(documents.getAll(),records=>{if(records.some(r=>r.priorProgressId===doc.id))throw Error("Resolve the linked later billing period before voiding its prior invoice.");commit()});
   });
  });
 })}finally{db.close()}
}
export {voidInvoice};

function addCsvInvoices(inputs,asOf){
 if(!Array.isArray(inputs)||!inputs.length||inputs.length>1000)throw Error("No valid CSV rows to import.");
 const rows=inputs.map(input=>{const r=createTrackedInvoice(input,crypto.randomUUID(),asOf);r.businessKey=r.business.normalize("NFKC").toLowerCase();r.numberKey=r.number.normalize("NFKC").toLowerCase();return r});
 return tx("readwrite",(store,done,fail)=>{
  const req=store.getAll();req.onerror=()=>fail(req.error);
  req.onsuccess=()=>{try{
   const known=new Set(req.result.map(invoiceKey));
   for(const row of rows){const key=invoiceKey(row);if(known.has(key))throw Error("An invoice already exists. Preview the CSV again; nothing was imported.");known.add(key)}
   for(const row of rows){const write=store.add(row);write.onerror=()=>fail(write.error)}
   done(rows.length);
  }catch(e){fail(e)}};
 });
}
export {addCsvInvoices};

export function applyDeposit(source,target,request,day){
 return tx("readwrite",(s,done,fail)=>{
  const all=s.getAll();
  all.onerror=()=>fail(all.error);
  all.onsuccess=()=>{
   try{
    const rows=all.result,a=rows.find(r=>r.id===source.id),b=rows.find(r=>r.id===target.id);
    if(!a||!b)throw Error("Reopen both invoices.");
    const [left,right]=moveDeposit(a,b,request,day);
    if(left===a&&right===b)return done(false);
    if(a.revision!==source.revision||b.revision!==target.revision)throw Error("An invoice changed. Refresh and review both balances.");
    validateAllocationPairs([...rows.filter(r=>r!==a&&r!==b),left,right]);
    for(const row of [left,right]){const w=s.put(row);w.onerror=()=>fail(w.error)}
    done(true);
   }catch(e){fail(e)}
  };
 });
}

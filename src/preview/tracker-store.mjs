import {hasLinkedCredits,assertLinkedSource} from "./core/linked-credit.mjs";
import {assertProgressVoid} from "./core/industry-workflow.mjs";
import {assertPaymentReference,assertDepositMerge} from "./core/deposit-references.mjs";
import {protectReplacementNumbers} from "./core/formal-replacement.mjs";
import {invoiceKey} from "./core/tracker-csv.mjs";
import {migrateLegacy} from "./workspace-migration.mjs";
import * as backup from "./core/backup.mjs";
const {mergeBackup,parseBackup}=backup;
import {createTrackedInvoice,addTrackedEvent,voidTrackedInvoice,previewTrackedCredit} from "./core/tracker.mjs";
// Store one record per invoice. Unique business+number index rejects duplicate invoices;
// update within a single readwrite transaction, with revision checks across tabs.
export const workspaceDbVersion=9;
const incompatible=()=>Error("Workspace files are from different versions. Reload the latest workspace; saved data has not been removed.");
function open(){return Promise.reject(incompatible());} // Previous module versions must never open a new schema through this legacy entry point.
function openReplacementWorkspace(){return new Promise((resolve,reject)=>{const r=indexedDB.open("bds-private-tracker",9);r.onupgradeneeded=e=>{const db=r.result;if(e.oldVersion<1){const s=db.createObjectStore("invoices",{keyPath:"id"});s.createIndex("businessNumber",["businessKey","numberKey"],{unique:true})}if(e.oldVersion<2){r.transaction.objectStore("invoices").createIndex("sourceRoot","sourceRoot",{unique:true});const s=db.createObjectStore("documents",{keyPath:"id"});s.createIndex("workflowKey","workflowKey",{unique:true});s.createIndex("sourceDocumentId","sourceDocumentId")}if(e.oldVersion<3)db.createObjectStore("operations",{keyPath:"id"});if(e.oldVersion<4){db.createObjectStore("entries",{keyPath:"key"});db.createObjectStore("workspace")}if(e.oldVersion<5){r.transaction.objectStore("documents").createIndex("replacementOriginal","formalReplacement.originalId",{unique:true});r.transaction.objectStore("invoices").createIndex("replacementNumber","numberKey")}};r.onsuccess=async()=>{const db=r.result;db.onversionchange=()=>db.close();try{await migrateLegacy(db);resolve(db)}catch(e){db.close();reject(e)}};r.onerror=()=>reject(r.error?.name==="VersionError"?Error("This workspace is newer than this page. Reload the latest workspace; existing data has not been removed."):r.error);r.onblocked=()=>reject(Error("Close older workspace tabs before retrying. Existing data has not been removed."))})}
async function tx(mode,operation,withDocuments=false){const db=await openReplacementWorkspace();try{return await new Promise((resolve,reject)=>{const t=db.transaction(withDocuments?["documents","invoices"]:"invoices",mode),s=t.objectStore("invoices");let result,err;const fail=e=>{err=e;try{t.abort()}catch{reject(e)}};t.oncomplete=()=>resolve(result);t.onabort=()=>reject(err||t.error||Error("Storage transaction aborted"));t.onerror=()=>{};try{operation(s,v=>result=v,fail,withDocuments?t.objectStore("documents"):null)}catch(e){fail(e)}})}finally{db.close()}}
function readWorkspaceInvoicesV9(){return tx("readonly",(s,done,fail)=>{const r=s.getAll();r.onsuccess=()=>done(r.result);r.onerror=()=>fail(r.error)})}
async function readWorkspaceInvoices(){const rows=await readWorkspaceInvoicesV9();if(rows.some(hasLinkedCredits))throw incompatible();return rows;}
async function allInvoices(){const rows=await readWorkspaceInvoices();if(rows.some(r=>r.formalReplacement))throw incompatible();return rows;}
function saveIssued(input,asOf){const record=createTrackedInvoice(input,crypto.randomUUID(),asOf);record.businessKey=record.business.normalize("NFKC").toLowerCase();record.numberKey=record.number.normalize("NFKC").toLowerCase();return tx("readwrite",(s,done,fail)=>{const c=s.index("replacementNumber").getAll(record.numberKey);c.onerror=()=>fail(c.error);c.onsuccess=()=>{try{protectReplacementNumbers(c.result,[record]);const r=s.add(record);r.onsuccess=()=>done(record);r.onerror=()=>fail(Error(r.error?.name==="ConstraintError"?"Invoice number already exists for this business.":"Invoice could not be saved."))}catch(e){fail(e)}}})}
function recordEvent(id,revision,event,asOf){return tx("readwrite",(s,done,fail,docs)=>{
 const q=(r,fn)=>{r.onerror=()=>fail(r.error);r.onsuccess=()=>{try{fn(r.result)}catch(e){fail(e)}}};
 q(s.get(id),v=>{
  if(!v||v.revision!==revision)throw Error("Invoice changed in another tab. Refresh and retry.");
  if(event.kind==="credit"&&(typeof event.reason!=="string"||!event.reason.trim()||typeof event.reference!=="string"||!event.reference.trim()))throw Error("Credit note number and reason are required.");
  const apply=doc=>{
  const next=addTrackedEvent(v,{...event,id:crypto.randomUUID()},asOf,{sourceDocument:doc}),candidate=next.events.at(-1);
  const write=()=>q(s.put(next),()=>done(next));
  if(candidate.kind!=="payment"||!candidate.reference?.trim()){write();return;}
  q(docs.getAll(),documents=>q(s.getAll(),invoices=>{assertPaymentReference({...candidate,business:v.business,currency:v.currency},documents,invoices);write()}));
  };
  if(event.linkedItems!==undefined||hasLinkedCredits(v)){
   if(!v.sourceDocumentId)throw Error("Original invoice must be saved in the library");
   q(docs.get(v.sourceDocumentId),doc=>apply(doc));
  }else apply(null);
 });
},true)}
function importBackup(raw,asOf){if(backup.trackerBackupCompatibility!==2)throw incompatible();const incoming=parseBackup(raw,asOf);return tx("readwrite",(s,done,fail,docs)=>{
 const q=(r,fn)=>{r.onerror=()=>fail(r.error);r.onsuccess=()=>{try{fn(r.result)}catch(e){fail(e)}}};
 q(s.getAll(),existing=>q(docs.getAll(),documents=>{
  assertDepositMerge(documents,existing,[],incoming);
  const rows=mergeBackup(existing,incoming);for(const row of rows)q(s.add(row),()=>{});done(rows.length);
 }));
},true)}
export {open,openReplacementWorkspace,allInvoices,readWorkspaceInvoices,readWorkspaceInvoicesV9,saveIssued,recordEvent,importBackup};

async function voidInvoice(id,revision,details,asOf){
 const db=await openReplacementWorkspace();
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
    q(documents.getAll(),records=>{assertProgressVoid(records,doc.id,next.voidInfo.date);commit()});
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
   protectReplacementNumbers(req.result,rows);
   const known=new Set(req.result.map(invoiceKey));
   for(const row of rows){const key=invoiceKey(row);if(known.has(key))throw Error("An invoice already exists. Preview the CSV again; nothing was imported.");known.add(key)}
   for(const row of rows){const write=store.add(row);write.onerror=()=>fail(write.error)}
   done(rows.length);
  }catch(e){fail(e)}};
 });
}
export {addCsvInvoices};

export function linkedCreditContext(id,revision){return tx("readonly",(invoices,done,fail,docs)=>{
 const r=invoices.get(id);r.onerror=()=>fail(r.error);r.onsuccess=()=>{
  try{const record=r.result;if(!record||record.revision!==revision||!record.sourceDocumentId)throw Error("Refresh and select an invoice saved in the library");
   const d=docs.get(record.sourceDocumentId);d.onerror=()=>fail(d.error);d.onsuccess=()=>{try{assertLinkedSource(record,d.result);done({record,sourceDocument:d.result})}catch(e){fail(e)}};
  }catch(e){fail(e)}
 };
},true)}

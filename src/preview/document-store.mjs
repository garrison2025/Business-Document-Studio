import {recordDeposit,depositEvent,depositKey} from "./core/advance-payment.mjs";
import {addTrackedEvent} from "./core/tracker.mjs";
import {startWorkOrder,updateWork,convertWork} from "./core/work-workflow.mjs";
import {quoteLocked,transitionQuote} from "./core/quote-lifecycle.mjs";
import {progressContinuation,checkProgressContinuation,canonicalIndustry,newIndustry,reviseIndustry,deriveIndustry} from "./core/industry-workflow.mjs";
import {parseDocumentBackup,makeDocumentBackup,mergeDocumentBackup,workspaceSettings} from "./core/document-backup.mjs";
import {open} from "./tracker-store.mjs";
import {cleaningLinkedQuotePath,isCleaningLinkedQuote} from "./core/industry-config.mjs";
import {requireCleaningQuoteGeneration} from "./core/r51-storage-compat.mjs";
import {cancelQuoteAmounts,reserveQuoteParts,newDocument,reviseDocument,convertDocument,duplicateDocument,prepareIssue,restoreDocumentRevision,archiveRevision} from "./core/documents.mjs";
import {createTrackedInvoice} from "./core/tracker.mjs";
export async function tx(names,mode,work){
 const db=await open();try{return await new Promise((resolve,reject)=>{
  const t=db.transaction(names,mode);let result,error;
  const fail=e=>{if(error)return;error=e||Error("Document transaction failed");try{t.abort()}catch{reject(error)}};
  const req=(r,fn)=>{r.onsuccess=()=>{try{fn(r.result)}catch(e){fail(e)}};r.onerror=()=>fail(r.error?.name==="ConstraintError"?Error("A document of this type already exists for this workflow, or the invoice number is already used."):r.error)};
  t.oncomplete=()=>resolve(result);t.onabort=()=>reject(error||t.error||Error("Document transaction aborted"));t.onerror=()=>{};
  try{work(t,req,v=>result=v)}catch(e){fail(e)}
 })}finally{db.close()}
}
// A failed manual write leaves the editor intact. Ask the browser to warn on normal
// navigation, but never treat the current editor contents or the warning as a backup.
export function createManualSaveGuard(){
 let pending=0,interrupted=false;
 return {
  get active(){return pending>0||interrupted},
  clear(){interrupted=false},
  async run(fn){
   pending++;
   try{
    const saved=await fn();
    if(saved!==undefined)interrupted=false;
    return saved;
   }catch(e){
    interrupted=true;
    const keep="Your current edits are still here but are not saved. Keep this tab open and download a copy if possible.";
    if(e?.name==="QuotaExceededError")throw Error("Browser storage is full. "+keep+" Make space without clearing this site's data, then retry.");
    if(["SecurityError","NotAllowedError"].includes(e?.name))throw Error("This browser blocks local storage. "+keep+" Allow storage for this site in browser settings, then retry.");
    throw e;
   }finally{pending--}
  }
 };
}
const listDocuments=()=>tx(["documents"],"readonly",(t,q,done)=>q(t.objectStore("documents").getAll(),done));
function saveDocument(input,active=null){return tx(["documents"],"readwrite",(t,q,done)=>{
 const s=t.objectStore("documents");
 if(!active){const r=newDocument(input,crypto.randomUUID());q(s.add(r),()=>done(r));return}
 q(s.get(active.id),old=>{if(old?.industryInput)throw Error("Use industry workspace.");const r=reviseDocument(old,active.revision,input);q(s.put(r),()=>done(r))});
})}
// Recheck the live business date after the persisted quote is read, not just when
// the modal was displayed: a paused or delayed tab cannot backdate a new use.
function requireCurrentAcceptedQuoteDay(record,asOf){
 if(record.kind!=="quote"||record.quoteLifecycle?.state!=="accepted")return;
 const d=new Date(),local=[d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");
 if(local!==asOf)throw Error("The business date changed while confirming this quote. Review the saved quote and try again.");
}
function guardQuoteUsage(store,q,source,proceed){
 q(store.getAll(),rows=>{
  const quotes=rows.filter(r=>r.rootId===source.rootId&&r.kind==="quote");
  const quoteIds=new Set(quotes.map(r=>r.id));
  if(quotes.some(r=>r.quoteCancellations)||rows.some(r=>r.quoteParts?.some(part=>quoteIds.has(part.sourceId))))throw Error("This quote has split invoices. Use Split or combine quotes to bill the remaining amount.");
  proceed();
 });
}
export function saveQuoteAllocation(parts,operationId,day,reviews=new Map()){
 return tx(["documents","invoices"],"readwrite",(t,q,done)=>{
  const s=t.objectStore("documents");
  q(s.getAll(),rows=>{
   const draft=reserveQuoteParts(rows,parts,operationId,day,reviews);
   if(rows.includes(draft))return done(draft);
   const ids=new Set(parts.map(p=>p.sourceId)),roots=new Set();
   for(const r of rows)if(ids.has(r.id)){requireCurrentAcceptedQuoteDay(r,day);roots.add(r.rootId);}
   q(t.objectStore("invoices").getAll(),invoices=>{
    if(invoices.some(i=>roots.has(i.sourceRoot)))throw Error("A source already has a linked invoice.");
    q(s.add(draft),()=>done(draft));
   });
  });
 });
}
export function saveQuoteCancellation(parts,operationId,day,reason){
 return tx(["documents","invoices"],"readwrite",(t,q,done)=>{
  const s=t.objectStore("documents");
  q(s.getAll(),rows=>{
   const updates=cancelQuoteAmounts(rows,parts,operationId,day,reason);
   for(const r of updates)requireCurrentAcceptedQuoteDay(r,day);
   q(t.objectStore("invoices").getAll(),invoices=>{
    if(invoices.some(i=>updates.some(r=>r.rootId===i.sourceRoot)))throw Error("A source already has a linked invoice.");
    for(const r of updates)q(s.put(r),()=>{});
    done(updates);
   });
  });
 });
}
function deriveDocument(active,target,date,review){return tx(["documents","invoices"],"readwrite",(t,q,done)=>{
 const s=t.objectStore("documents");q(s.get(active.id),old=>{
  if(!old||old.revision!==active.revision)throw Error("Document changed in another tab. Reopen it first.");
  if(old.industryInput)throw Error("Use industry workspace.");const add=()=>{if(target!=="copy")requireCurrentAcceptedQuoteDay(old,date);const r=target==="copy"?duplicateDocument(old,crypto.randomUUID(),date):convertDocument(old,target,crypto.randomUUID(),date,review);q(s.add(r),()=>done(r))};
  if(target==="invoice")q(s.index("workflowKey").get(JSON.stringify([old.rootId,"quote"])),quote=>{if(quote?.workOrder)throw Error("Convert the completed work order instead.");q(t.objectStore("invoices").index("sourceRoot").get(old.rootId),issued=>{if(issued)throw Error("An issued invoice already exists.");guardQuoteUsage(s,q,old,add)})});else add();
 });
})}
function deleteDocument(active){return tx(["documents"],"readwrite",(t,q,done)=>{
 const s=t.objectStore("documents");q(s.get(active.id),old=>{
  if(!old||old.revision!==active.revision)throw Error("Document changed in another tab. Reopen it first.");
  if(old.status!=="draft"||quoteLocked(old)||old.sourceDocumentId||old.advancePayment)throw Error("Issued or linked documents cannot be deleted.");
  q(s.index("sourceDocumentId").count(old.id),count=>{if(count)throw Error("Document is a conversion source and cannot be deleted.");q(s.delete(old.id),()=>done(true))});
 });
})}
function issueDocument(active,input,asOf,industryInput=null){return tx(["documents","invoices"],"readwrite",(t,q,done)=>{
 const s=t.objectStore("documents"),invoices=t.objectStore("invoices");q(s.get(active.id),old=>{
  if(old?.industryInput){
   // A newer saved revision must be reopened, not "fixed" by saving the stale editor.
   if(old.revision!==active.revision)throw Error("This industry invoice changed in another tab. Reopen the current document before issuing.");
   if(!industryInput||JSON.stringify(canonicalIndustry(industryInput).input)!==JSON.stringify(old.industryInput))throw Error("Save industry changes before issuing.");
  }else if(industryInput)throw Error("Invalid industry record");
  const d=prepareIssue(old,active.revision,input);let r=createTrackedInvoice(d,crypto.randomUUID(),asOf);
  Object.assign(r,{businessKey:r.business.normalize("NFKC").toLowerCase(),numberKey:r.number.normalize("NFKC").toLowerCase(),sourceDocumentId:d.sourceDocumentId,sourceRoot:d.sourceRoot});
  const issued={...old,status:"issued",revision:old.revision+1,trackerId:r.id,history:old.industryInput?[]:archiveRevision(old)};
  const commit=()=>q(invoices.add(r),()=>q(s.put(issued),()=>done(issued)));
  const write=()=>{if(!old.priorProgressId)return commit();q(s.getAll(),records=>{
   checkProgressContinuation(records.find(d=>d.id===old.priorProgressId),old);
   if(records.some(d=>d.id!==old.id&&d.priorProgressId===old.priorProgressId&&d.status==="issued"))throw Error("A successor has already been issued for this progress invoice.");
   commit();
  })};
  if(old.advancePayment){const e=depositEvent(old,asOf);q(invoices.getAll(),rows=>{if(rows.some(x=>x.events.some(p=>p.id===e.id||p.kind==="payment"&&p.reference&&depositKey({...p,business:x.business,currency:x.currency})===depositKey(old.advancePayment))))throw Error("Deposit already linked to an issued invoice.");r=addTrackedEvent(r,e,asOf,{allowAdvance:true});write()})}else write();
 });
})}
export {listDocuments,saveDocument,deriveDocument,deleteDocument,issueDocument};

const workspaceStores=["documents","invoices","operations","entries","workspace"],themeKey="settings:theme:v1";
function readWorkspaceTheme(){
 return tx(["workspace"],"readonly",(t,q,done)=>q(t.objectStore("workspace").get(themeKey),theme=>done(theme===undefined?undefined:workspaceSettings({theme}).theme)));
}
function saveWorkspaceTheme(theme){
 const checked=workspaceSettings({theme});
 return tx(["workspace"],"readwrite",(t,q,done)=>q(t.objectStore("workspace").put(checked.theme,themeKey),()=>done(checked.theme)));
}
function snapshotStores(t,q,done){
 const w=t.objectStore("workspace");
 q(t.objectStore("documents").getAll(),documents=>q(t.objectStore("invoices").getAll(),invoices=>q(t.objectStore("operations").getAll(),operations=>q(t.objectStore("entries").getAll(),library=>q(w.get("current"),draft=>q(w.get(themeKey),theme=>q(w.get("bol-library:v1"),bolLibrary=>done({documents,invoices,operations,library,draft,theme,bolLibrary}))))))));
}
function backupWorkspace({library,draft,theme,bolLibrary}){
 return {library,quickDraft:draft??null,...(theme!==undefined?{settings:workspaceSettings({theme})}:{}),...(bolLibrary!==undefined?{bolLibrary}:{})};
}
function exportDocumentBackup(asOf){return tx(workspaceStores,"readonly",(t,q,done)=>snapshotStores(t,q,state=>done(makeDocumentBackup(state.documents,state.invoices,asOf,state.operations,backupWorkspace(state)))));}
function snapshotForImport(t,q,done){
 snapshotStores(t,q,state=>q(t.objectStore("workspace").get("preImport"),previous=>done(state,previous)));
}
// BDS stores JSON-shaped records. Compare the actual saved fields (including nested
// history), not timestamps or counters that an already-open tab may not update.
function sameBackupState(current,observed){
 if(Object.is(current,observed))return true;
 if(!current||!observed||typeof current!=="object"||typeof observed!=="object")return false;
 if(Array.isArray(current)){
  if(!Array.isArray(observed)||current.length!==observed.length)return false;
 }else if(Object.getPrototypeOf(current)!==Object.prototype||Object.getPrototypeOf(observed)!==Object.prototype)return false;
 const keys=Object.keys(current),before=Object.keys(observed);
 if(keys.length!==before.length)return false;
 return keys.every((key,i)=>key===before[i]&&sameBackupState(current[key],observed[key]));
}
const importPreviews=new WeakMap();
const recheckImport=()=>Error("The saved workspace changed after preview. No backup data was imported and the recovery snapshot was not replaced. Choose the same file again to review and confirm against the current workspace.");
function previewDocumentImport(raw,asOf){
 const incoming=parseDocumentBackup(raw,asOf);
 // Older writers could link an invoice before this quote's recorded acceptance.
 // Report only a known earlier issued revision; keep the graph and restore policy unchanged.
 const earlierQuoteRevisions=new Map(incoming.documents.filter(d=>d.kind==="quote"&&d.quoteLifecycle?.state==="accepted").map(d=>[d.id,d.quoteLifecycle.issuedRevision]));
 const earlierIssuedQuoteLinks=incoming.documents.filter(d=>d.kind==="invoice"&&d.sourceDocumentId!==null&&earlierQuoteRevisions.get(d.sourceDocumentId)===d.sourceRevision).length;
 return tx(workspaceStores,"readonly",(t,q,done)=>{
  if(incoming.documents.some(r=>isCleaningLinkedQuote(r.industryInput)))requireCleaningQuoteGeneration(t);
  snapshotForImport(t,q,(state,previous)=>{
  const rows=mergeDocumentBackup(state.documents,state.invoices,incoming,state.operations,asOf,backupWorkspace(state));
  // The preview handle identifies both the parsed file and the reviewed state. Only
  // its counts are exposed to the confirmation UI; the full snapshot stays private.
  const review=Object.freeze({documents:rows.documents.length,invoices:rows.invoices.length,detached:rows.detached,operations:rows.operations.length,library:rows.library.length,quickDraft:rows.quickDraft!==null,bolLibrary:incoming.bolLibrary?.length??0,...(rows.settings?{theme:rows.settings.theme}:{}),...(earlierIssuedQuoteLinks?{earlierIssuedQuoteLinks}:{})});
  importPreviews.set(review,{incoming,asOf,state,previous});
  done(review);
  });
 });
}
function importDocumentBackup(review,asOf){
 const approved=importPreviews.get(review);
 importPreviews.delete(review);
 if(!approved||asOf!==approved.asOf)throw Error("The import preview is no longer current. Choose the same file again to review and confirm. No backup data was imported.");
 return tx(workspaceStores,"readwrite",(t,q,done)=>{
  if(approved.incoming.documents.some(r=>isCleaningLinkedQuote(r.industryInput)))requireCleaningQuoteGeneration(t);
  snapshotForImport(t,q,(state,previous)=>{
  if(previous!==approved.previous||!sameBackupState(state,approved.state))throw recheckImport();
  const {documents,invoices,operations}=state,workspace=backupWorkspace(state);
  const rows=mergeDocumentBackup(documents,invoices,approved.incoming,operations,asOf,workspace),before=makeDocumentBackup(documents,invoices,asOf,operations,workspace),w=t.objectStore("workspace");
  // Recovery snapshot and all imported rows are committed together or not at all.
  q(w.put(before,"preImport"),()=>{});
  for(const r of rows.documents)q(t.objectStore("documents").add(r),()=>{});
  for(const r of rows.invoices)q(t.objectStore("invoices").add(r),()=>{});
  for(const r of rows.operations)q(t.objectStore("operations").add(r),()=>{});
  for(const r of rows.library)q(t.objectStore("entries").add(r),()=>{});
  if(rows.quickDraft!==null)q(w.add(rows.quickDraft,"current"),()=>{});
  if(rows.settings&&workspace.settings===undefined)q(w.add(rows.settings.theme,themeKey),()=>{});
  if(rows.bolLibrary!==undefined)q(w.put(rows.bolLibrary,"bol-library:v1"),()=>{});
  done(review);
  });
 });
}
function previousWorkspaceBackup(){return tx(["workspace"],"readonly",(t,q,done)=>q(t.objectStore("workspace").get("preImport"),done))}
export {exportDocumentBackup,previewDocumentImport,importDocumentBackup,previousWorkspaceBackup,readWorkspaceTheme,saveWorkspaceTheme};

function restoreRevision(active,revision){
 return tx(["documents"],"readwrite",(t,q,done)=>{
  const s=t.objectStore("documents");q(s.get(active.id),old=>{
   if(old?.industryInput)throw Error("Use industry workspace.");const r=restoreDocumentRevision(old,active.revision,revision);q(s.put(r),()=>done(r));
  });
 });
}
export {restoreRevision};

function saveIndustry(input,active=null){return tx(["documents"],"readwrite",(t,q,done)=>{
 if(isCleaningLinkedQuote(input))requireCleaningQuoteGeneration(t);
 const s=t.objectStore("documents");
 if(!active){const r=newIndustry(input,crypto.randomUUID());q(s.add(r),()=>done(r));return}
 q(s.get(active.id),old=>{const r=reviseIndustry(old,active.revision,input);if(r.priorProgressId){q(s.get(r.priorProgressId),prior=>{checkProgressContinuation(prior,r);q(s.put(r),()=>done(r))});return}q(s.put(r),()=>done(r))});
})}
function deriveIndustryDocument(active,target,date,review){return tx(["documents"],"readwrite",(t,q,done)=>{
 if(target===cleaningLinkedQuotePath)requireCleaningQuoteGeneration(t);
 const s=t.objectStore("documents");q(s.get(active.id),old=>{
  if(!old||old.revision!==active.revision)throw Error("Document changed in another tab. Reopen it first.");
  if(target!=="copy")requireCurrentAcceptedQuoteDay(old,date);
  const r=deriveIndustry(old,target,crypto.randomUUID(),date,review);q(s.add(r),()=>done(r));
 });
})}
function issueIndustry(active,input,asOf){const x=canonicalIndustry(input);return issueDocument(active,x.projection,asOf,x.input)}
function continueProgress(active,date){return tx(["documents"],"readwrite",(t,q,done)=>{
 const s=t.objectStore("documents");q(s.getAll(),records=>{
  const old=records.find(d=>d.id===active.id);
  if(old?.revision!==active.revision)throw Error("The prior invoice changed. Reopen it first.");
  if(records.some(d=>d.priorProgressId===old.id))throw Error("A successor already exists. Reopen the existing draft or invoice.");
  const next=progressContinuation(old,crypto.randomUUID(),date);q(s.add(next),()=>done(next));
 });
})}
export {saveIndustry,deriveIndustryDocument,issueIndustry,continueProgress};

function changeQuoteState(active,next,details,asOf){
 return tx(["documents"],"readwrite",(t,q,done)=>{
  const s=t.objectStore("documents");q(s.get(active.id),old=>{
   const r=transitionQuote(old,active.revision,next,details,asOf);q(s.put(r),()=>done(r));
  });
 });
}
export {changeQuoteState};

function changeWork(active,action,input,asOf,review){
 return tx(["documents","invoices"],"readwrite",(t,q,done)=>{
  const s=t.objectStore("documents"),index=s.index("workflowKey");
  q(s.get(active.id),old=>{
   if(!old||old.revision!==active.revision)throw Error("Quote changed in another tab. Reopen it.");
   const expected=active.workOrder?.revision;
   if(old.workOrder?.revision!==expected)throw Error("Work order changed in another tab. Reopen it.");
   q(index.get(JSON.stringify([old.rootId,"invoice"])),existing=>{
    if(existing)throw Error("A linked invoice already exists.");
    q(t.objectStore("invoices").index("sourceRoot").get(old.rootId),issued=>{
     if(issued)throw Error("An issued invoice already exists.");
     if(action==="invoice"){
      const n=convertWork(old,expected,crypto.randomUUID(),asOf),result={...old,workOrder:n.workOrder};
      q(s.add(n.invoice),()=>q(s.put(result),()=>done({quote:result,invoice:n.invoice})));
     }else{
      if(action==="start")requireCurrentAcceptedQuoteDay(old,asOf);
      const update=()=>{const w=action==="start"?startWorkOrder(old,input,crypto.randomUUID(),asOf,review):updateWork(old,expected,action,input,crypto.randomUUID(),asOf);
      const result={...old,workOrder:w};q(s.put(result),()=>done({quote:result}))};
      if(action==="start")guardQuoteUsage(s,q,old,update);else update();
     }
    });
   });
  });
 });
}
export {changeWork};

function saveContractorDeposit(active,details,asOf){
 return tx(["documents","invoices"],"readwrite",(t,q,done)=>{
  const s=t.objectStore("documents");q(s.get(active.id),old=>{
   const next=recordDeposit(old,active.revision,details,crypto.randomUUID(),asOf),key=depositKey(next.advancePayment);
   q(s.getAll(),docs=>{if(docs.some(x=>x.advancePayment&&depositKey(x.advancePayment)===key))throw Error("Deposit reference already recorded.");
    q(t.objectStore("invoices").getAll(),invoices=>{if(invoices.some(x=>x.events.some(e=>e.kind==="payment"&&e.reference&&depositKey({...e,business:x.business,currency:x.currency})===key)))throw Error("Payment reference already recorded in the tracker.");q(s.put(next),()=>done(next))});
   });
  });
 });
}
export {saveContractorDeposit};

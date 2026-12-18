import {assertPaymentReference} from "./core/deposit-references.mjs";
import {validateAttachments} from "./core/attachments.mjs";
import {nextDocumentNumber} from "./core/document-number.mjs";
import {protectReplacementNumbers} from "./core/formal-replacement.mjs";
import {recordDeposit,depositEvent,depositKey} from "./core/advance-payment.mjs";
import {addTrackedEvent} from "./core/tracker.mjs";
import {startWorkOrder,updateWork,convertWork} from "./core/work-workflow.mjs";
import {quoteLocked,transitionQuote} from "./core/quote-lifecycle.mjs";
import {hasActiveProgressSuccessor,progressContinuation,checkProgressContinuation,canonicalIndustry,newIndustry,reviseIndustry,deriveIndustry} from "./core/industry-workflow.mjs";
import * as backup from "./core/document-backup.mjs";
const {parseDocumentBackup,makeDocumentBackup,mergeDocumentBackup,workspaceSettings}=backup;
function requireBackupV9(){if(backup.workspaceBackupCompatibility!==9)throw Error("Backup files are from different versions. Reload the latest workspace; saved data has not been removed.");}
import * as workspaceDb from "./workspace-db.mjs";
const open=()=>typeof workspaceDb.openWorkspaceV9==="function"?workspaceDb.openWorkspaceV9():Promise.reject(Error("Reload the latest workspace; saved data has not been removed."));
import {newDocument,reviseDocument,convertDocument,duplicateDocument,prepareIssue,restoreDocumentRevision,archiveRevision} from "./core/documents.mjs";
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
const listDocuments=()=>tx(["documents"],"readonly",(t,q,done)=>q(t.objectStore("documents").getAll(),done));
function saveDocument(input,active=null){return tx(["documents"],"readwrite",(t,q,done)=>{
 const s=t.objectStore("documents");
 if(!active){const r=newDocument(input,crypto.randomUUID());q(s.add(r),()=>done(r));return}
 q(s.get(active.id),old=>{if(old?.industryInput)throw Error("Use industry workspace.");const r=reviseDocument(old,active.revision,input);q(s.put(r),()=>done(r))});
})}
// Explicit auto-number action saves the current draft and consumes its number
// atomically. Both stores are locked across tabs; no counter is maintained outside backups.
export function assignAndSaveNumber(input,active=null,industry=false){
 return tx(["documents","invoices"],"readwrite",(t,q,done)=>{
  const s=t.objectStore("documents"),invoices=t.objectStore("invoices");
  const d=industry?canonicalIndustry(input).projection:input;
  q(s.getAll(),docs=>q(invoices.getAll(),rows=>{
   const previous=active?docs.find(r=>r.id===active.id):null;
   if(active&&(!previous||previous.revision!==active.revision||previous.formalReplacement||!!previous.industryInput!==industry))throw Error("Reopen the current draft before assigning a number.");
   const number=nextDocumentNumber(d,docs,rows),next={...input,number};
   const record=industry?(active?reviseIndustry(previous,active.revision,next):newIndustry(next,crypto.randomUUID())):(active?reviseDocument(previous,active.revision,next):newDocument(next,crypto.randomUUID()));
   if(record.priorProgressId)checkProgressContinuation(docs.find(r=>r.id===record.priorProgressId),record);
   q(active?s.put(record):s.add(record),()=>done(record));
  }));
 });
}
function deriveDocument(active,target,date){return tx(["documents"],"readwrite",(t,q,done)=>{
 const s=t.objectStore("documents");q(s.get(active.id),old=>{
  if(!old||old.revision!==active.revision)throw Error("Document changed in another tab. Reopen it first.");
  if(old.industryInput)throw Error("Use industry workspace.");const add=()=>{const r=target==="copy"?duplicateDocument(old,crypto.randomUUID(),date):convertDocument(old,target,crypto.randomUUID(),date);q(s.add(r),()=>done(r))};
  if(target==="invoice")q(s.index("workflowKey").get(JSON.stringify([old.rootId,"quote"])),quote=>{if(quote?.workOrder)throw Error("Convert the completed work order instead.");add()});else add();
 });
})}
function deleteDocument(active){return tx(["documents"],"readwrite",(t,q,done)=>{
 const s=t.objectStore("documents");q(s.get(active.id),old=>{
  if(!old||old.revision!==active.revision)throw Error("Document changed in another tab. Reopen it first.");
  if(old.status!=="draft"||quoteLocked(old)||old.sourceDocumentId||old.advancePayment||old.formalReplacement)throw Error("Issued or linked documents cannot be deleted.");
  q(s.index("sourceDocumentId").count(old.id),count=>{if(count)throw Error("Document is a conversion source and cannot be deleted.");q(s.delete(old.id),()=>done(true))});
 });
})}
function issueDocument(active,input,asOf,industryInput=null){return tx(["documents","invoices"],"readwrite",(t,q,done)=>{
 const s=t.objectStore("documents"),invoices=t.objectStore("invoices");q(s.get(active.id),old=>{
  if(old?.formalReplacement)throw Error("Review and confirm the replacement before issuing.");
  if(old?.industryInput){if(!industryInput||JSON.stringify(canonicalIndustry(industryInput).input)!==JSON.stringify(old.industryInput))throw Error("Save industry changes before issuing.")}else if(industryInput)throw Error("Invalid industry record");
  const d=prepareIssue(old,active.revision,input);let r=createTrackedInvoice(d,crypto.randomUUID(),asOf);
  Object.assign(r,{businessKey:r.business.normalize("NFKC").toLowerCase(),numberKey:r.number.normalize("NFKC").toLowerCase(),sourceDocumentId:d.sourceDocumentId,sourceRoot:d.sourceRoot});
  const issued={...old,status:"issued",revision:old.revision+1,trackerId:r.id,history:old.industryInput?[]:archiveRevision(old)};
  const commit=()=>q(invoices.index("replacementNumber").getAll(r.numberKey),existing=>{
   protectReplacementNumbers(existing,[r]);q(invoices.add(r),()=>q(s.put(issued),()=>done(issued)));
  });
  const write=()=>{if(!old.priorProgressId)return commit();q(s.getAll(),records=>{
   checkProgressContinuation(records.find(d=>d.id===old.priorProgressId),old);
   if(hasActiveProgressSuccessor(records,old.priorProgressId,old.id))throw Error("An active successor already exists for this progress invoice.");
   commit();
  })};
  if(old.advancePayment){const e=depositEvent(old,asOf);q(invoices.getAll(),rows=>{if(rows.some(x=>x.events.some(p=>p.id===e.id)))throw Error("Deposit already linked to an issued invoice.");assertPaymentReference(old.advancePayment,[],rows,{deposit:true});r=addTrackedEvent(r,e,asOf,{allowAdvance:true});write()})}else write();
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
 q(t.objectStore("documents").getAll(),documents=>q(t.objectStore("invoices").getAll(),invoices=>q(t.objectStore("operations").getAll(),operations=>q(t.objectStore("entries").getAll(),library=>q(w.get("current"),draft=>q(w.get(themeKey),theme=>done(documents,invoices,operations,{library,quickDraft:draft??null,...(theme!==undefined?{settings:workspaceSettings({theme})}:{})})))))));
}
// Keep attachments on the saved record, not the billing snapshot or its history.
export function saveDraftAttachments(active,files,asOf){
 requireBackupV9();
 const attachments=files.length?validateAttachments(files):[];
 return tx(workspaceStores,"readwrite",(t,q,done)=>snapshotStores(t,q,(documents,invoices,operations,workspace)=>{
  const current=documents.find(r=>r.id===active?.id);
  if(!current||current.revision!==active.revision||current.status!=="draft"||quoteLocked(current)||current.formalReplacement)throw Error("Attachments can only be changed on the current editable saved draft.");
  const record={...current,revision:current.revision+1};if(attachments.length)record.attachments=attachments;else delete record.attachments;
  makeDocumentBackup(documents.map(r=>r.id===record.id?record:r),invoices,asOf,operations,workspace);
  q(t.objectStore("documents").put(record),()=>done(record));
 }));
}
function exportDocumentBackup(asOf){requireBackupV9();return tx(workspaceStores,"readonly",(t,q,done)=>snapshotStores(t,q,(documents,invoices,operations,workspace)=>done(makeDocumentBackup(documents,invoices,asOf,operations,workspace))))}
function previewDocumentImport(raw,asOf){
 requireBackupV9();const incoming=parseDocumentBackup(raw,asOf);
 return tx(workspaceStores,"readonly",(t,q,done)=>snapshotStores(t,q,(documents,invoices,operations,workspace)=>done(mergeDocumentBackup(documents,invoices,incoming,operations,asOf,workspace))));
}
function importDocumentBackup(raw,asOf){
 requireBackupV9();const incoming=parseDocumentBackup(raw,asOf);
 return tx(workspaceStores,"readwrite",(t,q,done)=>snapshotStores(t,q,(documents,invoices,operations,workspace)=>{
  const rows=mergeDocumentBackup(documents,invoices,incoming,operations,asOf,workspace),before=makeDocumentBackup(documents,invoices,asOf,operations,workspace),w=t.objectStore("workspace");
  // Recovery snapshot and all imported rows are committed together or not at all.
  q(w.put(before,"preImport"),()=>{});
  for(const r of rows.documents)q(t.objectStore("documents").add(r),()=>{});
  for(const r of rows.invoices)q(t.objectStore("invoices").add(r),()=>{});
  for(const r of rows.operations)q(t.objectStore("operations").add(r),()=>{});
  for(const r of rows.library)q(t.objectStore("entries").add(r),()=>{});
  if(rows.quickDraft!==null)q(w.add(rows.quickDraft,"current"),()=>{});
  if(rows.settings&&workspace.settings===undefined)q(w.add(rows.settings.theme,themeKey),()=>{});
  done({documents:rows.documents.length,invoices:rows.invoices.length,detached:rows.detached,operations:rows.operations.length,library:rows.library.length,quickDraft:rows.quickDraft!==null,...(rows.settings?{theme:rows.settings.theme}:{})});
 }));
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
 const s=t.objectStore("documents");
 if(!active){const r=newIndustry(input,crypto.randomUUID());q(s.add(r),()=>done(r));return}
 q(s.get(active.id),old=>{const r=reviseIndustry(old,active.revision,input);if(r.priorProgressId){q(s.get(r.priorProgressId),prior=>{checkProgressContinuation(prior,r);q(s.put(r),()=>done(r))});return}q(s.put(r),()=>done(r))});
})}
function deriveIndustryDocument(active,target,date){return tx(["documents"],"readwrite",(t,q,done)=>{
 const s=t.objectStore("documents");q(s.get(active.id),old=>{
  if(!old||old.revision!==active.revision)throw Error("Document changed in another tab. Reopen it first.");
  const r=deriveIndustry(old,target,crypto.randomUUID(),date);q(s.add(r),()=>done(r));
 });
})}
function issueIndustry(active,input,asOf){const x=canonicalIndustry(input);return issueDocument(active,x.projection,asOf,x.input)}
function continueProgress(active,date){return tx(["documents"],"readwrite",(t,q,done)=>{
 const s=t.objectStore("documents");q(s.getAll(),records=>{
  const old=records.find(d=>d.id===active.id);
  if(old?.revision!==active.revision)throw Error("The prior invoice changed. Reopen it first.");
  if(hasActiveProgressSuccessor(records,old.id))throw Error("An active successor already exists. Reopen the existing draft or invoice.");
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

function changeWork(active,action,input,asOf){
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
      const w=action==="start"?startWorkOrder(old,input,crypto.randomUUID(),asOf):updateWork(old,expected,action,input,crypto.randomUUID(),asOf);
      const result={...old,workOrder:w};q(s.put(result),()=>done({quote:result}));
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

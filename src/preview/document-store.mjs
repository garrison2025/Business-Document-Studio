import {assertQuoteConversion} from "./core/quote-lifecycle.mjs";
import {financialSummary,hasBilling,usesQuote,validateBilling,buildInvoice,allocationEvents} from "./core/billing.mjs";
import {freightKey,freightRecoveryKey,parseFullBackup,makeFullBackup,mergeFullBackup} from './core/freight-workspace-backup.mjs';
import {recordDeposit,depositEvent,depositKey} from "./core/advance-payment.mjs";
import {addTrackedEvent} from "./core/tracker.mjs";
import {startWorkOrder,updateWork,convertWork,checkWorkInvoice} from "./core/work-workflow.mjs";
import {quoteLocked,transitionQuote} from "./core/quote-lifecycle.mjs";
import {progressContinuation,checkProgressContinuation,canonicalIndustry,newIndustry,reviseIndustry,deriveIndustry,linkedStableReviewLogic} from "./core/industry-workflow.mjs";
import {recoverDraftCopies,workspaceSettings} from "./core/document-backup.mjs";
import {open} from "./tracker-store.mjs";
import {cleaningLinkedQuotePath,isCleaningLinkedQuote} from "./core/industry-config.mjs";
import {requireCleaningQuoteGeneration,gateR51CompatibleTransaction,requireStableRowGeneration} from "./core/r51-storage-compat.mjs";
const stableDocument=d=>d?.allocationMode==="stable-line-id-v1";
const requireSavedRows=(t,r)=>{if(stableDocument(r.document))requireStableRowGeneration(t)};
const requireImportedRows=(t,incoming)=>{if(stableDocument(incoming.quickDraft)||incoming.documents.some(r=>stableDocument(r.document)||r.history?.some(v=>stableDocument(v.document))))requireStableRowGeneration(t)};
import {newDocument,reviseDocument,convertDocument,duplicateDocument,prepareIssue,assertLinkedQuoteIssue,assertDiscardLinkedInvoiceDraft,restoreDocumentRevision,archiveRevision} from "./core/documents.mjs";
import {createTrackedInvoice} from "./core/tracker.mjs";
export async function tx(names,mode,work){
 const db=await open();try{return await new Promise((resolve,reject)=>{
  const scoped=db.version===6?[...new Set([...(Array.isArray(names)?names:[names]),"workspace"])]:names;const t=db.transaction(scoped,mode);let result,error;
  const fail=e=>{if(error)return;error=e||Error("Document transaction failed");try{t.abort()}catch{reject(error)}};
  const req=(r,fn)=>{r.onsuccess=()=>{try{fn(r.result)}catch(e){fail(e)}};r.onerror=()=>fail(r.error?.name==="ConstraintError"?Error("A document of this type already exists for this workflow, or the invoice number is already used."):r.error)};
  t.oncomplete=()=>resolve(result);t.onabort=()=>reject(error||t.error||Error("Document transaction aborted"));t.onerror=()=>{};
  try{gateR51CompatibleTransaction(t,req,()=>work(t,req,v=>result=v))}catch(e){fail(e)}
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
 if(!active){const r=newDocument(input,crypto.randomUUID());requireSavedRows(t,r);q(s.add(r),()=>done(r));return}
 q(s.get(active.id),old=>{if(old?.industryInput)throw Error("Use industry workspace.");const r=reviseDocument(old,active.revision,input);requireSavedRows(t,r);q(s.put(r),()=>done(r))});
})}
// Recheck the live business date after the persisted quote is read, not just when
// the modal was displayed: a paused or delayed tab cannot backdate a new use.
function requireCurrentAcceptedQuoteDay(record,asOf){
 if(record.kind!=="quote"||record.quoteLifecycle?.state!=="accepted")return;
 const d=new Date(),local=[d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");
 if(local!==asOf)throw Error("The business date changed while confirming this quote. Review the saved quote and try again.");
}
function guardDirect(s,q,old,add){
 q(s.getAll(),docs=>{
  const source=docs.find(x=>x.rootId===old.rootId&&x.kind==="quote");
  if(source&&(source.workOrder||hasBilling(source)||docs.some(x=>usesQuote(x,source.id))))throw Error("Open the split billing panel for this quote or completed work order.");
  add();
 });
}
function deriveDocument(active,target,date,review){return tx(["documents"],"readwrite",(t,q,done)=>{
 const s=t.objectStore("documents");q(s.get(active.id),old=>{
  if(!old||old.revision!==active.revision)throw Error("Document changed in another tab. Reopen it first.");
  if(old.industryInput)throw Error("Use industry workspace.");const add=()=>{if(target!=="copy")requireCurrentAcceptedQuoteDay(old,date);const r=target==="copy"?duplicateDocument(old,crypto.randomUUID(),date):convertDocument(old,target,crypto.randomUUID(),date,review);requireSavedRows(t,r);q(s.add(r),()=>done(r))};
  if(target==="invoice")q(s.index("workflowKey").get(JSON.stringify([old.rootId,"quote"])),quote=>{if(quote?.workOrder)throw Error("Convert the completed work order instead.");guardDirect(s,q,old,add)});else add();
 });
})}
function deleteDocument(active){return tx(["documents","invoices"],"readwrite",(t,q,done)=>{
 const s=t.objectStore("documents");q(s.get(active.id),old=>{
  if(!old||old.revision!==active.revision)throw Error("Document changed in another tab. Reopen it first.");
  if(old.status!=="draft"||quoteLocked(old)||old.advancePayment)throw Error("Issued or linked documents cannot be deleted.");
  const remove=()=>q(s.delete(old.id),()=>done(true));
  if(old.sourceDocumentId){
   // Serialize with issuance and all document changes, so an issue racing a
   // discard cannot create a dangling ledger entry or release a used workflow.
   q(s.getAll(),documents=>q(t.objectStore("invoices").getAll(),invoices=>{assertDiscardLinkedInvoiceDraft(old,documents,invoices);remove()}));
   return;
  }
  q(s.index("sourceDocumentId").count(old.id),count=>{if(count)throw Error("Document is a conversion source and cannot be deleted.");remove()});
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
  const persist=()=>q(invoices.add(r),()=>q(s.put(issued),()=>done(issued)));
  const commit=()=>{
   if(old.sourceDocumentId===null)return persist();
   q(s.get(old.sourceDocumentId),source=>{assertLinkedQuoteIssue(old,source);if(old.workOrderId)checkWorkInvoice(source,old);persist()});
  };
  const write=()=>{if(!old.priorProgressId)return commit();q(s.getAll(),records=>{
   checkProgressContinuation(records.find(d=>d.id===old.priorProgressId),old);
   if(records.some(d=>d.id!==old.id&&d.priorProgressId===old.priorProgressId&&d.status==="issued"))throw Error("A successor has already been issued for this progress invoice.");
   commit();
  })};
  if(old.billing){
   q(s.getAll(),docs=>q(invoices.getAll(),ledger=>{
    for(const e of allocationEvents(old,docs))r=addTrackedEvent(r,e,asOf);
    validateBilling(docs.map(x=>x.id===issued.id?issued:x),[...ledger,r],asOf);
    persist();
   }));
   return;
  }
  if(old.advancePayment){const e=depositEvent(old,asOf);q(invoices.getAll(),rows=>{if(rows.some(x=>x.events.some(p=>p.id===e.id||p.kind==="payment"&&p.reference&&depositKey({...p,business:x.business,currency:x.currency})===depositKey(old.advancePayment))))throw Error("Deposit ID or payment reference already recorded on an issued invoice.");r=addTrackedEvent(r,e,asOf,{allowAdvance:true});write()})}else write();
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
 q(t.objectStore("documents").getAll(),documents=>q(t.objectStore("invoices").getAll(),invoices=>q(t.objectStore("operations").getAll(),operations=>q(t.objectStore("entries").getAll(),library=>q(w.get("current"),draft=>q(w.get(themeKey),theme=>q(w.get(freightKey),freight=>done({documents,invoices,operations,library,draft,theme,freight}))))))));
}
function backupWorkspace({library,draft,theme,freight}){
 return {library,freight,quickDraft:draft??null,...(theme!==undefined?{settings:workspaceSettings({theme})}:{})};
}
function exportDocumentBackup(asOf){return tx(workspaceStores,"readonly",(t,q,done)=>snapshotStores(t,q,state=>done(makeFullBackup(state.documents,state.invoices,asOf,state.operations,backupWorkspace(state)))));}
function snapshotForImport(t,q,done){
 snapshotStores(t,q,state=>{const w=t.objectStore("workspace");q(w.get("preImport"),previous=>q(w.get(freightRecoveryKey),protectedRecovery=>done({...state,protectedRecovery},previous)))});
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
 const incoming=parseFullBackup(raw,asOf);
 // Older writers could link an invoice before this quote's recorded acceptance.
 // Report only a known earlier issued revision; keep the graph and restore policy unchanged.
 const earlierQuoteRevisions=new Map(incoming.documents.filter(d=>d.kind==="quote"&&d.quoteLifecycle?.state==="accepted").map(d=>[d.id,d.quoteLifecycle.issuedRevision]));
 const earlierIssuedQuoteLinks=incoming.documents.filter(d=>d.kind==="invoice"&&d.sourceDocumentId!==null&&earlierQuoteRevisions.get(d.sourceDocumentId)===d.sourceRevision).length;
 return tx(workspaceStores,"readonly",(t,q,done)=>{
  requireImportedRows(t,incoming);
  if(incoming.documents.some(r=>isCleaningLinkedQuote(r.industryInput)))requireCleaningQuoteGeneration(t);
  snapshotForImport(t,q,(state,previous)=>{
  const rows=mergeFullBackup(state.documents,state.invoices,incoming,state.operations,asOf,backupWorkspace(state));
  // The preview handle identifies both the parsed file and the reviewed state. Only
  // its counts are exposed to the confirmation UI; the full snapshot stays private.
  const review=Object.freeze({freight:rows.addedFreight,documents:rows.documents.length,invoices:rows.invoices.length,detached:rows.detached,operations:rows.operations.length,library:rows.library.length,quickDraft:rows.quickDraft!==null,...(rows.settings?{theme:rows.settings.theme}:{}),...(earlierIssuedQuoteLinks?{earlierIssuedQuoteLinks}:{})});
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
  requireImportedRows(t,approved.incoming);
  if(approved.incoming.documents.some(r=>isCleaningLinkedQuote(r.industryInput)))requireCleaningQuoteGeneration(t);
  snapshotForImport(t,q,(state,previous)=>{
  if(previous!==approved.previous||!sameBackupState(state,approved.state))throw recheckImport();
  const {documents,invoices,operations}=state,workspace=backupWorkspace(state);
  const rows=mergeFullBackup(documents,invoices,approved.incoming,operations,asOf,workspace),before=makeFullBackup(documents,invoices,asOf,operations,workspace),w=t.objectStore("workspace");
  // Recovery snapshot and all imported rows are committed together or not at all.
  q(w.put(before,"preImport"),()=>{});
  // Older supported clients may update preImport but cannot replace this last freight-inclusive copy.
  if(state.freight?.length)q(w.put(before,freightRecoveryKey),()=>{});
  if(rows.addedFreight)q(w.put(rows.freight,freightKey),()=>{});
  for(const r of rows.documents)q(t.objectStore("documents").add(r),()=>{});
  for(const r of rows.invoices)q(t.objectStore("invoices").add(r),()=>{});
  for(const r of rows.operations)q(t.objectStore("operations").add(r),()=>{});
  for(const r of rows.library)q(t.objectStore("entries").add(r),()=>{});
  if(rows.quickDraft!==null)q(w.add(rows.quickDraft,"current"),()=>{});
  if(rows.settings&&workspace.settings===undefined)q(w.add(rows.settings.theme,themeKey),()=>{});
  const expected=financialSummary([...documents,...rows.documents],[...invoices,...rows.invoices],asOf);
  q(t.objectStore("documents").getAll(),saved=>q(t.objectStore("invoices").getAll(),posted=>{
   if(saved.length!==documents.length+rows.documents.length||posted.length!==invoices.length+rows.invoices.length||financialSummary(saved,posted,asOf)!==expected)throw Error("Balance verification failed. Nothing was imported.");
   done(review);
  }));
  });
 });
}
function previousWorkspaceBackup(){return tx(["workspace"],"readonly",(t,q,done)=>q(t.objectStore("workspace").get("preImport"),done))}
export function previousFreightWorkspaceBackup(){return tx(["workspace"],"readonly",(t,q,done)=>q(t.objectStore("workspace").get(freightRecoveryKey),done))}
export {exportDocumentBackup,previewDocumentImport,importDocumentBackup,previousWorkspaceBackup,readWorkspaceTheme,saveWorkspaceTheme};

function restoreRevision(active,revision){
 return tx(["documents"],"readwrite",(t,q,done)=>{
  const s=t.objectStore("documents");q(s.get(active.id),old=>{
   if(old?.industryInput)throw Error("Use industry workspace.");const r=restoreDocumentRevision(old,active.revision,revision);q(s.put(r),()=>done(r));
  });
 });
}
export {restoreRevision};

const linkedStableDraft=linkedStableReviewLogic({canonicalIndustry,quoteLocked,makeId:()=>crypto.randomUUID()});
function withCurrentLinkedStableDraft(t,q,active,step){
 // This guard recognizes only the transaction approved by the existing two
 // V6 marker checks; never infer permission from a page-load status or DB name.
 requireStableRowGeneration(t);
 const store=t.objectStore("documents");
 q(store.get(active.id),quote=>{
  if(!quote||quote.revision!==active.revision||!isCleaningLinkedQuote(quote.industryInput)||!quote.sourceDocumentId)
   throw Error("Reopen the current linked cleaning quote.");
  q(store.get(quote.sourceDocumentId),source=>{
   q(store.index("sourceDocumentId").count(quote.id),n=>{
    if(n!==0)throw Error("This quote has dependent documents. Nothing changed.");
    step(store,quote,source);
   });
  });
 });
}
export function prepareLinkedStableAllocation(active){
 return tx(["documents"],"readonly",(t,q,done)=>withCurrentLinkedStableDraft(t,q,active,(_,quote,source)=>{
  done(linkedStableDraft.prepare(quote,source,[]));
 }));
}
export function confirmLinkedStableAllocation(token,accepted){return linkedStableDraft.confirm(token,accepted)}
export function saveLinkedStableAllocation(active,token,input){
 return tx(["documents"],"readwrite",(t,q,done)=>withCurrentLinkedStableDraft(t,q,active,(store,quote,source)=>{
  const record=linkedStableDraft.commit(token,quote,source,[],input);
  requireSavedRows(t,record);q(store.put(record),()=>done(record));
 }));
}
function saveIndustry(input,active=null){return tx(["documents"],"readwrite",(t,q,done)=>{
 if(isCleaningLinkedQuote(input))requireCleaningQuoteGeneration(t);
 const s=t.objectStore("documents");
 if(!active){const r=newIndustry(input,crypto.randomUUID());requireSavedRows(t,r);q(s.add(r),()=>done(r));return}
 q(s.get(active.id),old=>{const r=reviseIndustry(old,active.revision,input);requireSavedRows(t,r);if(r.priorProgressId){q(s.get(r.priorProgressId),prior=>{checkProgressContinuation(prior,r);q(s.put(r),()=>done(r))});return}q(s.put(r),()=>done(r))});
})}
function deriveIndustryDocument(active,target,date,review){return tx(["documents"],"readwrite",(t,q,done)=>{
 if(target===cleaningLinkedQuotePath)requireCleaningQuoteGeneration(t);
 const s=t.objectStore("documents");q(s.get(active.id),old=>{
  if(!old||old.revision!==active.revision)throw Error("Document changed in another tab. Reopen it first.");
  if(target!=="copy")requireCurrentAcceptedQuoteDay(old,date);
  const r=deriveIndustry(old,target,crypto.randomUUID(),date,review);requireSavedRows(t,r);const add=()=>q(s.add(r),()=>done(r));if(target!=="copy"&&r.kind==="invoice")guardDirect(s,q,old,add);else add();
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
   const r=transitionQuote(old,active.revision,next,details,asOf);requireSavedRows(t,r);q(s.put(r),()=>done(r));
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
     if(action==="invoice"||action==="start"||action==="change"){
      q(s.getAll(),docs=>{
       if(action!=="start"&&(old.cancellations||action==="invoice"&&old.fund||docs.some(r=>usesQuote(r,old.id))))throw Error("Use split billing for this quote. Its existing allocations are protected.");
      });
     }
     if(action==="invoice"){
      const n=convertWork(old,expected,crypto.randomUUID(),asOf),result={...old,workOrder:n.workOrder};
      q(s.add(n.invoice),()=>q(s.put(result),()=>done({quote:result,invoice:n.invoice})));
     }else{
      if(action==="start")requireCurrentAcceptedQuoteDay(old,asOf);
      const w=action==="start"?startWorkOrder(old,input,crypto.randomUUID(),asOf,review):updateWork(old,expected,action,input,crypto.randomUUID(),asOf);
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
   q(s.getAll(),docs=>{if(docs.some(x=>x.advancePayment&&depositKey(x.advancePayment)===key||x.fund&&depositKey({...x.document,reference:x.fund.reference})===key))throw Error("Deposit reference already recorded.");
    q(t.objectStore("invoices").getAll(),invoices=>{if(invoices.some(x=>x.events.some(e=>e.kind==="payment"&&e.reference&&depositKey({...e,business:x.business,currency:x.currency})===key)))throw Error("Payment reference already recorded in the tracker.");q(s.put(next),()=>done(next))});
   });
  });
 });
}
export {saveContractorDeposit};

// The same read/write transaction sees both reservations and posted payments,
// including another tab's last successful write. No saved counters to reconcile.
export function postBilling(request,day){
 return tx(["documents","invoices"],"readwrite",(t,q,done)=>{
  const store=t.objectStore("documents");
  q(store.getAll(),docs=>q(t.objectStore("invoices").getAll(),ledger=>{
   const {action,id,links,reviews}=request;
   if(action==="reserve"){
    const previous=docs.find(r=>r.id===id);
    if(previous){
     if(JSON.stringify(previous.billing)!==JSON.stringify(links))throw Error("Operation already used.");
     return done(previous);
    }
    const draft=buildInvoice(docs,links,id,day);
    for(const b of links){
     const source=docs.find(r=>r.id===b.source);
     if(source.workOrder&&(source.workOrder.status!=="completed"||source.workOrder.revision!==b.workRevision))throw Error("Refresh the completed work order first.");
     requireCurrentAcceptedQuoteDay(source,day);
     assertQuoteConversion(source,day,reviews?.get(b.source));
    }
    validateBilling([...docs,draft],ledger,day);
    return q(store.add(draft),()=>done(draft));
   }
   const source=docs.find(r=>r.id===id);
   if(!source||source.revision!==request.revision||source.workOrder?.revision!==request.workRevision)throw Error("Quote changed. Refresh before continuing.");
   requireCurrentAcceptedQuoteDay(source,day);
   if(action==="fund"){
    if(source.fund)throw Error("Deposit already recorded.");
    source.fund={...request.fund,id:crypto.randomUUID()};
   }else if(action==="refund"){
    if(!source.fund||source.fund.id!==request.fundId)throw Error("Reopen the deposit.");
    source.fund.refunds=[...(source.fund.refunds||[]),{value:request.value,reference:request.reference,date:day}];
   }else if(action==="cancel"){
    if(source.workOrder?.status==="open"||!request.entries?.length)throw Error("Choose available amounts after work completion.");
    source.cancellations=[...(source.cancellations||[]),...request.entries.map(e=>({...e,date:day,reason:request.reason}))];
   }else throw Error("Unknown billing action.");
   validateBilling(docs,ledger,day);
   q(store.put(source),()=>done(source));
  }));
 });
}

export function reviewBalances(review){
 const data=importPreviews.get(review);
 if(!data)throw Error("Review this backup again.");
 const {incoming,state,asOf}=data;
 const summary=r=>financialSummary(r.documents,r.invoices,asOf);
 return "Saved here ("+state.documents.length+" documents)\n"+summary(state)+"\nIncoming file\n"+summary(incoming)+"\nAfter import\n"+
  financialSummary([...state.documents,...incoming.documents],[...state.invoices,...incoming.invoices],asOf);
}

export async function previewDraftRecovery(raw,day){
 const original=parseFullBackup(raw,day);
 const drafts=recoverDraftCopies(original,()=>crypto.randomUUID());
 const converted=makeFullBackup(drafts,[],day,[],{library:[],quickDraft:null,freight:[]});
 return previewDocumentImport(converted,day);
}

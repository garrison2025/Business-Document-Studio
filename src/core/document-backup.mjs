import {hasBilling,validateBilling} from "./billing.mjs";
import {party,catalog} from "./library.mjs";
import {depositConflictCheck,validateDeposit,depositEvent,depositKey} from "./advance-payment.mjs";
import {validateVoidInfo} from "./tracker.mjs";
import {validateWorkOrder,checkWorkInvoice} from "./work-workflow.mjs";
import {validateQuoteLifecycle} from "./quote-lifecycle.mjs";
import {validateOperations} from "./operation-workflow.mjs";
import {checkProgressContinuation,cleanIndustryHistory,canonicalIndustry,industryTargets} from "./industry-workflow.mjs";
import {cleanDocument,calculate,conversionTargets,cleanHistory} from "./documents.mjs";
import {isCleaningLinkedQuote} from "./industry-config.mjs";
import {parseBackup,mergeBackup} from "./backup.mjs";
// Keep browser-local parsing bounded; tracker-only and paired-memo limits are separate.
const DOCUMENT_BACKUP_MAX_BYTES=12*1024*1024,MAX_RECORDS=5000;
const CLEANING_QUOTE_BACKUP_VERSION=5, STABLE_ROWS_VERSION=6;
const needsSeven=r=>r&&(hasBilling(r)||!!r.industryInput?.progress?.rounding||Array.isArray(r.industryHistory)&&r.industryHistory.some(h=>h?.input?.progress?.rounding));
const stable=d=>d?.allocationMode!==undefined;
const hasStable=(docs,quick)=>stable(quick)||docs.some(r=>stable(r?.document)||(Array.isArray(r?.history)&&r.history.some(v=>stable(v?.document))));
function assertDocumentBackupSize(bytes){
 if(!Number.isSafeInteger(bytes)||bytes<0||bytes>DOCUMENT_BACKUP_MAX_BYTES)throw Error("Document backup exceeds 12 MiB. Keep the original backup. No saved data changed.");
}
function obj(v){if(!v||typeof v!=="object"||Array.isArray(v)||Object.keys(v).some(k=>["__proto__","constructor","prototype"].includes(k)))throw Error("Invalid or unsafe backup object");return v}
function id(v){if(typeof v!=="string"||!/^[a-zA-Z0-9_-]{1,100}$/.test(v))throw Error("Invalid document identity");return v}
function rev(v){if(!Number.isSafeInteger(v)||v<0||v>=Number.MAX_SAFE_INTEGER)throw Error("Invalid document revision");return v}
function requiresCleaningQuoteBackup(v){return isCleaningLinkedQuote(v?.industryInput);}
function canonical(v,asOf){
 obj(v);const document=cleanDocument(obj(v.document)),rootId=id(v.rootId),recordId=id(v.id);
 if(v.kind!==document.kind||!["draft","issued"].includes(v.status))throw Error("Invalid document state");
 const sourceDocumentId=v.sourceDocumentId===null?null:id(v.sourceDocumentId),sourceRevision=sourceDocumentId===null?null:rev(v.sourceRevision),revision=rev(v.revision);
 if(sourceDocumentId===null&&(rootId!==recordId||v.sourceRevision!==null)||sourceDocumentId!==null&&(rootId===recordId||sourceDocumentId===recordId))throw Error("Invalid conversion identity");
 const r={id:recordId,rootId,kind:document.kind,workflowKey:JSON.stringify([rootId,document.kind]),sourceDocumentId,sourceRevision,status:v.status,revision,document};
 for(const k of ["billing","fund","cancellations"])if(v[k]!==undefined)r[k]=v[k];
 if(v.history!==undefined)r.history=cleanHistory({...r,history:v.history});
 if(v.industryInput!==undefined){const x=canonicalIndustry(v.industryInput);if(JSON.stringify(x.projection)!==JSON.stringify(r.document)||r.history?.length)throw Error("Industry input and calculated document do not match");r.industryInput=x.input}
 if(v.industryInput?.progress?.rounding&&!v.priorProgressId&&(v.industryInput.progress.carry!=="0"||Number(v.industryInput.progress.prior_gross)!==0))throw Error("A rounding carry needs its prior progress invoice.");
 if(v.priorProgressId!==undefined)r.priorProgressId=id(v.priorProgressId);
 if(v.industryHistory!==undefined){if(!r.industryInput)throw Error("Industry history requires industry input");r.industryHistory=cleanIndustryHistory({...r,industryHistory:v.industryHistory})}
 if(v.quoteLifecycle!==undefined)r.quoteLifecycle=validateQuoteLifecycle({...r,quoteLifecycle:v.quoteLifecycle},asOf);
 if(v.workOrder!==undefined)r.workOrder=validateWorkOrder(r,v.workOrder,asOf);
 if(v.workOrderId!==undefined||v.workRevision!==undefined){r.workOrderId=id(v.workOrderId);r.workRevision=rev(v.workRevision);if(r.kind!=="invoice"||r.industryInput||!r.sourceDocumentId)throw Error("Invalid work invoice reference");}
 if(v.advancePayment!==undefined)r.advancePayment=validateDeposit(r,v.advancePayment,asOf);
 if(v.status==="issued"){
  if(r.kind!=="invoice"||revision===0||!document.business.trim()||!document.customer.trim()||!document.number.trim()||document.lines.some(l=>!l.description.trim()))throw Error("Invalid issued document");
  r.trackerId=id(v.trackerId);
  if(v.voidInfo!==undefined)r.voidInfo=validateVoidInfo({issueDate:document.issueDate},v.voidInfo,asOf);
 }else if(v.trackerId!==undefined||v.voidInfo!==undefined)throw Error("Draft cannot link to an issued tracker record");
 return r;
}
function validateGraph(documents,invoices){
 const byId=new Map(),workflow=new Set(),trackerById=new Map(invoices.map(r=>[r.id,r])),trackerByRoot=new Map(invoices.filter(r=>r.sourceRoot).map(r=>[r.sourceRoot,r])),roots=new Set();
 for(const r of documents){if(byId.has(r.id)||workflow.has(r.workflowKey))throw Error("Duplicate document or conversion workflow");byId.set(r.id,r);workflow.add(r.workflowKey);roots.add(r.rootId)}
 const workIds=new Set(byId.keys()),depositIds=new Set(),depositKeys=new Set(),ledgerIds=new Set(invoices.flatMap(x=>x.events.map(e=>e.id)));
 for(const r of documents)if(r.advancePayment){const p=r.advancePayment,k=depositKey(p);if(depositIds.has(p.id)||depositKeys.has(k)||byId.has(p.id)||r.status==="draft"&&ledgerIds.has(p.id))throw Error("Duplicate deposit payment");depositIds.add(p.id);depositKeys.add(k);}

 for(const r of documents)if(r.workOrder){for(const x of [r.workOrder,...r.workOrder.changes]){if(workIds.has(x.id))throw Error("Duplicate work identity");workIds.add(x.id)}}
 for(const r of documents){
  if(r.workOrderId)checkWorkInvoice(byId.get(r.sourceDocumentId)||{},r);
  if(r.workOrder){const w=r.workOrder,linked=documents.find(x=>x.rootId===r.rootId&&x.kind==="invoice");if(w.status==="invoiced"){if(!linked)throw Error("Missing work invoice");checkWorkInvoice(r,linked)}else if(linked||trackerByRoot.has(r.rootId))throw Error("Work order conflicts with an existing invoice");}
  if(r.priorProgressId){
   checkProgressContinuation(byId.get(r.priorProgressId),r);
   if(documents.some(other=>other.id!==r.id&&other.priorProgressId===r.priorProgressId))throw Error("Duplicate progress successor.");
   const seen=new Set([r.id]);let cursor=r;
   while(cursor.priorProgressId){if(seen.has(cursor.priorProgressId))throw Error("Circular progress chain.");seen.add(cursor.priorProgressId);cursor=byId.get(cursor.priorProgressId);if(!cursor)throw Error("Missing prior progress invoice.");}
  }
  const root=byId.get(r.rootId);
  if(!root||root.sourceDocumentId!==null)throw Error("Missing workflow root");
  if(requiresCleaningQuoteBackup(r)&&r.sourceDocumentId===null)throw Error("A cleaning quote must link to a saved cleaning estimate.");
  if(r.sourceDocumentId!==null){const source=byId.get(r.sourceDocumentId);if(!source||source.rootId!==r.rootId||source.revision<r.sourceRevision||!conversionTargets(source.kind).includes(r.kind))throw Error("Invalid conversion source or revision");if(!!source.industryInput!==!!r.industryInput||r.industryInput&&!industryTargets(source.industryInput.path).some(t=>t.path===r.industryInput.path))throw Error("Invalid industry conversion source")}
  if(r.status==="issued"){
   const t=trackerById.get(r.trackerId),d=r.document;
   if(!t||JSON.stringify(t.voidInfo)!==JSON.stringify(r.voidInfo)||t.sourceRoot!==r.rootId||t.sourceDocumentId!==r.id||t.total!==calculate(d).total||t.business!==d.business.trim()||t.customer!==d.customer.trim()||t.number!==d.number.trim()||t.currency!==d.currency||t.issueDate!==d.issueDate||t.dueDate!==d.dueDate)throw Error("Issued document and tracker record do not match");
   const linked=t.events.filter(e=>e.advanceDocumentId!==undefined);if(r.advancePayment){const p=r.advancePayment,e=linked[0];if(linked.length!==1||!e||e.id!==p.id||e.advanceDocumentId!==r.id||e.amount!==p.amount||e.date!==p.date||e.method!==p.method||e.reference!==p.reference)throw Error("Deposit and linked ledger payment differ.");}else if(linked.length)throw Error("Missing source deposit");
  }else if(r.kind==="invoice"&&trackerByRoot.has(r.rootId))throw Error("Draft conflicts with an already issued workflow");
 }
 let detached=0;
 for(const t of invoices){
  if(!t.sourceRoot)continue;
  if(!roots.has(t.sourceRoot)){if(byId.has(t.sourceDocumentId))throw Error("Tracker source identity conflict");detached++;continue}
  const d=byId.get(t.sourceDocumentId);
  if(!d||d.rootId!==t.sourceRoot||d.status!=="issued"||d.trackerId!==t.id)throw Error("Tracker references a missing or mismatched issued document");
 }
 return detached;
}
function workspaceData(entries,quickDraft){
 if(!Array.isArray(entries)||entries.length>MAX_RECORDS)throw Error("Invalid shortcut library or record count");
 const keys=new Set(),library=entries.map(v=>{
  obj(v);const e=v.kind==="catalog"?catalog(v,v.currency):party(v.kind,v.name);
  if(v.key!==e.key||keys.has(e.key))throw Error("Invalid or duplicate saved shortcut key");keys.add(e.key);return e;
 });
 let draft=null;if(quickDraft!==null){obj(quickDraft);draft=cleanDocument(quickDraft);}
 return {library,quickDraft:draft};
}
function workspaceSettings(value){
 obj(value);
 if(Object.keys(value).length!==1||!Object.hasOwn(value,"theme")||!["light","dark"].includes(value.theme))throw Error("Invalid workspace theme in backup.");
 return {theme:value.theme};
}
function rejectBackupAttachments(data){
 const pending=[data];
 while(pending.length){
  const value=pending.pop();
  if(Object.hasOwn(value,"attachments"))throw Error("File attachments cannot be restored by this version. Keep the original backup. No saved data changed.");
  for(const child of Object.values(value))if(child&&typeof child==="object")pending.push(child);
 }
}
function parseDocumentBackup(raw,asOf){
 if(typeof raw!=="string")throw Error("Invalid document backup. No saved data changed.");
 // UTF-8 cannot be shorter than the input's UTF-16 code-unit count.
 assertDocumentBackupSize(raw.length);
 assertDocumentBackupSize(new TextEncoder().encode(raw).byteLength);
 const data=obj(JSON.parse(raw));
 if(![1,2,3,4,CLEANING_QUOTE_BACKUP_VERSION,STABLE_ROWS_VERSION,7].includes(data.schemaVersion)||data.type!=="bds-document-library"||!Array.isArray(data.documents)||data.documents.length>MAX_RECORDS||!Array.isArray(data.invoices)||data.invoices.length>MAX_RECORDS)throw Error("Unsupported document backup format or record count");
 rejectBackupAttachments(data);
 if((data.schemaVersion===7)!==data.documents.some(needsSeven))throw Error("Split billing requires backup version 7.");
 if(data.schemaVersion!==7&&(data.schemaVersion===STABLE_ROWS_VERSION)!==hasStable(data.documents,data.quickDraft))throw Error("Stable line allocations require version 6.");
 const hasCleaningQuote=data.documents.some(requiresCleaningQuoteBackup);
 if(data.schemaVersion===CLEANING_QUOTE_BACKUP_VERSION&&!hasCleaningQuote)throw Error("Unsupported document backup format or record count");
 if(data.schemaVersion<CLEANING_QUOTE_BACKUP_VERSION&&hasCleaningQuote)throw Error("Linked cleaning quotes require the newer backup format. No saved data changed.");
 const documents=data.documents.map(v=>canonical(v,asOf)),invoices=parseBackup(JSON.stringify({schemaVersion:1,invoices:data.invoices}),asOf);
 if(data.schemaVersion===7)validateBilling(documents,invoices,asOf);
 const operations=data.schemaVersion>=2?validateOperations(data.operations,asOf):[];
 if(data.schemaVersion===1&&data.operations!==undefined)throw Error("Operations require backup version 2");
 if(data.schemaVersion<3&&(data.library!==undefined||data.quickDraft!==undefined))throw Error("Workspace shortcuts require backup version 3 or later");
 if(data.schemaVersion<4&&data.settings!==undefined)throw Error("Workspace settings require backup version 4.");
 const extra=data.schemaVersion>=3&&!(data.schemaVersion===7&&data.library===undefined)?workspaceData(data.library,data.quickDraft):{library:[],quickDraft:null};
 if(data.schemaVersion===4||data.schemaVersion>=5&&data.settings!==undefined)extra.settings=workspaceSettings(data.settings);
 return {documents,invoices,operations,detached:validateGraph(documents,invoices),...extra};
}
function makeDocumentBackup(documents,invoices,asOf,operations=[],workspace=null){
 const extra=workspace===null?{}:workspaceData(workspace.library,workspace.quickDraft);
 if(workspace?.settings!==undefined)extra.settings=workspaceSettings(workspace.settings);
 const hasCleaningQuote=documents.some(requiresCleaningQuoteBackup);
 if(hasCleaningQuote&&workspace===null)throw Error("Export the full workspace to back up a linked cleaning quote.");
 const raw=JSON.stringify({type:"bds-document-library",schemaVersion:documents.some(needsSeven)?7:hasStable(documents,extra.quickDraft)?STABLE_ROWS_VERSION:hasCleaningQuote?CLEANING_QUOTE_BACKUP_VERSION:workspace===null?2:extra.settings?4:3,documents,invoices,operations,...extra});
 parseDocumentBackup(raw,asOf);return raw;
}
function mergeDocumentBackup(existingDocuments,existingInvoices,incoming,existingOperations=[],asOf,existingWorkspace=null){
 const existingIds=new Set(existingDocuments.map(r=>r.id)),existingRoots=new Set([...existingDocuments.map(r=>r.rootId),...existingInvoices.map(r=>r.sourceRoot).filter(Boolean)]);
 const incomingRoots=new Set([...incoming.documents.map(r=>r.rootId),...incoming.invoices.map(r=>r.sourceRoot).filter(Boolean)]);
 if(incoming.documents.some(r=>existingIds.has(r.id))||[...incomingRoots].some(r=>existingRoots.has(r)))throw Error("Backup conflicts with an existing document or workflow. No records imported.");
 mergeBackup(existingInvoices,incoming.invoices);
 const check=depositConflictCheck([...incoming.documents,...incoming.invoices]);
 if(check){existingDocuments.forEach(check);existingInvoices.forEach(check)}
 if(existingDocuments.length+incoming.documents.length>MAX_RECORDS||existingInvoices.length+incoming.invoices.length>MAX_RECORDS)throw Error("Combined record limit exceeded. No records imported.");
 validateBilling([...existingDocuments,...incoming.documents],[...existingInvoices,...incoming.invoices],asOf);
 validateGraph([...existingDocuments,...incoming.documents],[...existingInvoices,...incoming.invoices]);
 if(existingOperations.length||incoming.operations?.length){const ids=new Set(existingOperations.map(r=>r.id)),incomingIds=new Set((incoming.operations||[]).map(r=>r.id));if((incoming.operations||[]).some(r=>ids.has(r.id)||r.sourceId&&!incomingIds.has(r.sourceId)))throw Error("Operation backup conflicts with existing records");validateOperations([...existingOperations,...(incoming.operations||[])],asOf)}
 if(existingWorkspace!==null){
  const current=workspaceData(existingWorkspace.library,existingWorkspace.quickDraft),next=workspaceData(incoming.library||[],incoming.quickDraft??null);
  const savedSettings=existingWorkspace.settings===undefined?undefined:workspaceSettings(existingWorkspace.settings);
  if(savedSettings&&incoming.settings&&savedSettings.theme!==incoming.settings.theme)throw Error("The saved theme differs from this backup. Set your preferred theme to match before importing; no data was changed.");
  const keys=new Set(current.library.map(x=>x.key));
  if(next.library.some(x=>keys.has(x.key)))throw Error("Backup conflicts with an existing business, customer or service shortcut. No records imported.");
  if(current.quickDraft&&next.quickDraft)throw Error("Backup conflicts with the existing quick draft. Export or save it separately before clearing it; no records imported.");
  // Validate combined limits and every graph reference before any write.
  makeDocumentBackup([...existingDocuments,...incoming.documents],[...existingInvoices,...incoming.invoices],asOf,[...existingOperations,...incoming.operations],{library:[...current.library,...next.library],quickDraft:current.quickDraft||next.quickDraft,...(savedSettings||incoming.settings?{settings:savedSettings||incoming.settings}:{})});
 }
 return incoming;
}
export {assertDocumentBackupSize,parseDocumentBackup,makeDocumentBackup,mergeDocumentBackup,workspaceData,workspaceSettings};

// Recovery is deliberately a separate, explicit operation. Only isolated
// unissued drafts can be copied without re-creating an accounting workflow.
export function recoverDraftCopies(incoming,makeId){
 const referenced=new Set([...incoming.documents.flatMap(r=>[r.sourceDocumentId,r.priorProgressId]),...incoming.invoices.map(t=>t.sourceDocumentId)]);
 const drafts=incoming.documents.filter(r=>r.status==="draft"&&r.id===r.rootId&&!referenced.has(r.id)&&
  !r.quoteLifecycle&&!r.workOrder&&!r.advancePayment&&!r.priorProgressId&&!hasBilling(r)&&!r.industryInput?.progress?.rounding);
 if(!drafts.length)throw Error("This backup contains no independent drafts. Use the full restore on an empty workspace.");
 return drafts.map(r=>{
  const next=id(makeId());
  return {...r,id:next,rootId:next,workflowKey:JSON.stringify([next,r.kind]),document:{...r.document,number:""},
   ...(r.industryInput?{industryInput:{...r.industryInput,number:""}}:{})};
 });
}

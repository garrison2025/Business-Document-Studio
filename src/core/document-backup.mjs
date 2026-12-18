import {hasLinkedCredits} from "./linked-credit.mjs";
import {assertDepositMerge} from "./deposit-references.mjs";
import {validateAttachments} from "./attachments.mjs";
import {party,catalog} from "./library.mjs";
import {validateDeposit,depositEvent,depositKey} from "./advance-payment.mjs";
import {validateVoidInfo} from "./tracker.mjs";
import {validateWorkOrder,checkWorkInvoice} from "./work-workflow.mjs";
import {validateQuoteLifecycle} from "./quote-lifecycle.mjs";
import {validateOperations} from "./operation-workflow.mjs";
import {hasActiveProgressSuccessor,checkProgressContinuation,cleanIndustryHistory,canonicalIndustry,industryTargets} from "./industry-workflow.mjs";
import {cleanDocument,calculate,conversionTargets,cleanHistory} from "./documents.mjs";
import {replacementLink,validateReplacement,protectReplacementNumbers} from "./formal-replacement.mjs";
import {parseBackup,mergeBackup} from "./backup.mjs";
export const workspaceBackupCompatibility=9;
const MAX_BYTES=10*1024*1024,MAX_RECORDS=5000;
function obj(v){if(!v||typeof v!=="object"||Array.isArray(v)||Object.keys(v).some(k=>["__proto__","constructor","prototype"].includes(k)))throw Error("Invalid or unsafe backup object");return v}
function id(v){if(typeof v!=="string"||!/^[a-zA-Z0-9_-]{1,100}$/.test(v))throw Error("Invalid document identity");return v}
function rev(v){if(!Number.isSafeInteger(v)||v<0||v>=Number.MAX_SAFE_INTEGER)throw Error("Invalid document revision");return v}
function rejectAttachments(v){
 if(Object.hasOwn(v,"attachments"))throw Error("File attachments cannot be restored by this version. Keep the original backup. No saved data changed.");
 return v;
}
function scanAttachments(v){const allowed=new Set(v.schemaVersion>=8&&Array.isArray(v.documents)?v.documents:[]),stack=[v];while(stack.length){const next=stack.pop();if(next&&typeof next==="object"){if(!allowed.has(next))rejectAttachments(next);for(const child of Object.values(next))stack.push(child)}}}
function hasExtendedData(v){const stack=[v];while(stack.length){const next=stack.pop();if(!next||typeof next!=="object")continue;if(typeof next.style==="string"&&!["classic","modern","minimal"].includes(next.style)||Array.isArray(next.lines)&&next.lines.some(l=>l&&Object.hasOwn(l,"id"))||["businessAddress","businessPhone","businessEmail","customerAddress","customerPhone","customerEmail"].some(k=>Object.hasOwn(next,k)&&next[k]!==""))return true;for(const child of Object.values(next))stack.push(child)}return false}
const hasAttachments=docs=>docs.some(r=>r&&Object.hasOwn(r,"attachments"));
const hasReductions=docs=>docs.some(r=>Array.isArray(r?.workOrder?.changes)&&r.workOrder.changes.some(c=>c&&Object.hasOwn(c,"reduction")));
function canonical(v,asOf){
 obj(v);const document=cleanDocument(obj(v.document)),rootId=id(v.rootId),recordId=id(v.id);
 if(v.kind!==document.kind||!["draft","issued"].includes(v.status))throw Error("Invalid document state");
 const sourceDocumentId=v.sourceDocumentId===null?null:id(v.sourceDocumentId),sourceRevision=sourceDocumentId===null?null:rev(v.sourceRevision),revision=rev(v.revision);
 if(sourceDocumentId===null&&(rootId!==recordId||v.sourceRevision!==null)||sourceDocumentId!==null&&(rootId===recordId||sourceDocumentId===recordId))throw Error("Invalid conversion identity");
 const r={id:recordId,rootId,kind:document.kind,workflowKey:JSON.stringify([rootId,document.kind]),sourceDocumentId,sourceRevision,status:v.status,revision,document};
 if(v.attachments!==undefined)r.attachments=validateAttachments(v.attachments);
 if(v.history!==undefined)r.history=cleanHistory({...r,history:v.history});
 if(v.industryInput!==undefined){const x=canonicalIndustry(v.industryInput);if(JSON.stringify(x.projection)!==JSON.stringify(r.document)||r.history?.length)throw Error("Industry input and calculated document do not match");r.industryInput=x.input}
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
 if(v.formalReplacement!==undefined)r.formalReplacement=replacementLink(v.formalReplacement,r.status==="issued");
 return r;
}
function validateGraph(documents,invoices,asOf){
 protectReplacementNumbers([],invoices);
 const byId=new Map(),workflow=new Set(),trackerById=new Map(invoices.map(r=>[r.id,r])),trackerByRoot=new Map(invoices.filter(r=>r.sourceRoot).map(r=>[r.sourceRoot,r])),roots=new Set();
 for(const r of documents){if(byId.has(r.id)||workflow.has(r.workflowKey))throw Error("Duplicate document or conversion workflow");byId.set(r.id,r);workflow.add(r.workflowKey);roots.add(r.rootId)}
 const workIds=new Set(byId.keys()),depositIds=new Set(),depositKeys=new Set(),ledgerIds=new Set(invoices.flatMap(x=>x.events.map(e=>e.id)));
 for(const r of documents)if(r.advancePayment){const p=r.advancePayment,k=depositKey(p);if(depositIds.has(p.id)||depositKeys.has(k)||byId.has(p.id)||r.status==="draft"&&ledgerIds.has(p.id))throw Error("Duplicate deposit payment");depositIds.add(p.id);depositKeys.add(k);}

 for(const r of documents)if(r.workOrder){for(const x of [r.workOrder,...r.workOrder.changes]){if(workIds.has(x.id))throw Error("Duplicate work identity");workIds.add(x.id)}}
 for(const r of documents){
  if(r.formalReplacement){
   const f=r.formalReplacement;
   validateReplacement(r,byId.get(f.originalId),trackerById.get(f.originalTrackerId),documents,asOf);
  }
  if(r.workOrderId)checkWorkInvoice(byId.get(r.sourceDocumentId)||{},r);
  if(r.workOrder){const w=r.workOrder,linked=documents.find(x=>x.rootId===r.rootId&&x.kind==="invoice");if(w.status==="invoiced"){if(!linked)throw Error("Missing work invoice");checkWorkInvoice(r,linked)}else if(linked||trackerByRoot.has(r.rootId))throw Error("Work order conflicts with an existing invoice");}
  if(r.priorProgressId){
   checkProgressContinuation(byId.get(r.priorProgressId),r);
   if(!r.voidInfo&&hasActiveProgressSuccessor(documents,r.priorProgressId,r.id))throw Error("Duplicate active progress successor.");
   const seen=new Set([r.id]);let cursor=r;
   while(cursor.priorProgressId){if(seen.has(cursor.priorProgressId))throw Error("Circular progress chain.");seen.add(cursor.priorProgressId);cursor=byId.get(cursor.priorProgressId);if(!cursor)throw Error("Missing prior progress invoice.");}
  }
  const root=byId.get(r.rootId);
  if(!root||root.sourceDocumentId!==null)throw Error("Missing workflow root");
  if(r.sourceDocumentId!==null){const source=byId.get(r.sourceDocumentId);if(!source||source.rootId!==r.rootId||source.revision<r.sourceRevision||!conversionTargets(source.kind).includes(r.kind))throw Error("Invalid conversion source or revision");if(!!source.industryInput!==!!r.industryInput||r.industryInput&&!industryTargets(source.industryInput.path).some(t=>t.path===r.industryInput.path))throw Error("Invalid industry conversion source")}
  if(r.status==="issued"){
   const t=trackerById.get(r.trackerId),d=r.document;
   if(!t||JSON.stringify(t.voidInfo)!==JSON.stringify(r.voidInfo)||t.sourceRoot!==r.rootId||t.sourceDocumentId!==r.id||t.total!==calculate(d).total||t.business!==d.business.trim()||t.customer!==d.customer.trim()||t.number!==d.number.trim()||t.currency!==d.currency||t.issueDate!==d.issueDate||t.dueDate!==d.dueDate)throw Error("Issued document and tracker record do not match");
   if(JSON.stringify(t.formalReplacement)!==JSON.stringify(r.formalReplacement))throw Error("Formal replacement and tracker link do not match.");
   const linked=t.events.filter(e=>e.advanceDocumentId!==undefined);if(r.advancePayment){const p=r.advancePayment,e=linked[0];if(linked.length!==1||!e||e.id!==p.id||e.advanceDocumentId!==r.id||e.amount!==p.amount||e.date!==p.date||e.method!==p.method||e.reference!==p.reference)throw Error("Deposit and linked ledger payment differ.");}else if(linked.length)throw Error("Missing source deposit");
  }else if(r.kind==="invoice"&&trackerByRoot.has(r.rootId))throw Error("Draft conflicts with an already issued workflow");
 }
 let detached=0;
 for(const t of invoices){
  if(t.formalReplacement&&!byId.get(t.sourceDocumentId)?.formalReplacement)throw Error("Formal replacement is missing its source records.");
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
  obj(v);const e=v.kind==="catalog"?catalog(v,v.currency):party(v.kind,v.name,v);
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
function parseDocumentBackup(raw,asOf){
 if(typeof raw!=="string"||new TextEncoder().encode(raw).byteLength>MAX_BYTES)throw Error("Document backup exceeds 10 MB");
 const data=obj(JSON.parse(raw));
 scanAttachments(data);
 if(![1,2,3,4,5,6,7,8,9].includes(data.schemaVersion)||data.type!=="bds-document-library"||!Array.isArray(data.documents)||data.documents.length>MAX_RECORDS||!Array.isArray(data.invoices)||data.invoices.length>MAX_RECORDS)throw Error("Unsupported document backup format or record count");
 const linked=data.schemaVersion===9;
 if(linked!==data.invoices.some(r=>Array.isArray(r?.events)&&hasLinkedCredits(r)))throw Error("Linked item credits require backup version 9");
 const files=hasAttachments(data.documents);
 if(!linked&&(data.schemaVersion===8)!==files)throw Error("Attachments require backup version 8. No saved data changed.");
 const reduced=hasReductions(data.documents);
 if(!linked&&!files&&(data.schemaVersion===7)!==reduced)throw Error("Approved work reductions require backup version 7. No saved data changed.");
 const extended=data.schemaVersion>=6;
 if(data.schemaVersion===6&&!hasExtendedData(data))throw Error("Version 6 requires extended document data.");
 if(!extended&&hasExtendedData(data))throw Error("Stable line identities and contact details require backup version 6. No saved data changed.");
 const formal=data.schemaVersion===5||extended&&Object.hasOwn(data,"formalReplacements");
 if(!formal&&(Object.hasOwn(data,"formalReplacements")||[...data.documents,...data.invoices].some(r=>r&&Object.hasOwn(r,"formalReplacement"))))
  throw Error("Formal replacement links require workspace backup version 5.");
 const documents=data.documents.map(v=>canonical(v,asOf));
 const invoices=parseBackup(JSON.stringify({schemaVersion:1,invoices:data.invoices}),asOf,{allowFormalReplacement:formal,linkedDocuments:linked?new Map(documents.map(d=>[d.id,d])):null});
 if(linked&&data.invoices.reduce((n,r)=>n+r.events.filter(e=>e.linkedItems!==undefined).length,0)!==invoices.reduce((n,r)=>n+r.events.filter(e=>e.linkedItems!==undefined).length,0))throw Error("Linked credits were not preserved. Reload the latest workspace.");
 if(formal||extended){
  const schema=["type","schemaVersion","documents","invoices","operations","library","quickDraft","settings","formalReplacements"];
  if(Object.keys(data).some(k=>!schema.includes(k)))throw Error("Unsupported formal replacement backup fields.");
  const expected=documents.filter(r=>r.formalReplacement).map(r=>r.id).sort();
  if(formal&&(!expected.length||JSON.stringify(data.formalReplacements)!==JSON.stringify(expected)))
   throw Error("Formal replacement backup index is missing or does not match its records.");
 }
 const operations=data.schemaVersion>=2?validateOperations(data.operations,asOf):[];
 if(data.schemaVersion===1&&data.operations!==undefined)throw Error("Operations require backup version 2");
 if(data.schemaVersion<3&&(data.library!==undefined||data.quickDraft!==undefined))throw Error("Workspace shortcuts require backup version 3 or later");
 if(data.schemaVersion<4&&data.settings!==undefined)throw Error("Workspace settings require backup version 4 or later.");
 const extra=data.schemaVersion>=3?workspaceData(data.library,data.quickDraft):{library:[],quickDraft:null};
 if(data.schemaVersion===4||(formal||extended)&&data.settings!==undefined)extra.settings=workspaceSettings(data.settings);
 return {documents,invoices,operations,detached:validateGraph(documents,invoices,asOf),...extra};
}
function makeDocumentBackup(documents,invoices,asOf,operations=[],workspace=null){
 const formalReplacements=documents.filter(r=>r.formalReplacement).map(r=>r.id).sort();
 const formal=formalReplacements.length>0||invoices.some(r=>r.formalReplacement);
 const linked=invoices.some(hasLinkedCredits),files=hasAttachments(documents),reduced=hasReductions(documents),extended=linked||files||reduced||hasExtendedData({documents,operations,workspace});
 const extra=workspace===null?(formal||extended?{library:[],quickDraft:null}:{}):workspaceData(workspace.library,workspace.quickDraft);
 if(workspace?.settings!==undefined)extra.settings=workspaceSettings(workspace.settings);
 const raw=JSON.stringify({type:"bds-document-library",schemaVersion:linked?9:files?8:reduced?7:extended?6:formal?5:workspace===null?2:extra.settings?4:3,documents,invoices,operations,...extra,...(formal?{formalReplacements}:{})});
 parseDocumentBackup(raw,asOf);return raw;
}
function mergeDocumentBackup(existingDocuments,existingInvoices,incoming,existingOperations=[],asOf,existingWorkspace=null){
 const existingIds=new Set(existingDocuments.map(r=>r.id)),existingRoots=new Set([...existingDocuments.map(r=>r.rootId),...existingInvoices.map(r=>r.sourceRoot).filter(Boolean)]);
 const incomingRoots=new Set([...incoming.documents.map(r=>r.rootId),...incoming.invoices.map(r=>r.sourceRoot).filter(Boolean)]);
 if(incoming.documents.some(r=>existingIds.has(r.id))||[...incomingRoots].some(r=>existingRoots.has(r)))throw Error("Backup conflicts with an existing document or workflow. No records imported.");
 assertDepositMerge(existingDocuments,existingInvoices,incoming.documents,incoming.invoices);
 mergeBackup(existingInvoices,incoming.invoices);
 if(existingDocuments.length+incoming.documents.length>MAX_RECORDS||existingInvoices.length+incoming.invoices.length>MAX_RECORDS)throw Error("Combined record limit exceeded. No records imported.");
 validateGraph([...existingDocuments,...incoming.documents],[...existingInvoices,...incoming.invoices],asOf);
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
export {parseDocumentBackup,makeDocumentBackup,mergeDocumentBackup,workspaceData,workspaceSettings};

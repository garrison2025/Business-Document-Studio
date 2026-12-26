import {cleanDetails} from "./document-details.mjs";
import {isDocumentStyle} from "./invoice-styles.mjs";
import {logoData} from "./document-logo.mjs";
import {quoteLocked,assertQuoteConversion} from "./quote-lifecycle.mjs";
import {invoice,dueDate} from "./calculations.mjs";
const kinds=["estimate","quote","invoice"],prec={USD:2,EUR:2,GBP:2,CAD:2,AUD:2,JPY:0,KWD:3};
const fields={kind:12,currency:3,style:16,business:160,customer:160,number:64,issueDate:10,dueDate:10,discount:25,shipping:25,shippingRate:25,notes:5000};
const value=(v,max)=>{if(typeof v!=="string"||v.length>max)throw Error("Invalid document field");return v};
function id(v){if(typeof v!=="string"||!/^[a-zA-Z0-9_-]{1,100}$/.test(v))throw Error("Invalid document ID");return v}
function cleanDocument(input){
 if(!input||input.example||typeof input.inclusive!=="boolean"||!Array.isArray(input.lines)||!input.lines.length||input.lines.length>1000)throw Error("Invalid document or fictional example");
 const d=Object.fromEntries(Object.entries(fields).map(([k,max])=>[k,value(input[k],max)]));
 if(!kinds.includes(d.kind)||!Object.hasOwn(prec,d.currency)||!isDocumentStyle(d.kind,d.style))throw Error("Invalid document type, style or currency");
 dueDate({date:d.issueDate,net_days:0});dueDate({date:d.dueDate,net_days:0});if(d.dueDate<d.issueDate)throw Error("Due date precedes issue date");
 if(input.allocationMode!==undefined){if(input.allocationMode!=="stable-line-id-v1")throw Error("Unsupported allocation mode");d.allocationMode=input.allocationMode} d.inclusive=input.inclusive;d.example=false;d.lines=input.lines.map(l=>{
  const row={description:value(l?.description,500),quantity:value(l?.quantity,25),price:value(l?.price,25),taxRate:value(l?.taxRate,25)};
  if(d.allocationMode)row.id=id(l.id);
  if(l.lineDiscount!==undefined&&l.discountPercent!==undefined)throw Error("Choose one line discount type");
  if(l.lineDiscount!==undefined)row.lineDiscount=value(l.lineDiscount,25);
  if(l.discountPercent!==undefined)row.discountPercent=value(l.discountPercent,25);
  return row;
 });
 if(input.language!==undefined){if(!["en-US","es-US"].includes(input.language))throw Error("Invalid document language");d.language=input.language;}
 if(input.logo!==undefined){logoData(input.logo);d.logo=input.logo}
 Object.assign(d,cleanDetails(input));
 calculate(d);return d;
}
function calculate(d){return invoice({lines:d.lines,discount:d.discount,shipping:d.shipping,shipping_rate:d.shippingRate,inclusive:d.inclusive,dp:prec[d.currency]})}
function complete(d){if(!d.business.trim()||!d.customer.trim()||!d.number.trim()||d.lines.some(l=>!l.description.trim()))throw Error("Enter both parties, a document number and every line description.");return d}
const key=(root,kind)=>JSON.stringify([root,kind]);
const HISTORY_LIMIT=10,HISTORY_BYTES=512*1024;
const historySize=rows=>new TextEncoder().encode(JSON.stringify(rows)).byteLength;
function cleanHistory(record){
 if(record.history===undefined)return [];
 if(!Array.isArray(record.history)||record.history.length>HISTORY_LIMIT||historySize(record.history)>HISTORY_BYTES)throw Error("Invalid or excessive version history");
 let previous=-1;
 return record.history.map(v=>{
  if(!v||!Number.isSafeInteger(v.revision)||v.revision<=previous||v.revision>=record.revision)throw Error("Invalid historical revision");
  const document=cleanDocument(v.document);
  if(document.kind!==record.kind)throw Error("History document type differs");
  if(document.allocationMode!==record.document?.allocationMode)throw Error("History allocation mode differs from the current document. No saved data changed.");
  previous=v.revision;return {revision:v.revision,document};
 });
}
function archiveRevision(record){
 if(!Number.isSafeInteger(record.revision)||record.revision<0||record.revision>=Number.MAX_SAFE_INTEGER-1)throw Error("Document revision limit reached");
 const history=[...cleanHistory(record),{revision:record.revision,document:cleanDocument(record.document)}].slice(-HISTORY_LIMIT);
 while(historySize(history)>HISTORY_BYTES&&history.length)history.shift();
 return history;
}
function checkRevision(record,revision){
 if(!record||record.revision!==revision)throw Error("Document changed in another tab. Reopen it before saving.");
 if(record.status!=="draft"||quoteLocked(record))throw Error("Issued documents are read-only.");
}
function nextRevision(record,d){return {...record,revision:record.revision+1,document:d,history:archiveRevision(record)}}
function newDocument(input,newId){const d=cleanDocument(input);id(newId);return {id:newId,rootId:newId,kind:d.kind,workflowKey:key(newId,d.kind),sourceDocumentId:null,sourceRevision:null,status:"draft",revision:0,document:d,history:[]}}
function reviseDocument(record,revision,input){
 checkRevision(record,revision);const d=cleanDocument(input);
 if(d.kind!==record.kind)throw Error("Use conversion or a new document to change type.");
 if(d.allocationMode!==record.document.allocationMode)throw Error("Allocation mode cannot change after creation.");
 if(record.workOrderId||record.billing){const fixed=x=>{const {number,issueDate,dueDate,style,...rest}=x;return JSON.stringify(rest)};if(fixed(d)!==fixed(record.document))throw Error("Work-linked invoice scope and financial details are locked.")}
 if(JSON.stringify(d)===JSON.stringify(record.document))return record;
 return nextRevision(record,d);
}
function restoreDocumentRevision(record,revision,oldRevision){
 checkRevision(record,revision);
 if(record.workOrderId||record.billing)throw Error("Work-linked invoice history cannot be restored.");
 const old=cleanHistory(record).find(v=>v.revision===oldRevision);
 if(!old)throw Error("Historical version is no longer available.");
 return nextRevision(record,old.document);
}
function conversionTargets(kind){return kind==="estimate"?["quote","invoice"]:kind==="quote"?["invoice"]:[]}
function convertDocument(source,target,newId,date,review){if(!source||!conversionTargets(source.kind).includes(target))throw Error("Unsupported document conversion");assertQuoteConversion(source,date,review);if(source.workOrder)throw Error("Convert the completed work order instead.");const d=complete(cleanDocument(source.document));const next=newDocument({...d,kind:target,number:"",issueDate:date,dueDate:dueDate({date,net_days:30})},newId);return {...next,rootId:id(source.rootId),workflowKey:key(source.rootId,target),sourceDocumentId:id(source.id),sourceRevision:source.revision}}
function duplicateDocument(source,newId,date){const d=cleanDocument(source.document);return newDocument({...d,number:"",issueDate:date,dueDate:dueDate({date,net_days:30})},newId)}
// The current single-invoice workflow still needs the accepted quote ceiling at
// the final write boundary. Compare exact net line amounts and net shipping
// independently; tax is not part of the allocation allowance.
export function quoteBillingBasis(d){
 const totals=invoice({lines:d.lines,discount:d.discount,shipping:d.shipping,shipping_rate:d.shippingRate,inclusive:d.inclusive,dp:prec[d.currency],details:true});
 const minor=v=>BigInt(v.replace(".",""));
 const lineNet=totals.line_net.map((v,i)=>minor(v)-(d.inclusive?minor(totals.line_tax[i]):0n));
 const net=lineNet.reduce((sum,v)=>sum+v,0n);
 const lineTax=totals.line_tax.reduce((sum,v)=>sum+minor(v),0n);
 const shipping=minor(totals.shipping)-(d.inclusive?minor(totals.tax)-lineTax:0n);
 return {net,shipping,lineNet,tax:minor(totals.tax),total:minor(totals.total)};
}
function billingFormatter(currency){
 const dp=prec[currency],scale=10n**BigInt(dp);
 return n=>String(n/scale)+(dp?"."+String(n%scale).padStart(dp,"0"):"");
}

// The saved workflow has one invoice slot. Report its use without inferring
// permission to bill again from a difference, refund, credit or void.
export function quoteBillingOverview(source,records){
 if(source?.kind!=="quote"||source.quoteLifecycle?.state!=="accepted"||source.workOrder)return null;
 const candidates=records.filter(r=>r.kind==="invoice"&&(r.rootId===source.rootId||r.sourceDocumentId===source.id));
 if(candidates.length>1)throw Error("Multiple invoice links found. Review the saved records before billing.");
 const target=candidates[0],q=source.document,fmt=billingFormatter(q.currency),zero=fmt(0n);
 if(target&&(target.sourceDocumentId!==source.id||target.rootId!==source.rootId||
    !["issued","draft"].includes(target.status)||target.workOrderId||target.priorProgressId||
    !Number.isSafeInteger(target.sourceRevision)||target.sourceRevision<0||
    ![source.revision,source.quoteLifecycle.issuedRevision].includes(target.sourceRevision)))
  throw Error("An invoice exists in this workflow but its direct quote link cannot be verified.");
 if(target?.voidInfo)return {state:"void",id:target.id,number:target.document.number,currency:q.currency};
 const state=target?.status??"unused";
 const usage=item=>({
  name:item.name,quoted:item.quote,
  issued:state==="issued"?item.invoice:zero,reserved:state==="draft"?item.invoice:zero,
  remaining:item.direction==="Over"?zero:item.difference,
  excess:item.direction==="Over"?item.difference:zero
 });
 if(!target){
  const basis=quoteBillingBasis(q);
  const unused=(name,n)=>usage({name,quote:fmt(n),difference:fmt(n)});
  return {state,currency:q.currency,over:false,summary:[unused("Net charges",basis.net),unused("Net shipping",basis.shipping)],
   lines:q.allocationMode==="stable-line-id-v1"?q.lines.map((line,i)=>unused("Quote "+(i+1)+" · "+line.description,basis.lineNet[i])):[]};
 }
 const review=quoteComparison(target,source);
 if(!review)throw Error("The saved invoice could not be compared with this quote.");
 return {state,currency:q.currency,number:target.document.number,id:target.id,over:review.over,
  summary:review.summary.slice(0,2).map(usage),lines:review.lines.map(usage)};
}
// Read-only comparison of the saved pair. Unused amounts do not create a
// second reservation or grant permission to issue another linked invoice.
export function quoteComparison(record,source){
 if(record?.kind!=="invoice"||record.workOrderId||record.priorProgressId||
    source?.kind!=="quote"||source.quoteLifecycle?.state!=="accepted"||
    source.id!==record.sourceDocumentId||source.rootId!==record.rootId||
    !Number.isSafeInteger(record.sourceRevision)||source.revision<record.sourceRevision)return null;
 const q=source.document,d=record.document;
 if(q.currency!==d.currency||q.business.trim()!==d.business.trim()||q.customer.trim()!==d.customer.trim())
  throw Error("Check the business, customer and currency before comparing amounts.");
 const allowed=quoteBillingBasis(q),requested=quoteBillingBasis(d);
 const fmt=billingFormatter(q.currency);
 const pair=(name,a,b,limited=true)=>({
  name,quote:fmt(a),invoice:fmt(b),difference:fmt(a>b?a-b:b-a),
  direction:a===b?"Equal":a>b?"Lower":limited?"Over":"Higher"
 });
 const stable=q.allocationMode==="stable-line-id-v1";
 const lines=[];
 if(stable){
  if(d.allocationMode!==q.allocationMode)throw Error("The invoice is missing the original quote line IDs.");
  const indices=new Map(q.lines.map((line,i)=>[line.id,i]));
  for(const [i,line] of d.lines.entries()){
   const j=indices.get(line.id);
   if(j===undefined)throw Error("Invoice line "+(i+1)+" has no matching accepted quote line.");
   indices.delete(line.id);
   const original=q.lines[j].description;
   const name="Invoice "+(i+1)+" · Quote "+(j+1)+" · "+original+(line.description!==original?" → "+line.description:"");
   lines.push(pair(name,allowed.lineNet[j],requested.lineNet[i]));
  }
  for(const j of indices.values())lines.push(pair("Quote "+(j+1)+" · "+q.lines[j].description+" (omitted)",allowed.lineNet[j],0n));
 }
 const summary=[pair("Net charges",allowed.net,requested.net),pair("Net shipping",allowed.shipping,requested.shipping),
  pair("Tax",allowed.tax,requested.tax,false),pair("Total",allowed.total,requested.total,false)];
 return {number:q.number,currency:q.currency,stable,summary,lines,over:[...summary,...lines].some(row=>row.direction==="Over")};
}
function assertLinkedQuoteIssue(record,source){
 if(record.sourceDocumentId===null)return;
 if(!source||source.id!==record.sourceDocumentId||source.rootId!==record.rootId||source.revision<record.sourceRevision||!conversionTargets(source.kind).includes("invoice"))throw Error("Linked invoice source is missing or changed. Reopen the source document before issuing.");
 if(source.kind!=="quote"||!source.quoteLifecycle)return; // Existing estimate/draft-quote conversions are unchanged.
 if(source.quoteLifecycle.state!=="accepted")throw Error("The linked quote has not been accepted. Review the source before issuing.");
 // Work-linked invoices have their own locked scope and approved change order
 // validation; they may legitimately exceed the original quote.
 if(record.workOrderId){
  if(source.workOrder?.id!==record.workOrderId||source.workOrder?.invoiceId!==record.id||source.workOrder?.status!=="invoiced")throw Error("Linked work order does not match this invoice.");
  return;
 }
 const q=source.document,d=record.document;
 if(q.currency!==d.currency||q.business.trim()!==d.business.trim()||q.customer.trim()!==d.customer.trim())throw Error("Linked invoice must retain the accepted quote business, customer and currency.");
 const allowed=quoteBillingBasis(q),requested=quoteBillingBasis(d);
 if(requested.net>allowed.net||requested.shipping>allowed.shipping)throw Error("Linked invoice exceeds the accepted quote's net charges or shipping. Review the authorized amount before issuing.");
 // Stable rows give us explicit origin evidence. Never infer a row mapping from
 // descriptions or position on legacy quotes, and never use another row's unused
 // allowance to fund a changed line. Tax and shipping remain independent.
 if(q.allocationMode==="stable-line-id-v1"){
  if(d.allocationMode!==q.allocationMode)throw Error("Linked invoice must preserve the accepted quote's stable line IDs.");
  const origin=new Map(q.lines.map((line,i)=>[line.id,allowed.lineNet[i]]));
  for(let i=0;i<d.lines.length;i++){
   const line=d.lines[i];
   if(!origin.has(line.id))throw Error("Invoice line "+(i+1)+" has no matching accepted quote line. Remove the new line or review separately authorized charges.");
   if(requested.lineNet[i]>origin.get(line.id))throw Error("Invoice line "+(i+1)+" exceeds its accepted quote net amount. Reduce that line; unused amounts from other lines are not transferable.");
  }
 }
}
// Eligibility is deliberately narrow: a never-issued direct invoice draft,
 // no deposit, work order or progress chain. The store rechecks its graph and ledger.
function canDiscardLinkedInvoiceDraft(record){
 return !!(record?.kind==="invoice"&&record.status==="draft"&&record.sourceDocumentId&&record.rootId!==record.id&&!record.workOrderId&&!record.advancePayment&&!record.priorProgressId&&!record.trackerId&&!record.voidInfo);
}
function assertDiscardLinkedInvoiceDraft(record,documents,invoices){
 if(!canDiscardLinkedInvoiceDraft(record))throw Error("Issued, financial or work-linked documents cannot be deleted.");
 const source=documents.find(d=>d.id===record.sourceDocumentId);
 if(!source||source.rootId!==record.rootId||source.revision<record.sourceRevision||!conversionTargets(source.kind).includes("invoice")||source.workOrder)throw Error("Linked invoice source is missing or has a work order; the draft cannot be deleted.");
 if(documents.some(d=>d.sourceDocumentId===record.id||d.priorProgressId===record.id||d.workOrder?.invoiceId===record.id))throw Error("A dependent document exists; this draft cannot be deleted.");
 if(invoices.some(r=>r.sourceRoot===record.rootId||r.sourceDocumentId===record.id||r.events?.some(e=>e.advanceDocumentId===record.id)))throw Error("A related ledger record exists; this draft cannot be deleted.");
}
function prepareIssue(record,revision,input){
 if(!record||record.revision!==revision||record.status!=="draft"||record.kind!=="invoice")throw Error("Reopen the current invoice draft before issuing.");
 const d=complete(cleanDocument(input));if(JSON.stringify(d)!==JSON.stringify(record.document))throw Error("Save changes to the invoice in the document library before issuing.");
 return {...d,total:calculate(d).total,confirmed:true,sourceDocumentId:record.id,sourceRoot:record.rootId};
}
export {cleanDocument,calculate,newDocument,reviseDocument,convertDocument,duplicateDocument,conversionTargets,assertLinkedQuoteIssue,canDiscardLinkedInvoiceDraft,assertDiscardLinkedInvoiceDraft,prepareIssue,restoreDocumentRevision,archiveRevision,cleanHistory,HISTORY_LIMIT,HISTORY_BYTES};

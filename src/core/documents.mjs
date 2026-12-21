import {amount,format} from "./ledger.mjs";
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
 d.inclusive=input.inclusive;d.example=false;d.lines=input.lines.map(l=>{
  const row={description:value(l?.description,500),quantity:value(l?.quantity,25),price:value(l?.price,25),taxRate:value(l?.taxRate,25)};
  if(l.lineDiscount!==undefined&&l.discountPercent!==undefined)throw Error("Choose one line discount type");
  if(l.lineDiscount!==undefined)row.lineDiscount=value(l.lineDiscount,25);
  if(l.discountPercent!==undefined)row.discountPercent=value(l.discountPercent,25);
  return row;
 });
 if(input.logo!==undefined){logoData(input.logo);d.logo=input.logo}
 Object.assign(d,cleanDetails(input));
 if(input.language!==undefined){if(!["en-US","es-US"].includes(input.language))throw Error("Invalid document language");d.language=input.language;}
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
 if(record.quoteParts||record.workOrderId){const fixed=x=>{const {number,issueDate,dueDate,style,...rest}=x;return JSON.stringify(rest)};if(fixed(d)!==fixed(record.document))throw Error("Linked invoice scope and financial details are locked.")}
 if(JSON.stringify(d)===JSON.stringify(record.document))return record;
 return nextRevision(record,d);
}
function restoreDocumentRevision(record,revision,oldRevision){
 checkRevision(record,revision);
 if(record.quoteParts||record.workOrderId)throw Error("Linked invoice history cannot be restored.");
 const old=cleanHistory(record).find(v=>v.revision===oldRevision);
 if(!old)throw Error("Historical version is no longer available.");
 return nextRevision(record,old.document);
}
function conversionTargets(kind){return kind==="estimate"?["quote","invoice"]:kind==="quote"?["invoice"]:[]}
function convertDocument(source,target,newId,date,review){if(!source||!conversionTargets(source.kind).includes(target))throw Error("Unsupported document conversion");assertQuoteConversion(source,date,review);if(source.workOrder)throw Error("Convert the completed work order instead.");const d=complete(cleanDocument(source.document));const next=newDocument({...d,kind:target,number:"",issueDate:date,dueDate:dueDate({date,net_days:30})},newId);return {...next,rootId:id(source.rootId),workflowKey:key(source.rootId,target),sourceDocumentId:id(source.id),sourceRevision:source.revision}}
function duplicateDocument(source,newId,date){const d=cleanDocument(source.document);return newDocument({...d,number:"",issueDate:date,dueDate:dueDate({date,net_days:30})},newId)}
function prepareIssue(record,revision,input){
 if(!record||record.revision!==revision||record.status!=="draft"||record.kind!=="invoice")throw Error("Reopen the current invoice draft before issuing.");
 const d=complete(cleanDocument(input));if(JSON.stringify(d)!==JSON.stringify(record.document))throw Error("Save changes to the invoice in the document library before issuing.");
 return {...d,total:calculate(d).total,confirmed:true,sourceDocumentId:record.id,sourceRoot:record.rootId};
}
export {cleanDocument,calculate,newDocument,reviseDocument,convertDocument,duplicateDocument,conversionTargets,prepareIssue,restoreDocumentRevision,archiveRevision,cleanHistory,HISTORY_LIMIT,HISTORY_BYTES};

// Each invoice is its own workflow. The immutable parts point to the accepted
// source revision and line, including a separate shipping row when applicable.
export function quoteBudget(records){
 const budgets=new Map(),blocked=new Set(records.filter(r=>r.kind==="invoice"&&r.sourceDocumentId).map(r=>r.rootId));
 for(const r of records){
  if(r.kind!=="quote"||r.quoteLifecycle?.state!=="accepted"||r.industryInput||r.workOrder||blocked.has(r.rootId))continue;
  if(r.rootId!==r.id&&!records.some(e=>e.id===r.rootId&&e.id===r.sourceDocumentId&&e.kind==="estimate"&&!e.industryInput&&e.revision>=r.sourceRevision))continue;
  const d=r.document,dp=prec[d.currency];
  const t=invoice({lines:d.lines,discount:d.discount,shipping:d.shipping,shipping_rate:d.shippingRate,inclusive:d.inclusive,dp,details:true});
  const rows=d.lines.map((l,i)=>({name:l.description,net:t.line_net[i],rate:l.taxRate,originalTax:t.line_tax[i]}));
  rows.push({name:"Shipping",net:t.shipping,rate:d.shippingRate,originalTax:invoice({lines:[],shipping:t.shipping,shipping_rate:d.shippingRate,inclusive:d.inclusive,dp}).tax});
  budgets.set(r.id,{source:r,dp,rows:rows.map(l=>({...l,issued:0n,reserved:0n,canceled:0n,billedTax:0n,left:amount(l.net,dp)}))});
 }
 for(const record of records)if(record.quoteParts){
  const plan=buildParts(budgets,record.quoteParts,record.voidInfo?"void":record.status);
  const d=record.document;
  if(record.kind!=="invoice"||record.rootId!==record.id||record.industryInput||d.inclusive!==plan.base.inclusive||Number(d.shipping)||Number(d.discount)||
   d.business!==plan.base.business||d.customer!==plan.base.customer||d.currency!==plan.base.currency||d.language!==plan.base.language||
   JSON.stringify(cleanDetails(d))!==JSON.stringify(cleanDetails(plan.base))||
   JSON.stringify(d.lines)!==JSON.stringify(plan.lines))throw Error("Invoice differs from its reserved quote lines.");
 }
 const cancellationIds=new Set();
 for(const r of records)if(r.quoteCancellations!==undefined){
  if(!budgets.has(r.id)||!Array.isArray(r.quoteCancellations)||!r.quoteCancellations.length||r.quoteCancellations.length>1000)
   throw Error("Invalid canceled quote amounts.");
  for(const cancellation of r.quoteCancellations){
   id(cancellation.id);
   const key=r.id+"/"+cancellation.id;
   if(cancellationIds.has(key))throw Error("Duplicate quote cancellation.");
   cancellationIds.add(key);
   dueDate({date:cancellation.date,net_days:0});
   if(cancellation.date<r.quoteLifecycle.events.at(-1).date||!cancellation.reason?.trim()||cancellation.reason.length>500||
      !Array.isArray(cancellation.parts)||cancellation.parts.some(part=>part.sourceId!==r.id))
    throw Error("Invalid quote cancellation evidence.");
   buildParts(budgets,cancellation.parts,"canceled");
  }
 }
 return budgets;
}
function buildParts(budgets,parts,status){
 if(!Array.isArray(parts)||!parts.length||parts.length>1000)throw Error("Select at least one quote amount.");
 let base;
 const used=new Set(),lines=[];
 for(const part of parts){
  const b=budgets.get(part.sourceId),row=b?.rows[part.line];
  if(!b||!row||!Number.isInteger(part.line)||part.revision!==b.source.revision)throw Error("Quote unavailable or changed. Reopen the saved quote.");
  const d=b.source.document;
  base??=d;
  if(d.business!==base.business||d.customer!==base.customer||d.currency!==base.currency||d.language!==base.language||d.inclusive!==base.inclusive||
     JSON.stringify(cleanDetails(d))!==JSON.stringify(cleanDetails(base)))throw Error("Choose quotes for the same business, customer, currency, tax mode and billing details.");
  const key=part.sourceId+"/"+part.line;
  if(used.has(key))throw Error("Duplicate quote line.");used.add(key);
  const n=amount(part.value,b.dp);
  if(!n||n>amount(row.net,b.dp)||status!=="void"&&n>row.left)throw Error("Requested amount exceeds the available quote line. Refresh and retry.");
  if(status!=="void"){row.left-=n;row[status==="issued"?"issued":status==="canceled"?"canceled":"reserved"]+=n}
  const label=d.number+" · "+(part.line+1)+" · "+row.name;
  if(label.length>500)throw Error("The quote number and line description exceed 500 characters together.");
  const line={description:label,quantity:"1",price:format(n,b.dp),taxRate:row.rate};
  lines.push(line);
  if(status==="issued"||status==="draft"){
   const tax=invoice({lines:[line],inclusive:d.inclusive,dp:b.dp}).tax;
   row.billedTax+=amount(tax,b.dp);
  }
 }
 return {base,lines};
}
export function reserveQuoteParts(records,parts,operationId,day,reviews){
 parts=parts.map(({sourceId,revision,line,value})=>({sourceId,revision,line,value}));
 const old=records.find(r=>r.id===operationId);
 if(old){
  if(old.quoteParts&&JSON.stringify(old.quoteParts)===JSON.stringify(parts))return old;
  throw Error("This operation ID is already in use.");
 }
 const budgets=quoteBudget(records);
 const {base,lines}=buildParts(budgets,parts,"draft");
 if(reviews)for(const sourceId of new Set(parts.map(p=>p.sourceId)))assertQuoteConversion(budgets.get(sourceId).source,day,reviews.get(sourceId));
 const draft=newDocument({...base,style:"classic",kind:"invoice",number:"",notes:"",issueDate:day,dueDate:dueDate({date:day,net_days:30}),lines,shipping:"0",shippingRate:"0",discount:"0"},operationId);
 return {...draft,quoteParts:parts};
}


export function cancelQuoteAmounts(records,parts,operationId,day,reason){
 id(operationId);dueDate({date:day,net_days:0});
 if(typeof reason!=="string"||!reason.trim()||reason.length>500)throw Error("Record why these unbilled amounts are canceled.");
 reason=reason.trim();
 parts=parts.map(({sourceId,revision,line,value})=>({sourceId,revision,line,value}));
 const prior=records.filter(r=>r.quoteCancellations?.some(c=>c.id===operationId));
 if(prior.length){
  const saved=prior.flatMap(r=>r.quoteCancellations.filter(c=>c.id===operationId));
  const sorted=x=>JSON.stringify([...x].sort((a,b)=>a.sourceId.localeCompare(b.sourceId)||a.line-b.line));
  if(saved.every(c=>c.date===day&&c.reason===reason)&&sorted(saved.flatMap(c=>c.parts))===sorted(parts))return prior;
  throw Error("Cancellation operation ID already used.");
 }
 const budgets=quoteBudget(records);
 buildParts(budgets,parts,"canceled");
 const updates=[...new Set(parts.map(p=>p.sourceId))].map(sourceId=>{
  const source=budgets.get(sourceId).source;
  return {...source,quoteCancellations:[...(source.quoteCancellations||[]),{id:operationId,date:day,reason,parts:parts.filter(p=>p.sourceId===sourceId)}]};
 });
 quoteBudget(records.map(r=>updates.find(u=>u.id===r.id)||r));
 return updates;
}

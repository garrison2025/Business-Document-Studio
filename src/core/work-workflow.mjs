import {detailRows} from "./document-details.mjs";
import {cleanDocument,calculate,newDocument} from "./documents.mjs";
import {dueDate} from "./calculations.mjs";
import {canonicalIndustry,industryTargets,newIndustry,fixedIndustryWorkInput} from "./industry-workflow.mjs";
import {industryRoutes,profiles} from "./industry-config.mjs";
const id=v=>{if(typeof v!=="string"||!/^[A-Za-z0-9_-]{1,100}$/.test(v))throw Error("Invalid work identity");return v};
const text=(v,n)=>{if(typeof v!=="string"||!v.trim()||v.length>n)throw Error("Complete required work details");return v.trim()};
const date=v=>dueDate({date:v,net_days:0});
const event=(v,min,asOf)=>{const when=date(v.date);if(when<min||when>asOf)throw Error("Invalid work confirmation date");return {date:when,by:text(v.by,160),reference:text(v.reference,500)}};
const industryInvoiceTarget=q=>industryTargets(q?.industryInput?.path).find(r=>r.kind==="invoice");
function sourceOK(q){
 if(q?.kind!=="quote"||q.quoteLifecycle?.state!=="accepted"||q.status!=="draft")throw Error("An accepted quote is required.");
 if(q.industryInput&&(q.industryInput.mode!=="items"||!industryInvoiceTarget(q)))throw Error("An industry quote with a matching itemized invoice is required.");
}
function industryWorkInput(q,w){
 const d=q.industryInput;
 return {...d,path:industryInvoiceTarget(q).path,number:"",lines:[...d.lines,...w.changes.map(({line,category})=>({...line,category,source:"manual"}))]};
}
function workProjection(q,w){
 if(q.industryInput)return canonicalIndustry(industryWorkInput(q,w)).projection;
 const d=q.document,lines=[...d.lines,...w.changes.map(c=>c.line)];
 if(lines.length>1000)throw Error("Work order exceeds 1000 billing lines.");
 const notes=[d.notes,"Work order: "+w.number,...w.changes.map(c=>"Approved change: "+c.number)].filter(Boolean).join("\n");
 return cleanDocument({...d,kind:"invoice",number:"",notes,lines});
}
function validateWorkOrder(q,raw,asOf){
 sourceOK(q);if(!raw||!["open","completed","invoiced"].includes(raw.status)||!Array.isArray(raw.changes)||raw.changes.length>100||raw.sourceQuoteId!==q.id||raw.sourceRevision!==q.revision)throw Error("Invalid work order source or status");
 const w={id:id(raw.id),sourceQuoteId:q.id,sourceRevision:q.revision,number:text(raw.number,64),scope:text(raw.scope,2000),assignee:text(raw.assignee,160),started:event(raw.started,q.quoteLifecycle.events.at(-1).date,asOf),changes:[],status:raw.status,revision:raw.revision};
 if(w.id===q.id)throw Error("Work order ID must differ from quote");
 const ids=new Set([w.id,q.id]),numbers=new Set();let previous=w.started.date;
 for(const c of raw.changes){
  const cid=id(c.id),number=text(c.number,64),key=number.normalize("NFKC").toLowerCase();
  if(ids.has(cid)||numbers.has(key))throw Error("Change order identity already exists");
  ids.add(cid);numbers.add(key);
  const approval=event(c.approval,previous,asOf),l=c.line;
  if(!l||typeof l.quantity!=="string"||!/[1-9]/.test(l.quantity)||typeof l.price!=="string"||!/[1-9]/.test(l.price))throw Error("Additional change requires positive quantity and price");
  const description=text(l.description,500);
  const line=cleanDocument({...q.document,lines:[{description,quantity:l.quantity,price:l.price,taxRate:l.taxRate}],discount:"0",shipping:"0",shippingRate:"0"}).lines[0];
  let category;
  if(q.industryInput){
   const source=industryRoutes.find(r=>r.path===q.industryInput.path);
   category=c.category;
   if(!profiles[source.industry].charges.some(([code])=>code===category))throw Error("Choose a charge category for this industry.");
   if(c.currency!==undefined&&c.currency!==q.document.currency)throw Error("Use the quote currency for approved work changes.");
   if(Number(calculate({...q.document,lines:[line],discount:"0",shipping:"0",shippingRate:"0"}).subtotal)<=0)throw Error("The approved charge must be positive in the quote currency.");
  }
  w.changes.push({id:cid,number,scope:text(c.scope,2000),approval,line,...(category?{category}:{})});previous=approval.date;
 }
 if(w.status!=="open")w.completed=event(raw.completed,previous,asOf);
 else if(raw.completed!==undefined||raw.invoiceId!==undefined)throw Error("Open work cannot contain completion or invoice");
 if(w.status==="invoiced"){w.invoiceId=id(raw.invoiceId);if(ids.has(w.invoiceId))throw Error("Invalid work invoice ID");w.invoicedDate=date(raw.invoicedDate);if(w.invoicedDate<w.completed.date||w.invoicedDate>asOf)throw Error("Invalid work conversion date")}
 else if(raw.invoiceId!==undefined||raw.invoicedDate!==undefined)throw Error("Unexpected work invoice reference");
 if(w.revision!==w.changes.length+(w.status==="open"?0:w.status==="completed"?1:2))throw Error("Invalid work revision");
 workProjection(q,w);return w;
}
function startWorkOrder(q,input,newId,asOf){
 sourceOK(q);if(q.workOrder)throw Error("Work order already exists");
 return validateWorkOrder(q,{id:newId,sourceQuoteId:q.id,sourceRevision:q.revision,number:input.number,scope:input.scope,assignee:input.assignee,started:input.confirmation,changes:[],status:"open",revision:0},asOf);
}
function updateWork(q,expected,action,input,newId,asOf){
 const w=validateWorkOrder(q,q.workOrder,asOf);
 if(w.revision!==expected)throw Error("Work order changed in another tab. Reopen the quote.");
 if(w.status!=="open")throw Error("Completed work is read-only.");
 const n=action==="change"?{...w,revision:w.revision+1,changes:[...w.changes,{id:newId,number:input.number,scope:input.scope,approval:input.confirmation,line:input.line,...(q.industryInput?{category:input.category,currency:input.currency}:{})}]}:action==="complete"?{...w,revision:w.revision+1,status:"completed",completed:input.confirmation}:null;
 if(!n)throw Error("Invalid work operation");return validateWorkOrder(q,n,asOf);
}
function convertWork(q,expected,newId,asOf){
 const w=validateWorkOrder(q,q.workOrder,asOf);
 if(w.revision!==expected||w.status!=="completed")throw Error("Reopen completed work before converting.");
 const target=dueDate({date:asOf,net_days:30});
 const invoice=q.industryInput?newIndustry({...industryWorkInput(q,w),date:asOf,target},newId):newDocument({...workProjection(q,w),issueDate:asOf,dueDate:target},newId);
 const linked={...invoice,rootId:q.rootId,workflowKey:JSON.stringify([q.rootId,"invoice"]),sourceDocumentId:q.id,sourceRevision:q.revision,workOrderId:w.id,workRevision:w.revision};
 const next=validateWorkOrder(q,{...w,status:"invoiced",revision:w.revision+1,invoiceId:linked.id,invoicedDate:asOf},asOf);
 return {workOrder:next,invoice:linked};
}
function workMoney(d){const {number,issueDate,dueDate,style,...rest}=d;return JSON.stringify(rest)}
function checkWorkInvoice(q,invoice){
 const w=q.workOrder;if(!w||w.status!=="invoiced"||invoice.id!==w.invoiceId||invoice.workOrderId!==w.id||invoice.workRevision!==w.revision-1||invoice.sourceDocumentId!==q.id||invoice.sourceRevision!==q.revision||invoice.rootId!==q.rootId||invoice.kind!=="invoice"||!!invoice.industryInput!==!!q.industryInput||workMoney(invoice.document)!==workMoney(workProjection(q,w)))throw Error("Work order and linked invoice do not match");
 if(q.industryInput){
  if(invoice.industryInput.date<w.completed.date)throw Error("The invoice date cannot precede work completion.");
  if(fixedIndustryWorkInput(invoice.industryInput)!==fixedIndustryWorkInput(canonicalIndustry(industryWorkInput(q,w)).input))throw Error("The industry work invoice differs from the accepted scope or charges.");
 }
}
function workRows(q,changeId=null){
 const w=q.workOrder,d=q.document,c=changeId?w.changes.find(x=>x.id===changeId):null;if(changeId&&!c)throw Error("Choose an approved change");
 const base=calculate(d),total=calculate(workProjection(q,w));
 const rows=[["Document",c?"Approved change order":"Work order"],["Number",c?c.number:w.number],["Source quote",d.number],["From",d.business],["To",d.customer],...detailRows(d),...(q.industryInput?[["Currency",d.currency],...profiles[industryInvoiceTarget(q).industry].fields.filter(([key])=>q.industryInput.fields[key]).map(([key,label])=>[label,q.industryInput.fields[key]])]:[]),["Assignee",w.assignee],["Status",c?"Approved":w.status],["Scope",c?c.scope:w.scope],["Confirmation date",c?c.approval.date:w.started.date],["Confirmed by",c?c.approval.by:w.started.by],["Reference",c?c.approval.reference:w.started.reference]];
 if(!c){for(const x of w.changes)rows.push(["Approved change "+x.number,x.scope]);if(w.completed)rows.push(["Completed",w.completed.date+" · "+w.completed.by+" · "+w.completed.reference]);}
 const lines=c?[c.line]:workProjection(q,w).lines;
 return {rows,items:[["Description","Qty","Unit price","Tax %"],...lines.map(l=>[l.description+(l.discountPercent!==undefined?" [Discount "+l.discountPercent+"%]":l.lineDiscount!==undefined?" [Discount "+d.currency+" "+l.lineDiscount+"]":""),l.quantity,l.price,l.taxRate])],totals:c?[]:[["Original quote",d.currency+" "+base.total],["Revised contract total",d.currency+" "+total.total]],notes:q.industryInput?"Additional charges are recalculated with the original quote discount and tax method.":"Additional charges are recalculated with the original quote discount, shipping and tax method.",notice:"Local work confirmation; not a tax invoice, payment receipt or electronic signature."};
}
export {startWorkOrder,validateWorkOrder,updateWork,convertWork,checkWorkInvoice,workProjection,workRows,industryInvoiceTarget};

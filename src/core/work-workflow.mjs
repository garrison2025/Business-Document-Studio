import {cleanDocument,calculate,newDocument} from "./documents.mjs";
import {dueDate} from "./calculations.mjs";
const id=v=>{if(typeof v!=="string"||!/^[A-Za-z0-9_-]{1,100}$/.test(v))throw Error("Invalid work identity");return v};
const text=(v,n)=>{if(typeof v!=="string"||!v.trim()||v.length>n)throw Error("Complete required work details");return v.trim()};
const date=v=>dueDate({date:v,net_days:0});
const event=(v,min,asOf)=>{const when=date(v.date);if(when<min||when>asOf)throw Error("Invalid work confirmation date");return {date:when,by:text(v.by,160),reference:text(v.reference,500)}};
function sourceOK(q){if(q?.kind!=="quote"||q.industryInput||q.quoteLifecycle?.state!=="accepted"||q.status!=="draft")throw Error("An accepted Quick Create quote is required.")}
// Exact comparison at the same six-decimal input precision as calculations.mjs.
function decimal(v){if(typeof v!=="string"||v.length>25||!/^(?:\d+\.?\d{0,6}|\.\d{1,6})$/.test(v))throw Error("Enter a valid nonnegative quantity or rate.");const [a,b=""]=v.split(".");return BigInt(a||"0")*1000000n+BigInt(b.padEnd(6,"0"))}
function applyChange(q,lines,c){
 if(c.reduction){
  const {target,quantity,price}=c.reduction;
  if(!Number.isSafeInteger(target)||target<0||target>=q.document.lines.length)throw Error("Choose an original quote item to reduce.");
  const old=lines[target],oq=decimal(old.quantity),op=decimal(old.price),nq=decimal(quantity),np=decimal(price);
  if(nq>oq||np>op||(nq===oq&&np===op))throw Error("A reduction must lower quantity or unit price without increasing either.");
  const next={...old,quantity,price};
  // A fully cancelled charge has no remaining line discount; preserve all other
  // discount/tax terms. Partial reductions that invalidate a fixed discount fail safely.
  if(nq===0n||np===0n){delete next.lineDiscount;delete next.discountPercent;}
  lines[target]=next;
 }else{if(!c.line)throw Error("Invalid approved change.");lines.push({...c.line});}
 if(lines.length>1000)throw Error("Work order exceeds 1000 billing lines.");
}
function workProjection(q,w){
 const d=q.document,lines=d.lines.map(l=>({...l}));
 for(const c of w.changes)applyChange(q,lines,c);
 const notes=[d.notes,"Work order: "+w.number,...w.changes.map(c=>"Approved change: "+c.number)].filter(Boolean).join("\n");
 return cleanDocument({...d,kind:"invoice",number:"",notes,lines});
}
function validateWorkOrder(q,raw,asOf){
 sourceOK(q);if(!raw||!["open","completed","invoiced"].includes(raw.status)||!Array.isArray(raw.changes)||raw.changes.length>100||raw.sourceQuoteId!==q.id||raw.sourceRevision!==q.revision)throw Error("Invalid work order source or status");
 const w={id:id(raw.id),sourceQuoteId:q.id,sourceRevision:q.revision,number:text(raw.number,64),scope:text(raw.scope,2000),assignee:text(raw.assignee,160),started:event(raw.started,q.quoteLifecycle.events.at(-1).date,asOf),changes:[],status:raw.status,revision:raw.revision};
 if(w.id===q.id)throw Error("Work order ID must differ from quote");
 const ids=new Set([w.id,q.id]),numbers=new Set(),lines=q.document.lines.map(l=>({...l}));let previous=w.started.date,previousTotal=calculate(q.document).total;
 for(const c of raw.changes){
  const cid=id(c.id),number=text(c.number,64),key=number.normalize("NFKC").toLowerCase();
  if(ids.has(cid)||numbers.has(key))throw Error("Change order identity already exists");
  ids.add(cid);numbers.add(key);
  const approval=event(c.approval,previous,asOf),l=c.line;
  const common={id:cid,number,scope:text(c.scope,2000),approval};
  if(Object.hasOwn(c,"reduction")){
   const r=c.reduction;
   if(l!==undefined||!r||typeof r!=="object"||Object.keys(r).sort().join(",")!=="price,quantity,target")throw Error("Invalid reduction record.");
   const reduction={target:r.target,quantity:r.quantity,price:r.price};
   // Sequential validation prevents a later change from hiding an invalid intermediate state.
   w.changes.push({...common,reduction});
  }else{
   if(!l||typeof l.quantity!=="string"||!/[1-9]/.test(l.quantity)||typeof l.price!=="string"||!/[1-9]/.test(l.price))throw Error("Additional change requires positive quantity and price");
   const description=text(l.description,500);
   const line=cleanDocument({...q.document,lines:[{description,quantity:l.quantity,price:l.price,taxRate:l.taxRate}],discount:"0",shipping:"0",shippingRate:"0"}).lines[0];
   w.changes.push({...common,line});
  }
  const approved=w.changes.at(-1);applyChange(q,lines,approved);
  const total=calculate({...q.document,lines}).total;
  if(approved.reduction&&decimal(total)>decimal(previousTotal))throw Error("This reduction increases the payable total after discount and tax allocation. Use a different approved adjustment.");
  previousTotal=total;previous=approval.date;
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
 if(action==="change"&&input.reduction!==undefined&&input.line!==undefined)throw Error("Choose either an addition or a reduction.");
 const n=action==="change"?{...w,revision:w.revision+1,changes:[...w.changes,{id:newId,number:input.number,scope:input.scope,approval:input.confirmation,...(input.reduction!==undefined?{reduction:input.reduction}:{line:input.line})}]}:action==="complete"?{...w,revision:w.revision+1,status:"completed",completed:input.confirmation}:null;
 if(!n)throw Error("Invalid work operation");return validateWorkOrder(q,n,asOf);
}
function convertWork(q,expected,newId,asOf){
 const w=validateWorkOrder(q,q.workOrder,asOf);
 if(w.revision!==expected||w.status!=="completed")throw Error("Reopen completed work before converting.");
 const invoice=newDocument({...workProjection(q,w),issueDate:asOf,dueDate:dueDate({date:asOf,net_days:30})},newId);
 const linked={...invoice,rootId:q.rootId,workflowKey:JSON.stringify([q.rootId,"invoice"]),sourceDocumentId:q.id,sourceRevision:q.revision,workOrderId:w.id,workRevision:w.revision};
 const next=validateWorkOrder(q,{...w,status:"invoiced",revision:w.revision+1,invoiceId:linked.id,invoicedDate:asOf},asOf);
 return {workOrder:next,invoice:linked};
}
function workMoney(d){const {number,issueDate,dueDate,style,...rest}=d;return JSON.stringify(rest)}
function checkWorkInvoice(q,invoice){
 const w=q.workOrder;if(!w||w.status!=="invoiced"||invoice.id!==w.invoiceId||invoice.workOrderId!==w.id||invoice.workRevision!==w.revision-1||invoice.sourceDocumentId!==q.id||invoice.sourceRevision!==q.revision||invoice.rootId!==q.rootId||invoice.kind!=="invoice"||invoice.industryInput||workMoney(invoice.document)!==workMoney(workProjection(q,w)))throw Error("Work order and linked invoice do not match");
}
function workRows(q,changeId=null){
 const w=q.workOrder,d=q.document,c=changeId?w.changes.find(x=>x.id===changeId):null;if(changeId&&!c)throw Error("Choose an approved change");
 const base=calculate(d),total=calculate(workProjection(q,w));
 const rows=[["Document",c?"Approved change order":"Work order"],["Number",c?c.number:w.number],["Source quote",d.number],["From",d.business],["To",d.customer],["Assignee",w.assignee],["Status",c?"Approved":w.status],["Scope",c?c.scope:w.scope],["Confirmation date",c?c.approval.date:w.started.date],["Confirmed by",c?c.approval.by:w.started.by],["Reference",c?c.approval.reference:w.started.reference]];
 if(!c){for(const x of w.changes)rows.push(["Approved change "+x.number,x.scope]);if(w.completed)rows.push(["Completed",w.completed.date+" · "+w.completed.by+" · "+w.completed.reference]);}
 let lines,changeTotals=[];
 if(c){
  const index=w.changes.indexOf(c),before=workProjection(q,{...w,changes:w.changes.slice(0,index)}),after=workProjection(q,{...w,changes:w.changes.slice(0,index+1)});
  changeTotals=[["Before change",d.currency+" "+calculate(before).total],["After change",d.currency+" "+calculate(after).total]];
  if(c.reduction){const old=before.lines[c.reduction.target],next=after.lines[c.reduction.target];rows.push(["Change type","Reduction of original quote item "+(c.reduction.target+1)],["Previous quantity / rate",old.quantity+" / "+old.price],["Revised quantity / rate",next.quantity+" / "+next.price]);lines=[next];}
  else lines=[c.line];
 }else lines=workProjection(q,w).lines;
 return {rows,items:[["Description","Qty","Unit price","Tax %"],...lines.map(l=>[l.description+(l.discountPercent!==undefined?" [Discount "+l.discountPercent+"%]":l.lineDiscount!==undefined?" [Discount "+d.currency+" "+l.lineDiscount+"]":""),l.quantity,l.price,l.taxRate])],totals:c?changeTotals:[["Original quote",d.currency+" "+base.total],["Revised contract total",d.currency+" "+total.total]],notes:"Approved additions and reductions are recalculated with the original quote discount, shipping and tax method.",notice:"Local work confirmation; not a tax invoice, payment receipt or electronic signature."};
}
export {startWorkOrder,validateWorkOrder,updateWork,convertWork,checkWorkInvoice,workProjection,workRows};

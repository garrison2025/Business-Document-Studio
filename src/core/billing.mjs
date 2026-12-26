import {amount,format,precision,projectLedger} from "./ledger.mjs";
import {newDocument,calculate,quoteBillingBasis} from "./documents.mjs";
import {workProjection} from "./work-workflow.mjs";
import {depositKey} from "./advance-payment.mjs";
import {dueDate,progress} from "./calculations.mjs";

const check=(ok,message)=>{if(!ok)throw Error(message)};
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const identity=s=>s.trim().normalize("NFKC").toLowerCase();
const validId=s=>typeof s==="string"&&/^[a-zA-Z0-9_-]{1,100}$/.test(s);
const validText=(s,n)=>typeof s==="string"&&s.trim()&&s.length<=n;
// Quote quantities carry up to six decimals. The final share takes the
// outstanding minor units, so three equal parts of 10.00 can total 10.00.
const units=s=>{
  check(typeof s==="string"&&s.length<=25&&/^(?:[0-9]+\.?[0-9]{0,6}|\.[0-9]{1,6})$/.test(s),"Enter a valid quantity.");
  const [a,b=""]=s.split(".");
  return BigInt(a||"0")*1000000n+BigInt(b.padEnd(6,"0"));
 };
export function quantityShare(row,quantity,dp){
 const total=units(row.quantity),n=units(quantity);
 check(total>0n&&n>0n&&n<=total,"Quantity exceeds the source line.");
 const value=(row.limit*n+total/2n)/total;
 const remaining=row.quantityLeft??(row.left*total+row.limit/2n)/row.limit;
 check(n<=remaining,"Quantity exceeds the remaining units.");
 const share=n===remaining||value===row.left+1n&&n<=remaining?row.left:value;
 check(share>0n&&share<=row.left,"Quantity exceeds the remaining amount. Use the remaining balance for the final share.");
 return format(share,dp);
}
export const accepted=q=>q.kind==="quote"&&q.quoteLifecycle?.state==="accepted";
export const hasBilling=r=>["billing","fund","cancellations"].some(k=>r[k]!==undefined);
export const usesQuote=(r,id)=>r.billing?.some(b=>b.source===id);
export const sameAccount=(a,b)=>["business","customer"].every(k=>identity(a[k])===identity(b[k]))&&a.currency===b.currency;
export function pricing(q){
 check(accepted(q),"Select an accepted quote.");
 const d=q.workOrder?workProjection(q,q.workOrder):q.document;
 const dp=precision(d.currency),basis=quoteBillingBasis(d);
 const rows=d.lines.map((l,i)=>({key:l.id||String(i),description:l.description,rate:l.taxRate,quantity:l.quantity,limit:basis.lineNet[i]}));
 if(basis.shipping)rows.push({key:"@shipping",description:"Shipping",rate:d.shippingRate,quantity:"1",limit:basis.shipping});
 return {rows,dp,d};
}
// All values are stored as decimal strings. Only count active drafts and non-void issues.
export function available(q,docs){
 const {rows,dp,d}=pricing(q);
 for(const row of rows)Object.assign(row,{draft:0n,issued:0n,cancelled:0n,quantityLeft:units(row.quantity)});
 const byKey=new Map(rows.map(r=>[r.key,r]));
 let funds=q.fund?amount(q.fund.amount,dp):0n;
 for(const refund of q.fund?.refunds||[])funds-=amount(refund.value,dp);
 const consume=(entry,state)=>{
  const row=byKey.get(entry.key);
  check(row,"Unknown quote line.");
  const n=amount(entry.value,dp);
  check(n>0n,"Enter a positive amount.");
  if(entry.quantity!==undefined){
   const used=units(entry.quantity);
   check(used>0n&&used<=units(row.quantity),"Invalid allocation quantity.");
   if(row.quantityLeft!==null){
    row.quantityLeft-=used;
    check(row.quantityLeft>=0n,"Allocated quantity exceeds the source.");
   }
  }else row.quantityLeft=null;
  row[state]+=n;
 };
 for(const entry of q.cancellations||[])consume(entry,"cancelled");
 for(const r of docs)if(!r.voidInfo)for(const b of r.billing||[])if(b.source===q.id){
  for(const entry of b.entries)consume(entry,r.status);
  funds-=amount(b.deposit,dp);
 }
 check(funds>=0n,"Deposit allocation exceeds the available payment.");
 for(const row of rows){
  row.left=row.limit-row.issued-row.draft-row.cancelled;
  check(row.left>=0n,"Amount exceeds the remaining quote balance. Refresh and review other drafts.");
 }
 return {rows,dp,d,funds};
}
export function buildInvoice(docs,links,id,date){
 check(Array.isArray(links)&&links.length>0&&links.length<=100,"Select 1–100 quotes.");
 const lines=[],notes=[],seen=new Set();
 let first,paid=0n;
 for(const b of links){
  const q=docs.find(r=>r.id===b.source);
  check(q&&accepted(q)&&q.revision===b.revision&&!seen.has(q.id),"Quote changed or repeated. Reload the library.");
  seen.add(q.id);
  check(!q.workOrder||q.workOrder.status==="completed"||b.workRevision===null&&!q.workOrder.changes.length,"Complete the work order before billing.");
  check((q.workOrder?.revision??null)===b.workRevision||b.workRevision===null&&q.workOrder&&!q.workOrder.changes.length,"Work scope changed. Refresh the quote.");
  const {rows,dp,d}=pricing(q);
  first??=d;
  check(sameAccount(first,d),"Select the same business, customer and currency.");
  check(first.inclusive===d.inclusive,"Review different tax methods separately.");
  check(Array.isArray(b.entries)&&b.entries.length&&b.entries.length<=rows.length,"Choose at least one amount per source.");
  const keys=new Set(),byKey=new Map(rows.map(r=>[r.key,r]));
  const label=q.document.number+(q.workOrder&&b.workRevision!==null?" / "+q.workOrder.number:"");
  notes.push("Quote "+label);
  for(const entry of b.entries){
   const row=byKey.get(entry.key),n=amount(entry.value,dp);
   check(row&&!keys.has(entry.key)&&n>0n&&n<=row.limit,"Invalid or repeated quote allocation.");
   keys.add(entry.key);
   lines.push({description:(label+" · "+(entry.quantity?entry.quantity+" units · ":"")+row.description).slice(0,500),quantity:"1",price:format(n,dp),taxRate:row.rate});
  }
  const allocation=amount(b.deposit,dp);
  if(allocation){
   check(q.fund&&q.fund.id===b.fundId&&allocation<=amount(q.fund.amount,dp),"Review the original deposit.");
   paid+=allocation;
  }
 }
 const record=newDocument({...first,kind:"invoice",style:"classic",allocationMode:undefined,number:"",issueDate:date,dueDate:date,
  notes:notes.join("\n"),inclusive:false,lines,discount:"0",shipping:"0",shippingRate:"0"},id);
 const dp=precision(first.currency),total=amount(calculate(record.document).total,dp);
 check(paid<=total,"Applied deposits cannot exceed the invoice total.");
 if(paid)record.document.notes+="\nDeposit applied at issue: "+first.currency+" "+format(paid,dp)+" · Net at issue: "+format(total-paid,dp);
 record.billing=links;
 return record;
}
export function allocationEvents(record,docs){
 return record.billing.flatMap((b,i)=>{
  const q=docs.find(x=>x.id===b.source),p=q.fund;
  if(!amount(b.deposit,precision(q.document.currency)))return [];
  check(p.date<=record.document.issueDate,"Issue date cannot precede the deposit.");
  return [{id:"alloc-"+record.id+"-"+i,kind:"payment",amount:b.deposit,date:record.document.issueDate,
   reference:"Allocation "+p.id,method:p.method,confirmed:true}];
 });
}
export function validateBilling(docs,invoices,day){
 const sources=new Map(),references=new Set(),ids=new Set(),roots=new Set();
 for(const r of docs)if(r.fund!==undefined||r.cancellations!==undefined){
  check(accepted(r),"Missing accepted quote.");
  sources.set(r.id,r);
  if(r.fund!==undefined){
   const p=r.fund;
   check(p&&validId(p.id)&&!ids.has(p.id)&&validText(p.reference,80)&&validText(p.method,80)&&
    amount(p.amount,precision(r.document.currency))>0n&&dueDate({date:p.date,net_days:0})<=day,"Invalid deposit record.");
   ids.add(p.id);
   if(p.refunds!==undefined){
    check(Array.isArray(p.refunds),"Invalid refund list.");
    const seen=new Set();
    for(const refund of p.refunds){
     check(validText(refund.reference,100)&&!seen.has(identity(refund.reference))&&amount(refund.value,precision(r.document.currency))>0n&&
      refund.date>=p.date&&dueDate({date:refund.date,net_days:0})<=day,"Invalid or duplicate deposit refund.");
     seen.add(identity(refund.reference));
    }
   }
   const key=depositKey({...r.document,reference:p.reference});
   check(!references.has(key),"Payment reference already recorded.");
   references.add(key);
  }
  if(r.cancellations!==undefined){
   check(Array.isArray(r.cancellations)&&r.cancellations.length>0,"Invalid cancellation.");
   for(const e of r.cancellations)check(validText(e.reason,500)&&dueDate({date:e.date,net_days:0})<=day,"Invalid cancellation evidence.");
  }
 }
 for(const r of docs)if(r.billing!==undefined){
  check(r.kind==="invoice"&&r.id===r.rootId&&!r.advancePayment&&!r.industryInput&&!r.priorProgressId,"Invalid allocated invoice.");
  const expected=buildInvoice(docs,r.billing,r.id,r.document.issueDate);
  const fixed=({number,style,issueDate,dueDate,...data})=>data;
  check(same(fixed(expected.document),fixed(r.document)),"Invoice no longer matches its source amounts.");
  for(const b of r.billing)sources.set(b.source,docs.find(q=>q.id===b.source));
  if(r.status==="issued"){
   const tracker=invoices.find(t=>t.id===r.trackerId);
   check(tracker,"Missing issued invoice ledger.");
   for(const event of allocationEvents(r,docs)){
    const saved=tracker.events.find(e=>e.id===event.id);
    check(saved&&Object.keys(event).every(k=>saved[k]===event[k]),"Deposit allocation does not match the ledger.");
   }
  }
 }
 for(const q of sources.values()){
  roots.add(q.rootId);
  available(q,docs);
 }
 for(const r of docs){
  check(r.kind!=="invoice"||!roots.has(r.rootId),"A linked invoice already exists. Use only one billing workflow.");
  if(r.advancePayment)check(!references.has(depositKey(r.advancePayment)),"Deposit reference already recorded.");
 }
 for(const t of invoices){
  check(!roots.has(t.sourceRoot),"This source was previously invoiced.");
  for(const e of t.events)if(e.kind==="payment"&&e.reference)
   check(!references.has(depositKey({...t,reference:e.reference})),"Deposit already recorded in tracker.");
 }
}

// Compare balances without mixing currencies or counting allocations as new deposits.
export function financialSummary(documents,invoices,day){
 const result=new Map();
 const bucket=currency=>{
  if(!result.has(currency))result.set(currency,{due:0n,credit:0n,funds:0n,held:0n});
  return result.get(currency);
 };
 for(const r of invoices){
  const dp=precision(r.currency),values=projectLedger(r,r.events,day),b=bucket(r.currency);
  b.due+=amount(values.due,dp);b.credit+=amount(values.overpayment,dp);
 }
 const prior=new Set(documents.filter(r=>!r.voidInfo&&r.status==="issued"&&r.priorProgressId).map(r=>r.priorProgressId));
 for(const r of documents){
  if(r.fund)bucket(r.document.currency).funds+=available(r,documents).funds;
  if(r.status==="issued"&&!r.voidInfo&&!prior.has(r.id)&&r.industryInput?.mode==="progress"){
   const dp=precision(r.document.currency);
   bucket(r.document.currency).held+=amount(progress({...r.industryInput.progress,dp}).held,dp);
  }
 }
 return [...result].sort(([a],[b])=>a.localeCompare(b)).map(([currency,b])=>{
  const f=n=>format(n,precision(currency));
  return currency+" · Due "+f(b.due)+" · Overpaid "+f(b.credit)+" · Unallocated deposits "+f(b.funds)+" · Held "+f(b.held);
 }).join("\n")||"No posted balances";
}

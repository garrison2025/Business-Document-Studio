// Immutable confirmed-ledger projection. Persistence and UI are separate release gates.
import {balance,dueDate} from "./calculations.mjs";
const precisions={USD:2,EUR:2,GBP:2,CAD:2,AUD:2,JPY:0,KWD:3};
function precision(currency){if(!Object.hasOwn(precisions,currency))throw Error("Unsupported currency");return precisions[currency]}
function amount(value,dp){if(typeof value!=="string"||!/^\d+(?:\.\d+)?$/.test(value)||value.length>20)throw Error("Invalid amount");const [w,f=""]=value.split(".");if(f.length>dp)throw Error("Amount has excess currency precision");const n=BigInt(w)*10n**BigInt(dp)+BigInt(f.padEnd(dp,"0")||"0");if(n*100n>999999999999n*10n**BigInt(dp))throw Error("Amount limit exceeded");return n}
function format(n,dp){const f=10n**BigInt(dp);return (n/f).toString()+(dp?"."+(n%f).toString().padStart(dp,"0"):"")}
function date(v){return dueDate({date:v,net_days:0})}
function identifier(v){if(typeof v!=="string"||!/^[a-zA-Z0-9_-]{1,100}$/.test(v))throw Error("Invalid record ID");return v}
function projectLedger(invoice,events=[],asOf){
 const dp=precision(invoice.currency),id=identifier(invoice.id),total=amount(invoice.total,dp);
 date(invoice.issueDate);date(invoice.dueDate);date(asOf);
 if(invoice.dueDate<invoice.issueDate||!["draft","issued","void"].includes(invoice.status))throw Error("Invalid invoice state");
 if(!Array.isArray(events)||events.length>10000)throw Error("Invalid ledger size");
 if(invoice.status!=="issued"&&events.length)throw Error("Cannot attach events to a draft or void invoice");
 const seen=new Set(),payments=new Map(),moves=new Map(),credits=new Map();let paid=0n,refund=0n,credit=0n;
 for(const e of events){
  const eid=identifier(e.id);if(seen.has(eid))throw Error("Duplicate ledger event");seen.add(eid);
  if(e.invoiceId!==id||e.currency!==invoice.currency||e.confirmed!==true)throw Error("Unconfirmed or mismatched ledger event");
  date(e.date);if(e.date>asOf)throw Error("Event is in the future");
  const advance=e.advanceDocumentId!==undefined;if(advance&&(e.kind!=="payment"||!invoice.sourceDocumentId||e.advanceDocumentId!==invoice.sourceDocumentId||e.date>invoice.issueDate||typeof e.reference!=="string"||!e.reference.trim()||typeof e.method!=="string"||!e.method.trim()))throw Error("Invalid pre-issue deposit link");
  if(e.date<invoice.issueDate&&!advance)throw Error("Event predates invoice");
  const n=amount(e.amount,dp);if(n<=0n)throw Error("Amount must be positive");
  if(e.kind==="payment"){payments.set(eid,{deposit:advance,held:0n,moved:0n,amount:n,refunded:0n,date:e.date});paid+=n;}
  else if(e.kind==="allocate-out"||e.kind==="allocate-in"){
   const out=e.kind==="allocate-out",p=payments.get(e.reversesId);
   if(!eid.startsWith(out?"out-":"in-")||!e.reference||!e.reversesId)throw Error("Invalid deposit allocation");
   if(out){
    if(!p?.deposit||p.moved+p.held+p.refunded+n>p.amount)throw Error("Allocation exceeds the remaining deposit.");
    p.moved+=n;paid-=n;
   }else{
    if(n>total-paid+refund-credit)throw Error("Allocation exceeds the target balance.");
    paid+=n;
   }
   moves.set(eid,{n,out,date:e.date,p});
  }
  else if(e.kind==="return-in"||e.kind==="return-out"){
   const move=moves.get(e.reversesId);
   if(!move||move.n!==n||move.date>e.date||move.out!==(e.kind==="return-in")||!eid.startsWith(move.out?"in-":"out-"))throw Error("Invalid allocation reversal.");
   if(move.out){move.p.moved-=n;paid+=n}else paid-=n;
   moves.delete(e.reversesId);
  }
  else if(e.kind==="deposit-release"||e.kind==="deposit-apply"){
   const p=payments.get(e.reversesId);
   if(!p?.deposit)throw Error("Choose a confirmed deposit.");
   if(p.changed&&e.date<p.changed)throw Error("Deposit adjustment predates the last change.");
   if(e.kind==="deposit-release"){
    if(p.moved+p.refunded+p.held+n>p.amount)throw Error("Release exceeds the deposit applied here.");
    p.held+=n;paid-=n;
   }else{
    if(n>p.held||n>total-paid+refund-credit)throw Error("Amount exceeds the unallocated deposit or invoice balance.");
    p.held-=n;paid+=n;
   }
   p.changed=e.date;
  }
  else if(e.kind==="refund"){
   const p=payments.get(e.reversesId);
   if(!p||e.date<p.date||p.refunded+p.moved+n>p.amount)throw Error("Refund exceeds available original payment");
   if(p.deposit&&p.changed){
    if(e.date<p.changed||n>p.held)throw Error("Refund exceeds unallocated funds or predates the release.");
    p.held-=n;paid+=n;
   }
   p.refunded+=n;refund+=n;
  }
  else if(e.kind==="credit"){if(credit+n>total)throw Error("Credit exceeds invoice");credits.set(eid,{amount:n,reversed:0n,date:e.date});credit+=n;}
  else if(e.kind==="credit-reversal"){const c=credits.get(e.reversesId);if(!c||e.date<c.date||c.reversed+n>c.amount)throw Error("Credit reversal exceeds original credit");c.reversed+=n;credit-=n;}
  else throw Error("Unsupported ledger event");
 }
 const held=[...payments.values()].reduce((sum,p)=>sum+p.held,0n);
 const values={total:format(total,dp),credit:format(credit,dp),paid:format(paid,dp),refund:format(refund,dp),dp};
 const b=balance(invoice.status==="void"?{...values,total:format(0n,dp)}:values),net=invoice.status==="void"?0n:total-credit-paid+refund;
 const state=invoice.status!=="issued"?invoice.status:net<0n?"overpaid":net===0n?"paid":paid-refund>0n||credit>0n?"partial":"unpaid";
 return {...b,...(held?{unallocated:format(held,dp)}:{}),state,overdue:invoice.status==="issued"&&net>0n&&asOf>invoice.dueDate,paid:values.paid,refund:values.refund,credit:values.credit};
}
function appendEvent(invoice,events,event,asOf){const next=[...events,{...event}];projectLedger(invoice,next,asOf);return next}
function makeReceipt(invoice,events,paymentId,receiptId,asOf){
 projectLedger(invoice,events,asOf);
 const p=events.find(e=>e.id===paymentId&&e.kind==="payment"&&e.confirmed===true);
 if(!p)throw Error("Receipt requires a confirmed payment");
 const dp=precision(invoice.currency),refunded=events.filter(e=>e.kind==="refund"&&e.reversesId===paymentId).reduce((a,e)=>a+amount(e.amount,dp),0n);
 return {kind:"receipt",id:identifier(receiptId),invoiceId:invoice.id,paymentId:p.id,currency:p.currency,receivedAmount:p.amount,paymentDate:p.date,refundedAmount:format(refunded,dp),method:p.method||"",reference:p.reference||""};
}
export {projectLedger,appendEvent,makeReceipt,amount,format,precision};

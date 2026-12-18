import {assertLinkedSource,hasLinkedCredits,linkedCreditRequests,replayLinkedCredits,planLinkedCredit} from "./linked-credit.mjs";
import {projectLedger,appendEvent,makeReceipt} from "./ledger.mjs";
import {dueDate} from "./calculations.mjs";
const dp={USD:2,EUR:2,GBP:2,CAD:2,AUD:2,JPY:0,KWD:3};
function text(v,max){if(typeof v!=="string"||!v.trim()||v.length>max)throw Error("Invalid required invoice field");return v.trim()}
function minor(v,p){const [a,b=""]=v.split(".");return BigInt(a)*10n**BigInt(p)+BigInt(b.padEnd(p,"0")||"0")}
function fmt(n,p){const f=10n**BigInt(p);return String(n/f)+(p?"."+String(n%f).padStart(p,"0"):"")}
function createTrackedInvoice(input,id,asOf){
 if(input.example||input.kind!=="invoice"||input.confirmed!==true)throw Error("Confirm a real issued invoice first");
 const inv={id,number:text(input.number,64),business:text(input.business,160),customer:text(input.customer,160),currency:input.currency,total:input.total,issueDate:input.issueDate,dueDate:input.dueDate,status:"issued",revision:0,events:[]};
 if(inv.issueDate>asOf)throw Error("Issue date cannot be in the future");
 projectLedger(inv,[],asOf);return inv;
}
function addTrackedEvent(record,event,asOf,{allowAdvance=false,sourceDocument=null}={}){
 if(event.date>asOf)throw Error("Only already-confirmed events may be recorded");
 const e={id:event.id,invoiceId:record.id,currency:record.currency,kind:event.kind,date:event.date,amount:event.amount,confirmed:event.confirmed===true,reversesId:event.reversesId||"",method:typeof event.method==="string"?event.method.slice(0,80):"",reference:typeof event.reference==="string"?event.reference.slice(0,120):""};
 if(event.advanceDocumentId!==undefined){if(!allowAdvance||record.events.some(x=>x.advanceDocumentId))throw Error("Pre-issue deposit can only be linked once at issuance.");e.advanceDocumentId=event.advanceDocumentId;}
 if(event.kind==="credit"&&event.reason!==undefined){
  e.reason=text(event.reason,500);e.reference=text(event.reference,120);
  const key=e.reference.normalize("NFKC").trim().toLowerCase();
  if(record.events.some(x=>x.kind==="credit"&&x.reference.normalize("NFKC").trim().toLowerCase()===key))throw Error("Credit note reference already exists for this invoice.");
 }
 if(event.linkedItems!==undefined){
  if(event.kind!=="credit"||!sourceDocument||!e.reason)throw Error("Linked items require the original issued invoice and credit reason");
  assertLinkedSource(record,sourceDocument);
  e.linkedItems=linkedCreditRequests(event.linkedItems);
 }
 if(e.linkedItems!==undefined||hasLinkedCredits(record)){
  if(!sourceDocument)throw Error("Original invoice required to update linked credits");
  assertLinkedSource(record,sourceDocument);
  replayLinkedCredits(sourceDocument,[...record.events,e]);
 }
 const events=appendEvent(record,record.events,e,asOf);return {...record,events,revision:record.revision+1};
}
function trackerSummary(records,asOf){
 const groups=new Map();
 for(const r of records){
  const s=projectLedger(r,r.events,asOf);if(r.status!=="issued")continue;
  const p=dp[r.currency];if(!groups.has(r.currency))groups.set(r.currency,{currency:r.currency,count:0,total:0n,due:0n,overdue:0n,overpayment:0n,netPaid:0n});
  const g=groups.get(r.currency);g.count++;g.total+=minor(r.total,p);g.due+=minor(s.due,p);g.overpayment+=minor(s.overpayment,p);g.netPaid+=minor(s.paid,p)-minor(s.refund,p);if(s.overdue)g.overdue+=minor(s.due,p);
 }
 return [...groups.values()].map(g=>{const p=dp[g.currency];return Object.fromEntries(Object.entries(g).map(([k,v])=>[k,typeof v==="bigint"?fmt(v,p):v]))}).sort((a,b)=>a.currency.localeCompare(b.currency));
}
function receiptFor(record,paymentId,asOf){
 const r=makeReceipt(record,record.events,paymentId,paymentId.length<=92?"receipt-"+paymentId:paymentId,asOf);
 return {...r,invoiceNumber:record.number,business:record.business,customer:record.customer};
}
function validateVoidInfo(record,details,asOf){
 const date=dueDate({date:details.date,net_days:0});dueDate({date:asOf,net_days:0});
 if(date<record.issueDate||date>asOf)throw Error("Invalid void date.");
 return {date,by:text(details.by,160),reason:text(details.reason,500)};
}
function voidTrackedInvoice(record,revision,details,asOf){
 if(!record||record.revision!==revision||record.status!=="issued")throw Error("Reopen the issued invoice before voiding.");
 if(record.events.length)throw Error("Invoices with transaction history cannot be voided. Use credit and refund adjustments.");
 const voidInfo=validateVoidInfo(record,details,asOf),next={...record,status:"void",revision:revision+1,voidInfo};
 projectLedger(next,next.events,asOf);return next;
}
function creditFor(record,eventId,asOf){
 const ledger=projectLedger(record,record.events,asOf),e=record.events.find(x=>x.id===eventId&&x.kind==="credit"&&x.confirmed===true);
 if(!e)throw Error("Credit note requires a confirmed credit.");
 const p=dp[record.currency],reversed=record.events.filter(x=>x.kind==="credit-reversal"&&x.reversesId===eventId).reduce((n,x)=>n+minor(x.amount,p),0n);
 return {kind:"credit",id:eventId,invoiceId:record.id,invoiceNumber:record.number,number:e.reference||eventId,business:record.business,customer:record.customer,currency:record.currency,date:e.date,amount:fmt(minor(e.amount,p),p),reversedAmount:fmt(reversed,p),netCredit:fmt(minor(e.amount,p)-reversed,p),outstanding:ledger.due,reason:e.reason||"Reason not recorded in original ledger",originalTotal:record.total};
}
function receiptRows(record,paymentId,asOf){
 const v=receiptFor(record,paymentId,asOf);
 return {rows:[["Document","Payment receipt"],["Receipt reference",v.id],["Invoice",v.invoiceNumber],["Received by",v.business],["Received from",v.customer],["Payment date",v.paymentDate],["Original payment",v.currency+" "+v.receivedAmount],["Refunds recorded",v.currency+" "+v.refundedAmount],["Method",v.method],["Reference",v.reference]],items:[],notes:"",notice:"Original confirmed payment and refunds recorded as of "+asOf+". Reprinting does not create a new payment."};
}
function creditRows(record,eventId,asOf,sourceDocument=null){
 const v=creditFor(record,eventId,asOf);
 const event=record.events.find(e=>e.id===eventId);
 let plan=null;if(event.linkedItems!==undefined){assertLinkedSource(record,sourceDocument);plan=replayLinkedCredits(sourceDocument,record.events).history.find(x=>x.id===eventId).plan;}
 return {rows:[["Document","Credit note"],["Credit note reference",v.number],["Ledger event ID",v.id],["Invoice",v.invoiceNumber],["Issued by",v.business],["Customer",v.customer],["Credit date",v.date],["Reason",v.reason],["Original invoice total",v.currency+" "+v.originalTotal],["Original credit",v.currency+" "+v.amount],["Credit reversals recorded",v.currency+" "+v.reversedAmount],["Net credit",v.currency+" "+v.netCredit],["Current outstanding",v.currency+" "+v.outstanding],...(plan?[[plan.inclusive?"Credited line amount (tax included)":"Credited line net",v.currency+" "+plan.net],[plan.inclusive?"Tax included in credit":"Tax credited",v.currency+" "+plan.tax]]:[])],items:plan?[["Original item","Qty","Unit price","Tax %","Credit"],...plan.items.map(x=>[x.description,x.quantity,x.unitPrice,x.taxRate,x.amount])]:[],notes:"",notice:"Credit adjustment and current ledger snapshot as of "+asOf+". Not a receipt or proof of cash refund. Reprinting does not apply another credit."};
}
export {createTrackedInvoice,addTrackedEvent,trackerSummary,receiptFor,creditFor,receiptRows,creditRows,voidTrackedInvoice,validateVoidInfo};

export function previewTrackedCredit(record,sourceDocument,requests){
 assertLinkedSource(record,sourceDocument);
 const history=replayLinkedCredits(sourceDocument,record.events);
 if(history.manual)throw Error("Existing amount-only credits prevent reliable item credit allocation");
 return planLinkedCredit(sourceDocument,linkedCreditRequests(requests),history.prior);
}

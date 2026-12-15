import {projectLedger,appendEvent,makeReceipt} from "./ledger.mjs";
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
function addTrackedEvent(record,event,asOf){
 if(event.date>asOf)throw Error("Only already-confirmed events may be recorded");
 const e={id:event.id,invoiceId:record.id,currency:record.currency,kind:event.kind,date:event.date,amount:event.amount,confirmed:event.confirmed===true,reversesId:event.reversesId||"",method:typeof event.method==="string"?event.method.slice(0,80):"",reference:typeof event.reference==="string"?event.reference.slice(0,120):""};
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
 const r=makeReceipt(record,record.events,paymentId,"receipt-"+paymentId,asOf);
 return {...r,invoiceNumber:record.number,business:record.business,customer:record.customer};
}
export {createTrackedInvoice,addTrackedEvent,trackerSummary,receiptFor};

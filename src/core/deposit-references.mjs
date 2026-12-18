// Confirmed deposits claim their normalized business/currency/payment reference.
// Ordinary payments may legitimately share a remittance across invoices; only
// prevent reuse when at least one of the records is a confirmed advance deposit.
import {depositKey} from "./advance-payment.mjs";
const key=p=>typeof p.reference==="string"&&p.reference.trim()?depositKey(p):null;
const paymentRows=invoices=>invoices.flatMap(r=>r.events.filter(e=>e.kind==="payment").map(e=>({...e,business:r.business,currency:r.currency})));
const deposits=docs=>docs.flatMap(r=>r.advancePayment?[r.advancePayment]:[]);
const conflict=()=>{throw Error("Payment reference already recorded as a confirmed deposit or payment. No records changed.")};
export function assertPaymentReference(candidate,documents,invoices,{deposit=false}={}){
 const k=key(candidate);if(!k)return;
 if(deposits(documents).some(p=>p.id!==candidate.id&&key(p)===k))conflict();
 if(paymentRows(invoices).some(p=>p.id!==candidate.id&&(deposit||p.advanceDocumentId!==undefined)&&key(p)===k))conflict();
}
// A whole backup remains exportable/restorable even if historically it contains
// a reference collision. Refuse only new cross-backup conflicts on merge.
export function assertDepositMerge(existingDocuments,existingInvoices,incomingDocuments,incomingInvoices){
 const reserved=new Set(),payments=new Set();
 for(const p of deposits(existingDocuments)){const k=key(p);if(k)reserved.add(k)}
 for(const p of paymentRows(existingInvoices)){const k=key(p);if(k){payments.add(k);if(p.advanceDocumentId!==undefined)reserved.add(k)}}
 const check=(p,isDeposit)=>{const k=key(p);if(k&&(reserved.has(k)||isDeposit&&payments.has(k)))conflict()};
 for(const p of deposits(incomingDocuments))check(p,true);
 for(const p of paymentRows(incomingInvoices))check(p,p.advanceDocumentId!==undefined);
}

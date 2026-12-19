import {dueDate,balance} from "./calculations.mjs";
import {calculate} from "./documents.mjs";
import {eventPlannerInvoiceRoute} from "./event-planner-invoice.mjs";
const contractorPath="/invoice/contractor/";
export const supportsAdvancePayment=path=>path===contractorPath||path===eventPlannerInvoiceRoute.path;
const precisions={USD:2,EUR:2,GBP:2,CAD:2,AUD:2,JPY:0,KWD:3};
const text=(v,max)=>{if(typeof v!=="string"||!v.trim()||v.length>max)throw Error("Complete payment evidence.");return v.trim()};
const ident=v=>{if(typeof v!=="string"||!/^[A-Za-z0-9_-]{1,100}$/.test(v))throw Error("Invalid deposit identity");return v};
const key=v=>v.normalize("NFKC").trim().toLowerCase();
function validateDeposit(record,v,asOf){
 if(!supportsAdvancePayment(record?.industryInput?.path)||record.kind!=="invoice"||!["draft","issued"].includes(record.status)||!v||v.confirmed!==true)throw Error(record?.industryInput?.path===eventPlannerInvoiceRoute.path?"A confirmed event-planner deposit is required.":"A confirmed contractor deposit is required.");
 const d=record.document,dp=precisions[d.currency],id=ident(v.id),date=dueDate({date:v.date,net_days:0});dueDate({date:asOf,net_days:0});
 if(id===record.id||date>asOf||date>d.issueDate||v.documentId!==record.id||v.currency!==d.currency||v.business!==d.business.trim()||v.customer!==d.customer.trim())throw Error("Deposit identity, parties, currency or date differs from invoice.");
 if(typeof v.amount!=="string"||!(/^\d{1,10}(?:\.\d{1,3})?$/.test(v.amount)))throw Error("Enter a positive deposit amount.");
 const [whole,fraction=""]=v.amount.split(".");if(fraction.length>dp)throw Error("Deposit has excess currency precision.");
 const scale=10n**BigInt(dp),n=BigInt(whole)*scale+BigInt(fraction.padEnd(dp,"0")||"0");if(n<=0n||n*100n>999999999999n*scale)throw Error("Invalid deposit amount.");
 const amount=String(n/scale)+(dp?"."+String(n%scale).padStart(dp,"0"):"");
 return {id,documentId:record.id,business:text(v.business,160),customer:text(v.customer,160),currency:d.currency,date,amount,method:text(v.method,80),reference:text(v.reference,120),confirmed:true};
}
function recordDeposit(record,revision,details,newId,asOf){
 if(record?.status!=="draft"||record.revision!==revision||record.advancePayment)throw Error(record?.industryInput?.path===eventPlannerInvoiceRoute.path?"Reopen a saved event planner draft without a recorded deposit.":"Reopen a saved contractor draft without a recorded deposit.");
 const d=record.document;if(!d.number.trim())throw Error("Save a document number before recording the deposit.");
 const advancePayment=validateDeposit(record,{...details,id:newId,documentId:record.id,business:d.business.trim(),customer:d.customer.trim(),currency:d.currency},asOf);
 return {...record,advancePayment,revision:revision+1};
}
function checkDepositEdit(old,next){
 if(!old.advancePayment)return;
 const d=next.document,p=old.advancePayment;
 if(d.business.trim()!==p.business||d.customer.trim()!==p.customer||d.currency!==p.currency||d.issueDate<p.date)throw Error("Deposit-linked parties, currency and earliest issue date cannot change.");
}
function depositEvent(record,asOf){
 const p=validateDeposit(record,record.advancePayment,asOf);
 return {id:p.id,kind:"payment",date:p.date,amount:p.amount,method:p.method,reference:p.reference,confirmed:true,advanceDocumentId:record.id};
}
function depositKey(p){return JSON.stringify([key(p.business),p.currency,key(p.reference)])}
function depositRows(record,total){
 const p=record.advancePayment,dp=precisions[p.currency],v=balance({total,paid:p.amount,credit:"0",refund:"0",dp});
 return [["Confirmed pre-issue deposit",p.currency+" "+p.amount],["Deposit date",p.date],["Deposit reference",p.reference],["Deposit payment ID",p.id],["Outstanding after deposit (before later events)",p.currency+" "+v.due],["Overpayment after deposit (before later events)",p.currency+" "+v.overpayment]];
}
export {recordDeposit,validateDeposit,checkDepositEdit,depositEvent,depositKey,depositRows};

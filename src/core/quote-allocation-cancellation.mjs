// Amount-only cancellation of still-unallocated accepted quote capacity.
// Pure evidence and capacity checks; the caller must transact the receipt
// and canceled allocation rows together. No source or invoice is modified.
import {cleanDocument,quoteBillingBasis} from "./documents.mjs";
import {validateQuoteLifecycle} from "./quote-lifecycle.mjs";
import {dueDate} from "./calculations.mjs";
import {quoteAllocationCapacity} from "./quote-allocation-capacity.mjs";
const id=v=>typeof v==="string"&&/^[a-zA-Z0-9_-]{1,100}$/.test(v);
const text=(v,max)=>{if(typeof v!=="string"||!v.trim()||v.length>max)throw Error("Enter valid cancellation evidence.");return v.trim()};
const units=v=>{
 if(typeof v!=="string"||!/^[1-9][0-9]{0,24}$/.test(v))throw Error("Cancellation amount must be positive exact minor units.");
 return BigInt(v);
};
const key=r=>r.kind==="shipping"?"shipping":"line:"+r.lineId;
function accepted(source,asOf){
 dueDate({date:asOf,net_days:0});
 if(source?.kind!=="quote"||!id(source.id)||!Number.isSafeInteger(source.revision)||source.revision<0||source.workOrder)
  throw Error("A current direct quote is required for cancellation.");
 const q=cleanDocument(source.document),life=validateQuoteLifecycle(source,asOf);
 if(q.kind!=="quote"||q.allocationMode!=="stable-line-id-v1"||life?.state!=="accepted")
  throw Error("An accepted stable-row quote is required for cancellation.");
 return {q,life};
}
export function cancellationReceipt(source,{operationId,requests,details,asOf}){
 const {q,life}=accepted(source,asOf);
 if(!id(operationId)||operationId===source.id||!Array.isArray(requests)||!requests.length||requests.length>1001)
  throw Error("Invalid cancellation operation or requests.");
 const date=dueDate({date:details?.date,net_days:0});
 if(date<life.events.find(e=>e.state==="accepted").date||date>asOf)throw Error("Cancellation date must follow quote acceptance and not be in the future.");
 const seen=new Set();
 const rows=requests.map(r=>{
  if(!r||!(r.kind==="line"&&id(r.lineId)||r.kind==="shipping"&&r.lineId===undefined))throw Error("Invalid cancellation line or shipping.");
  units(r.amountMinor);
  const k=key(r);if(seen.has(k))throw Error("Duplicate cancellation source line.");seen.add(k);
  if(r.kind==="line"&&!q.lines.some(l=>l.id===r.lineId))throw Error("Unknown cancellation source line.");
  return {kind:r.kind,...(r.kind==="line"?{lineId:r.lineId}:{}),amountMinor:r.amountMinor};
 }).sort((a,b)=>key(a)<key(b)?-1:key(a)>key(b)?1:0);
 return {scope:"bds-split-cancel",operationId,quoteId:source.id,quoteRevision:source.revision,currency:q.currency,asOf,
  details:{date,by:text(details.by,160),reason:text(details.reason,500)},requests:rows};
}
// Validate all occupied amounts (including cancellation), even when no
// active invoice or draft exists. Shipping is a separate capacity namespace.
export function cancellationCapacity(source,allocations,asOf){
 const {q}=accepted(source,asOf),basis=quoteBillingBasis(q),seen=new Set(),rows=[],shipping=[];
 if(!Array.isArray(allocations))throw Error("Invalid cancellation allocation evidence.");
 for(const a of allocations){
  if(!a||a.quoteId!==source.id||a.quoteRevision!==source.revision||a.currency!==q.currency||!id(a.id)||seen.has(a.id))
   throw Error("Invalid or mismatched allocation evidence.");
  seen.add(a.id);
  if(a.kind==="line")rows.push(a);
  else if(a.kind==="shipping"&&a.lineId===undefined)shipping.push({...a,lineId:"shipping"});
  else throw Error("Invalid allocation line or shipping.");
 }
 return {lines:quoteAllocationCapacity(q.lines.map((l,i)=>({lineId:l.id,amountMinor:basis.lineNet[i]})),rows),
  shipping:quoteAllocationCapacity([{lineId:"shipping",amountMinor:basis.shipping}],shipping)[0]};
}
export function assertCancellationAvailable(source,allocations,receipt,asOf){
 const canonical=cancellationReceipt(source,receipt);
 if(receipt.asOf!==asOf||JSON.stringify(receipt)!==JSON.stringify(canonical))throw Error("Cancellation receipt differs from current review.");
 const capacity=cancellationCapacity(source,allocations,asOf);
 for(const row of canonical.requests){
  const available=row.kind==="shipping"?capacity.shipping.available:capacity.lines.find(l=>l.lineId===row.lineId)?.available;
  if(available===undefined||units(row.amountMinor)>available)throw Error("Cancellation exceeds available unallocated quote amount.");
 }
 return capacity;
}
export function verifyCancellationReceipt(source,receipt,rows,asOf){
 if(!receipt||receipt.asOf>asOf)throw Error("Invalid cancellation receipt date.");
 const canonical=cancellationReceipt(source,receipt);
 if(JSON.stringify(receipt)!==JSON.stringify(canonical)||rows.length!==canonical.requests.length)
  throw Error("Cancellation receipt and allocation evidence differ.");
 const actual=rows.map(a=>{
  if(a.state!=="canceled"||a.documentId!==receipt.operationId||a.cancellationId!==receipt.operationId
     ||a.quoteId!==receipt.quoteId||a.quoteRevision!==receipt.quoteRevision||a.currency!==receipt.currency||!id(a.id))
   throw Error("Cancellation receipt and allocation evidence differ.");
  const amountMinor=typeof a.amountMinor==="bigint"?a.amountMinor.toString():a.amountMinor;
  return {kind:a.kind,...(a.lineId!==undefined?{lineId:a.lineId}:{}),amountMinor};
 }).sort((a,b)=>key(a)<key(b)?-1:key(a)>key(b)?1:0);
 if(JSON.stringify(actual)!==JSON.stringify(canonical.requests))throw Error("Cancellation receipt and allocation evidence differ.");
 return canonical;
}

// Review-only adapter for amount-based direct split billing of an accepted
// stable-row quote. It uses the same net calculation as existing issue guards.
// This function does not reserve, issue, release, migrate or write anything.
import {cleanDocument,quoteBillingBasis} from "./documents.mjs";
import {validateQuoteLifecycle} from "./quote-lifecycle.mjs";
import {dueDate} from "./calculations.mjs";
import {assertQuoteDraftCapacity} from "./quote-allocation-capacity.mjs";

const stable=d=>d.allocationMode==="stable-line-id-v1";
const validId=id=>typeof id==="string"&&/^[a-zA-Z0-9_-]{1,100}$/.test(id);
const validRevision=n=>Number.isSafeInteger(n)&&n>=0;
const sameParties=(a,b)=>a.currency===b.currency&&a.business.trim()===b.business.trim()&&a.customer.trim()===b.customer.trim();
const shippingLine="shipping"; // Separate capacity namespace; not a quote row ID.

export function reviewStableQuoteAllocation({source,draft,expectedDraftRevision,asOf,allocations}){
 if(!source||!draft||source.kind!=="quote"||draft.kind!=="invoice"||draft.status!=="draft"
   ||!validId(source.id)||!validId(draft.id)||!validId(source.rootId)||source.id===draft.id
   ||source.id!==draft.sourceDocumentId||source.rootId!==draft.rootId
   ||!validRevision(source.revision)||draft.sourceRevision!==source.revision
   ||!validRevision(expectedDraftRevision)||expectedDraftRevision!==draft.revision)
  throw Error("Reopen the current linked quote and invoice draft before allocation.");
 if(source.workOrder||draft.workOrderId||draft.priorProgressId||draft.advancePayment||draft.trackerId||draft.voidInfo||draft.industryInput)
  throw Error("This workflow is not an eligible direct split invoice.");
 dueDate({date:asOf,net_days:0}); // Never accept an unchecked/missing business date.
 if(validateQuoteLifecycle(source,asOf)?.state!=="accepted")
  throw Error("An explicitly accepted quote is required for allocation.");
 const q=cleanDocument(source.document),d=cleanDocument(draft.document);
 if(q.kind!=="quote"||d.kind!=="invoice"||!stable(q)||!stable(d))
  throw Error("Stable source line IDs are required; legacy quotes cannot be inferred.");
 if(!sameParties(q,d))throw Error("Linked invoice must retain accepted quote business, customer and currency.");
 if(!Array.isArray(allocations))throw Error("Invalid allocation evidence.");
 const rows=[],shipping=[],ids=new Set();
 for(const a of allocations){
  if(!a||a.quoteId!==source.id||a.quoteRevision!==source.revision||a.currency!==q.currency)
   throw Error("Allocation evidence belongs to a different quote revision or currency.");
  if(!validId(a.id)||ids.has(a.id))throw Error("Duplicate or invalid allocation ID.");
  ids.add(a.id);
  if(a.kind==="line")rows.push(a);
  else if(a.kind==="shipping"&&a.lineId===undefined)shipping.push({...a,lineId:shippingLine});
  else throw Error("Invalid line or shipping allocation evidence.");
 }
 const authorized=quoteBillingBasis(q),requested=quoteBillingBasis(d);
 const lines=assertQuoteDraftCapacity(
  q.lines.map((line,i)=>({lineId:line.id,amountMinor:authorized.lineNet[i]})),
  rows,draft.id,d.lines.map((line,i)=>({lineId:line.id,amountMinor:requested.lineNet[i]}))
 );
 const [shippingCapacity]=assertQuoteDraftCapacity(
  [{lineId:shippingLine,amountMinor:authorized.shipping}],
  shipping,draft.id,[{lineId:shippingLine,amountMinor:requested.shipping}]
 );
 return {quoteId:source.id,quoteRevision:source.revision,draftId:draft.id,
  draftRevision:draft.revision,currency:q.currency,lines,shipping:shippingCapacity};
}

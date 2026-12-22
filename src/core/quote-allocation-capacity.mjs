// V15 amount-based allocation planning only. The caller must supply
// authorized, tax-exclusive, exact minor-unit amounts from the same source
// revision and currency. This is not a write transaction or migration.
const identifier=(value,label)=>{
 if(typeof value!=="string"||!/^[a-zA-Z0-9_-]{1,100}$/.test(value))throw Error("Invalid "+label);
 return value;
};
const amount=value=>{
 if(typeof value!=="bigint"||value<0n)throw Error("Expected a nonnegative minor-unit bigint");
 return value;
};
const states=new Set(["issued","reserved","canceled","released"]);
export function quoteAllocationCapacity(limits,allocations,{editingDraftId}={}){
 if(!Array.isArray(limits)||!limits.length||!Array.isArray(allocations))throw Error("Invalid allocation input");
 if(editingDraftId!==undefined)identifier(editingDraftId,"draft ID");
 const rows=new Map();
 for(const limit of limits){
  const lineId=identifier(limit?.lineId,"source line ID"),authorized=amount(limit.amountMinor);
  if(rows.has(lineId))throw Error("Duplicate source line ID");
  rows.set(lineId,{lineId,authorized,issued:0n,reserved:0n,canceled:0n,ownReserved:0n});
 }
 const seen=new Set();
 for(const allocation of allocations){
  const id=identifier(allocation?.id,"allocation ID");
  if(seen.has(id))throw Error("Duplicate allocation ID");
  seen.add(id);
  const line=rows.get(identifier(allocation.lineId,"source line ID"));
  if(!line)throw Error("Unknown allocation source line");
  const documentId=identifier(allocation.documentId,"document ID");
  const minor=amount(allocation.amountMinor);
  if(!states.has(allocation.state))throw Error("Invalid allocation state");
  if(allocation.state==="released")continue;
  // Exclude only the draft's own reservations; issued history and cancellation
  // belonging to the same document never become editable allowance.
  if(allocation.state==="reserved"&&documentId===editingDraftId)line.ownReserved+=minor;
  else line[allocation.state]+=minor;
 }
 return [...rows.values()].map(line=>{
  const committed=line.issued+line.reserved+line.canceled;
  if(committed+line.ownReserved>line.authorized)throw Error("Existing allocations exceed the authorized source line");
  return {...line,available:line.authorized-committed,unallocated:line.authorized-committed-line.ownReserved};
 });
}
// Requests for the same line are summed before comparison: splitting one
// request into multiple target rows cannot bypass the source line ceiling.
export function assertQuoteDraftCapacity(limits,allocations,editingDraftId,requests){
 identifier(editingDraftId,"draft ID");
 if(!Array.isArray(requests)||!requests.length)throw Error("A draft must request a source allocation");
 const capacity=quoteAllocationCapacity(limits,allocations,{editingDraftId});
 const remaining=new Map(capacity.map(line=>[line.lineId,line.available]));
 for(const request of requests){
  const lineId=identifier(request?.lineId,"source line ID"),minor=amount(request.amountMinor);
  if(!remaining.has(lineId))throw Error("Unknown requested source line");
  const next=remaining.get(lineId)-minor;
  if(next<0n)throw Error("Draft exceeds available amount for source line "+lineId);
  remaining.set(lineId,next);
 }
 return capacity.map(line=>({...line,remainingAfterRequest:remaining.get(line.lineId)}));
}

// Experimental V7 transaction candidate; not wired to the application opener.
// No upgrade or database creation here. A future reviewed migration must install
// the new store/marker and prove backup + old-client exclusion before activation.
import {convertDocument,reviseDocument,assertDiscardLinkedInvoiceDraft} from "./documents.mjs";
import {reviewStableQuoteAllocation} from "./stable-quote-allocation-review.mjs";

const STORE="quoteAllocations";
const markerKey="splitAllocationGeneration";
const validId=v=>typeof v==="string"&&/^[a-zA-Z0-9_-]{1,100}$/.test(v);
const validRevision=v=>Number.isSafeInteger(v)&&v>=0;
const splitKey=(root,id)=>JSON.stringify([root,"invoice","split",id]);
const discardedKey=id=>"splitDiscardedDraft:"+id;
function readAmount(value){
 if(typeof value!=="string"||!/^(0|[1-9][0-9]{0,24})$/.test(value))throw Error("Invalid stored allocation amount.");
 return BigInt(value);
}
function writeAmount(value){
 const result=value.toString();
 readAmount(result);
 return result;
}
function verifySavedReservation(source,record,allocations,asOf){
 const review=reviewStableQuoteAllocation({source,draft:record,expectedDraftRevision:record.revision,asOf,allocations});
 for(const line of [...review.lines,review.shipping]){
  if(line.ownReserved!==line.available-line.remainingAfterRequest)
   throw Error("Saved draft and allocation reservation differ. Reopen a verified workspace.");
 }
}
function reservationRows(review){
 const result=[];
 for(const [kind,line] of [...review.lines.map(l=>["line",l]),["shipping",review.shipping]]){
  const amount=line.available-line.remainingAfterRequest;
  if(amount===0n)continue;
  result.push({id:crypto.randomUUID(),quoteId:review.quoteId,quoteRevision:review.quoteRevision,
   documentId:review.draftId,currency:review.currency,kind,state:"reserved",amountMinor:writeAmount(amount),
   ...(kind==="line"?{lineId:line.lineId}:{})});
 }
 return result;
}
// Every write below uses this exact gate and snapshot under the same native
// readwrite transaction. No asynchronous external work happens in the callback.
function withSplitSnapshot(db,{sourceId,expectedQuoteRevision,draftId,expectedDraftRevision,asOf},apply){
 if(db?.version!==7||!validId(sourceId)||!validId(draftId)||sourceId===draftId
    ||!validRevision(expectedQuoteRevision)||!(expectedDraftRevision===null||validRevision(expectedDraftRevision)))
  return Promise.reject(Error("A compatible split-allocation workspace and current revisions are required."));
 return new Promise((resolve,reject)=>{
  let t,result,error;
  try{t=db.transaction(["documents","invoices",STORE,"workspace"],"readwrite")}catch(e){reject(e);return}
  const fail=e=>{if(error)return;error=e||Error("Reservation transaction failed.");try{t.abort()}catch{reject(error)}};
  const req=(r,fn)=>{r.onsuccess=()=>{try{fn(r.result)}catch(e){fail(e)}};r.onerror=()=>fail(r.error)};
  t.oncomplete=()=>resolve(result);t.onabort=()=>reject(error||t.error||Error("Reservation transaction aborted."));
  const docs=t.objectStore("documents"),ledger=t.objectStore("invoices"),reservations=t.objectStore(STORE),workspace=t.objectStore("workspace");
  req(workspace.get(markerKey),marker=>{
   if(marker?.generation!==7||marker?.scope!=="bds-split-allocation")throw Error("Split allocation activation is not verified.");
   req(workspace.get(discardedKey(draftId)),tombstone=>
    req(docs.getAll(),documents=>req(ledger.getAll(),invoices=>req(reservations.getAll(),stored=>{
     const source=documents.find(r=>r.id===sourceId),old=documents.find(r=>r.id===draftId);
     if(!source||source.revision!==expectedQuoteRevision)throw Error("Quote changed; reopen the current quote.");
     const siblings=documents.filter(r=>r.rootId===source.rootId&&r.kind==="invoice");
     const siblingIds=new Set(siblings.map(r=>r.id));
     if(invoices.some(r=>r.sourceRoot===source.rootId||siblingIds.has(r.sourceDocumentId))
        ||siblings.some(r=>r.status!=="draft"||r.sourceDocumentId!==source.id||r.workflowKey!==splitKey(source.rootId,r.id)))
      throw Error("Existing legacy or issued billing requires verified allocation migration.");
     if(stored.some(a=>siblingIds.has(a.documentId)&&a.quoteId!==source.id))
      throw Error("Reservation references a different quote.");
     const allocations=stored.filter(a=>a.quoteId===source.id).map(a=>{
      if(a.state!=="reserved"||!siblingIds.has(a.documentId))throw Error("Unsupported or orphaned reservation evidence.");
      return {...a,amountMinor:readAmount(a.amountMinor)};
     });
     for(const sibling of siblings)verifySavedReservation(source,sibling,allocations,asOf);
     if(tombstone!==undefined&&old)throw Error("Conflicting discarded draft evidence.");
     apply({source,old,tombstone,siblingIds,allocations,documents,invoices,docs,reservations,workspace,req,done:v=>{result=v}});
    }))));
  });
 });
}
// Only new direct drafts and edits to candidate drafts are supported. Existing
// issued invoices, legacy linked drafts, missing reservations and alternate
// paths are intentionally refused until migration/issue/backup are implemented.
export function reserveSplitDraft(db,args){
 const {draftId,expectedDraftRevision,input,asOf,quoteReview}=args;
 return withSplitSnapshot(db,args,({source,old,tombstone,siblingIds,allocations,docs,reservations,req,done})=>{
  if(tombstone!==undefined)throw Error("This draft was discarded; create a new draft identifier.");
  let draft;
  if(expectedDraftRevision===null){
   if(old)throw Error("Draft identifier already exists.");
   const initial=convertDocument(source,"invoice",draftId,asOf,quoteReview);
   draft={...reviseDocument(initial,initial.revision,input),workflowKey:splitKey(source.rootId,draftId)};
  }else{
   if(!old||old.revision!==expectedDraftRevision||!siblingIds.has(old.id))
    throw Error("Draft changed; reopen the current draft.");
   draft=reviseDocument(old,expectedDraftRevision,input);
  }
  const review=reviewStableQuoteAllocation({source,draft,expectedDraftRevision:draft.revision,asOf,allocations});
  if(old===draft){done(draft);return} // verified no-op leaves allocation IDs unchanged
  const replacement=reservationRows(review);
  // Any request error aborts document + allocation writes together.
  for(const a of allocations)if(a.documentId===draftId)req(reservations.delete(a.id),()=>{});
  for(const a of replacement)req(reservations.add(a),()=>{});
  req(old?docs.put(draft):docs.add(draft),()=>done(draft));
 });
}
// Release only the exact saved, never-issued direct draft and its verified
// reservations. Keep a small durable discard receipt to prevent delayed
// creation/retry from resurrecting that draft ID. The future archive format
// must preserve this receipt too; no existing V6 store is changed.
export function discardSplitDraft(db,args){
 const {sourceId,expectedQuoteRevision,draftId,expectedDraftRevision}=args;
 if(!validRevision(expectedDraftRevision))return Promise.reject(Error("A current saved draft revision is required to discard."));
 return withSplitSnapshot(db,args,({old,tombstone,siblingIds,allocations,documents,invoices,docs,reservations,workspace,req,done})=>{
  const receipt={scope:"bds-split-discard",quoteId:sourceId,quoteRevision:expectedQuoteRevision,draftId,draftRevision:expectedDraftRevision};
  if(tombstone!==undefined){
   if(!old&&tombstone?.scope===receipt.scope&&tombstone.quoteId===sourceId&&tombstone.quoteRevision===expectedQuoteRevision
       &&tombstone.draftId===draftId&&tombstone.draftRevision===expectedDraftRevision){
    done(true);return; // exact repeated discard; no new writes
   }
   throw Error("Draft changed or discard receipt differs; reopen the current draft.");
  }
  if(!old||old.revision!==expectedDraftRevision||!siblingIds.has(old.id))
   throw Error("Draft changed; reopen the current draft.");
  assertDiscardLinkedInvoiceDraft(old,documents,invoices);
  for(const a of allocations)if(a.documentId===draftId)req(reservations.delete(a.id),()=>{});
  req(workspace.add(receipt,discardedKey(draftId)),()=>{});
  req(docs.delete(draftId),()=>done(true));
 });
}

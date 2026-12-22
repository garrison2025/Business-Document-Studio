// Experimental V7 transaction candidate; not wired to the application opener.
// No upgrade or database creation here. A future reviewed migration must install
// the new store/marker and prove backup + old-client exclusion before activation.
import {convertDocument,reviseDocument,assertDiscardLinkedInvoiceDraft,prepareIssue,archiveRevision} from "./documents.mjs";
import {createTrackedInvoice,voidTrackedInvoice,validateVoidInfo} from "./tracker.mjs";
import {reviewStableQuoteAllocation} from "./stable-quote-allocation-review.mjs";

const STORE="quoteAllocations";
const markerKey="splitAllocationGeneration";
const validId=v=>typeof v==="string"&&/^[a-zA-Z0-9_-]{1,100}$/.test(v);
const validRevision=v=>Number.isSafeInteger(v)&&v>=0;
const splitKey=(root,id)=>JSON.stringify([root,"invoice","split",id]);
const discardedKey=id=>"splitDiscardedDraft:"+id;
const ledgerMode="split-v1";
const normalized=v=>v.normalize("NFKC").toLowerCase();
function requireLedgerSchema(ledger,marker){
 if(marker?.ledgerMode!==ledgerMode)throw Error("Split ledger activation is not verified.");
 const check=(name,keyPath,unique)=>{
  const index=ledger.index(name);
  if(index.unique!==unique||index.multiEntry||JSON.stringify(index.keyPath)!==JSON.stringify(keyPath))
   throw Error("Incompatible split ledger indexes.");
 };
 check("sourceRoot","sourceRoot",false);
 check("sourceDocumentId","sourceDocumentId",true);
 check("businessNumber",["businessKey","numberKey"],true);
}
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
// Reconstruct only an in-memory draft view to verify the exact issued snapshot
// and its allocation amounts; never reopen or persist an issued document.
function issuedDraftView(record){
 if(!validRevision(record.revision)||record.revision<1||!validId(record.trackerId)||!record.splitIssuedAsOf)
  throw Error("Invalid split issued document evidence.");
 const {trackerId,splitIssuedAsOf,voidInfo,splitVoidAsOf,...rest}=record;
 return {...rest,status:"draft",revision:record.revision-1};
}
function verifyIssuedSplit(source,record,allocations,related,asOf){
 const matches=related.filter(r=>r.sourceDocumentId===record.id);
 if(matches.length!==1)throw Error("Split invoice must have exactly one linked ledger entry.");
 const r=matches[0],draft=issuedDraftView(record);
 if(Array.isArray(r.events)&&r.events.length)throw Error("Split invoice has transaction history; payment and credit workflows require verified support.");
 const prepared=prepareIssue(draft,draft.revision,draft.document);
 let canonical=createTrackedInvoice(prepared,r.id,record.splitIssuedAsOf);
 const isVoid=record.voidInfo!==undefined;
 if(isVoid){
  if(!record.splitVoidAsOf||record.splitVoidAsOf<record.splitIssuedAsOf||record.splitVoidAsOf>asOf)
   throw Error("Invalid split void confirmation date.");
  canonical=voidTrackedInvoice(canonical,0,record.voidInfo,record.splitVoidAsOf);
  if(canonical.voidInfo.date<record.splitIssuedAsOf||JSON.stringify(record.voidInfo)!==JSON.stringify(canonical.voidInfo))
   throw Error("Invalid split void evidence.");
 }else if(record.splitVoidAsOf!==undefined)throw Error("Unexpected split void confirmation.");
 const fields=["id","number","business","customer","currency","total","issueDate","dueDate","status","revision"];
 if(r.id!==record.trackerId||r.billingMode!==ledgerMode||r.sourceRoot!==source.rootId
    ||r.quoteId!==source.id||r.quoteRevision!==source.revision||r.businessKey!==normalized(canonical.business)
    ||r.numberKey!==normalized(canonical.number)||fields.some(k=>r[k]!==canonical[k])
    ||!Array.isArray(r.events)||r.events.length||record.splitIssuedAsOf>asOf
    ||JSON.stringify(r.voidInfo)!==JSON.stringify(canonical.voidInfo))
  throw Error("Issued split invoice and ledger evidence differ.");
 // Active issued rows retain capacity. A voided record is checked against
 // its original source allowance in isolation: released capacity may already
 // have been reused by other valid invoices. Never count it twice.
 const evidence=isVoid?allocations.filter(a=>a.documentId===record.id):allocations;
 const ownView=evidence.map(a=>a.documentId===record.id?{...a,state:"reserved"}:a);
 verifySavedReservation(source,draft,ownView,asOf);
 return r.id;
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
   requireLedgerSchema(ledger,marker);
   req(workspace.get(discardedKey(draftId)),tombstone=>
    req(docs.getAll(),documents=>req(ledger.getAll(),invoices=>req(reservations.getAll(),stored=>{
     const source=documents.find(r=>r.id===sourceId),old=documents.find(r=>r.id===draftId);
     if(!source||source.revision!==expectedQuoteRevision)throw Error("Quote changed; reopen the current quote.");
     const siblings=documents.filter(r=>r.rootId===source.rootId&&r.kind==="invoice");
     const siblingIds=new Set(siblings.map(r=>r.id));
     const related=invoices.filter(r=>r.sourceRoot===source.rootId||siblingIds.has(r.sourceDocumentId));
     if(related.some(r=>r.billingMode!==ledgerMode||!siblingIds.has(r.sourceDocumentId))
        ||siblings.some(r=>!["draft","issued"].includes(r.status)||r.sourceDocumentId!==source.id||r.workflowKey!==splitKey(source.rootId,r.id)))
      throw Error("Existing legacy or unsupported billing requires verified allocation migration.");
     if(stored.some(a=>siblingIds.has(a.documentId)&&a.quoteId!==source.id))
      throw Error("Reservation references a different quote.");
     const allocations=stored.filter(a=>a.quoteId===source.id).map(a=>{
      const owner=siblings.find(r=>r.id===a.documentId);
      if(!owner||a.state!==(owner.status==="issued"?(owner.voidInfo!==undefined?"released":"issued"):"reserved"))throw Error("Unsupported or orphaned reservation evidence.");
      return {...a,amountMinor:readAmount(a.amountMinor)};
     });
     const verifiedLedgerIds=new Set();
     for(const sibling of siblings){
      if(sibling.status==="issued")verifiedLedgerIds.add(verifyIssuedSplit(source,sibling,allocations,related,asOf));
      else{
       if(related.some(r=>r.sourceDocumentId===sibling.id))throw Error("Draft already has ledger evidence.");
       verifySavedReservation(source,sibling,allocations,asOf);
      }
     }
     if(related.some(r=>!verifiedLedgerIds.has(r.id)))throw Error("Unverified ledger evidence for split allocation.");
     if(tombstone!==undefined&&old)throw Error("Conflicting discarded draft evidence.");
     apply({source,old,tombstone,siblingIds,allocations,documents,invoices,verifiedLedgerIds,docs,ledger,reservations,workspace,req,done:v=>{result=v}});
    }))));
  });
 });
}
// New direct drafts and edits to candidate drafts are supported. Existing
// verified split-issued invoices continue to occupy allowance; legacy links, payments,
// refunds, paid voids and alternate paths remain blocked pending migration and backup.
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
 return withSplitSnapshot(db,args,({old,tombstone,siblingIds,allocations,documents,invoices,verifiedLedgerIds,docs,reservations,workspace,req,done})=>{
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
  // Previously verified sibling split invoices are permitted, not a ledger for this draft.
  if(old.status!=="draft")throw Error("Issued documents cannot be discarded.");
  assertDiscardLinkedInvoiceDraft(old,documents,invoices.filter(r=>!verifiedLedgerIds.has(r.id)));
  for(const a of allocations)if(a.documentId===draftId)req(reservations.delete(a.id),()=>{});
  req(workspace.add(receipt,discardedKey(draftId)),()=>{});
  req(docs.delete(draftId),()=>done(true));
 });
}


// Issue the exact saved revision, converting its existing reservations in place
// (stable allocation IDs) and creating a single ledger row. Repeating the exact
// confirmed operation after commit returns the immutable issued record.
export function issueSplitDraft(db,args){
 const {draftId,expectedDraftRevision,input,asOf,confirmed}=args;
 if(confirmed!==true||!validRevision(expectedDraftRevision))
  return Promise.reject(Error("Explicit confirmation and the saved draft revision are required."));
 return withSplitSnapshot(db,args,({source,old,tombstone,siblingIds,allocations,docs,ledger,reservations,req,done})=>{
  if(tombstone!==undefined||!old||!siblingIds.has(old.id))throw Error("Reopen the current split draft before issuing.");
  if(old.status==="issued"){
   if(old.voidInfo!==undefined)throw Error("This split invoice was voided and cannot be reissued.");
   const previous=issuedDraftView(old);
   if(previous.revision!==expectedDraftRevision||old.splitIssuedAsOf!==asOf)
    throw Error("This split invoice is already issued; the request differs.");
   prepareIssue(previous,expectedDraftRevision,input);
   done(old);return;
  }
  const prepared=prepareIssue(old,expectedDraftRevision,input);
  const row=createTrackedInvoice(prepared,crypto.randomUUID(),asOf);
  Object.assign(row,{businessKey:normalized(row.business),numberKey:normalized(row.number),
   sourceRoot:source.rootId,sourceDocumentId:old.id,billingMode:ledgerMode,quoteId:source.id,quoteRevision:source.revision});
  const issued={...old,status:"issued",revision:old.revision+1,trackerId:row.id,splitIssuedAsOf:asOf,history:archiveRevision(old)};
  // State conversion and doc+ledger update commit together; unique indexes
  // independently reject duplicate business/number or draft-linked ledger row.
  for(const a of allocations)if(a.documentId===draftId)
   req(reservations.put({...a,state:"issued",amountMinor:writeAmount(a.amountMinor)}),()=>{});
  req(docs.put(issued),()=>{});
  req(ledger.add(row),()=>done(issued));
 });
}

// Void an unpaid issued split invoice; preserve its number, original record,
// exact allocation rows, and ledger audit evidence. Only allocation state
// changes, so released minor units become available to other direct drafts.
export function voidSplitInvoice(db,args){
 const {draftId,expectedDraftRevision,expectedLedgerRevision,details,asOf,confirmed}=args;
 if(confirmed!==true||!validRevision(expectedDraftRevision)||!validRevision(expectedLedgerRevision))
  return Promise.reject(Error("Explicit confirmation and current invoice and ledger revisions are required."));
 return withSplitSnapshot(db,args,({old,tombstone,siblingIds,allocations,documents,invoices,verifiedLedgerIds,docs,ledger,reservations,req,done})=>{
  if(tombstone!==undefined||!old||!siblingIds.has(old.id)||old.status!=="issued"||old.revision!==expectedDraftRevision)
   throw Error("Reopen the current issued split invoice before voiding.");
  const row=invoices.find(r=>r.id===old.trackerId&&verifiedLedgerIds.has(r.id));
  if(!row||row.events.length)throw Error("Only a verified invoice without transaction history can be voided.");
  const evidence=validateVoidInfo(row,details,asOf);
  if(asOf<old.splitIssuedAsOf||evidence.date<old.splitIssuedAsOf)throw Error("Void date precedes split issue confirmation.");
  if(old.voidInfo!==undefined){
   if(row.revision!==expectedLedgerRevision+1||old.splitVoidAsOf!==asOf||JSON.stringify(old.voidInfo)!==JSON.stringify(evidence))
    throw Error("This invoice is already voided; the request differs.");
   done(old);return;
  }
  if(documents.some(r=>r.id!==old.id&&(r.sourceDocumentId===old.id||r.priorProgressId===old.id||r.workOrder?.invoiceId===old.id)))
   throw Error("A dependent document exists; resolve it before voiding.");
  if(invoices.some(r=>r.id!==row.id&&r.events?.some(e=>e.advanceDocumentId===old.id)))
   throw Error("A linked payment exists; resolve it before voiding.");
  const next=voidTrackedInvoice(row,expectedLedgerRevision,details,asOf);
  const voided={...old,voidInfo:next.voidInfo,splitVoidAsOf:asOf};
  for(const a of allocations)if(a.documentId===draftId)
   req(reservations.put({...a,state:"released",amountMinor:writeAmount(a.amountMinor)}),()=>{});
  req(docs.put(voided),()=>{});
  req(ledger.put(next),()=>done(voided));
 });
}

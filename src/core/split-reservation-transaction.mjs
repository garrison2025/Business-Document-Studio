// Experimental V7 transaction candidate; not wired to the application opener.
// No upgrade or database creation here. A future reviewed migration must install
// the new store/marker and prove backup + old-client exclusion before activation.
import {convertDocument,reviseDocument,assertDiscardLinkedInvoiceDraft,prepareIssue,archiveRevision} from "./documents.mjs";
import {createTrackedInvoice,voidTrackedInvoice,validateVoidInfo} from "./tracker.mjs";
import {reviewStableQuoteAllocation} from "./stable-quote-allocation-review.mjs";
import {cancellationReceipt,cancellationCapacity,assertCancellationAvailable,verifyCancellationReceipt} from "./quote-allocation-cancellation.mjs";

const STORE="quoteAllocations";
const markerKey="splitAllocationGeneration";
const validId=v=>typeof v==="string"&&/^[a-zA-Z0-9_-]{1,100}$/.test(v);
const validRevision=v=>Number.isSafeInteger(v)&&v>=0;
const splitKey=(root,id)=>JSON.stringify([root,"invoice","split",id]);
const discardedKey=id=>"splitDiscardedDraft:"+id;
const cancellationKey=id=>"splitCancellation:"+id;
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
// Receipts and rows are independently persisted and checked as a graph.
// Missing rows, foreign operations or duplicate/colliding identities fail closed.
function readCancellations(keys,values,source,stored,documents,asOf){
 if(keys.length!==values.length)throw Error("Cancellation receipt snapshot differs.");
 const receipts=new Map();
 for(let i=0;i<keys.length;i++){
  const k=keys[i],r=values[i];
  if(typeof k!=="string"||!k.startsWith("splitCancellation:"))continue;
  if(!r||!validId(r.operationId)||k!==cancellationKey(r.operationId)||r.scope!=="bds-split-cancel"
     ||!validId(r.quoteId)||receipts.has(r.operationId)||documents.some(d=>d.id===r.operationId))
   throw Error("Invalid cancellation receipt identity.");
  receipts.set(r.operationId,r);
  if(r.quoteId===source.id)verifyCancellationReceipt(source,r,stored.filter(a=>a.cancellationId===r.operationId),asOf);
 }
 for(const a of stored.filter(a=>a.quoteId===source.id&&a.state==="canceled")){
  if(!receipts.has(a.cancellationId)||receipts.get(a.cancellationId).quoteId!==source.id||a.documentId!==a.cancellationId)
   throw Error("Orphaned canceled allocation evidence.");
 }
 return receipts;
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
    req(workspace.getAllKeys(),workspaceKeys=>req(workspace.getAll(),workspaceValues=>
    req(docs.getAll(),documents=>req(ledger.getAll(),invoices=>req(reservations.getAll(),stored=>{
     const source=documents.find(r=>r.id===sourceId),old=documents.find(r=>r.id===draftId);
     if(!source||source.revision!==expectedQuoteRevision)throw Error("Quote changed; reopen the current quote.");
     const receipts=readCancellations(workspaceKeys,workspaceValues,source,stored,documents,asOf);
     const siblings=documents.filter(r=>r.rootId===source.rootId&&r.kind==="invoice");
     const siblingIds=new Set(siblings.map(r=>r.id));
     const related=invoices.filter(r=>r.sourceRoot===source.rootId||siblingIds.has(r.sourceDocumentId));
     if(related.some(r=>r.billingMode!==ledgerMode||!siblingIds.has(r.sourceDocumentId))
        ||siblings.some(r=>!["draft","issued"].includes(r.status)||r.sourceDocumentId!==source.id||r.workflowKey!==splitKey(source.rootId,r.id)))
      throw Error("Existing legacy or unsupported billing requires verified allocation migration.");
     if(stored.some(a=>siblingIds.has(a.documentId)&&a.quoteId!==source.id))
      throw Error("Reservation references a different quote.");
     const allocations=stored.filter(a=>a.quoteId===source.id).map(a=>{
      if(a.state==="canceled"){
       if(!receipts.has(a.cancellationId)||a.documentId!==a.cancellationId)throw Error("Orphaned canceled allocation evidence.");
      }else{
       const owner=siblings.find(r=>r.id===a.documentId);
       if(!owner||a.cancellationId!==undefined||a.state!==(owner.status==="issued"?(owner.voidInfo!==undefined?"released":"issued"):"reserved"))throw Error("Unsupported or orphaned reservation evidence.");
      }
      return {...a,amountMinor:readAmount(a.amountMinor)};
     });
     // Includes canceled rows even if there are no open or issued invoices.
     cancellationCapacity(source,allocations,asOf);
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
     apply({source,old,tombstone,cancelReceipt:receipts.get(draftId),siblingIds,allocations,documents,invoices,verifiedLedgerIds,docs,ledger,reservations,workspace,req,done:v=>{result=v}});
    }))))));
  });
 });
}
// New direct drafts and edits to candidate drafts are supported. Existing
// verified split-issued invoices continue to occupy allowance; legacy links, payments,
// refunds, paid voids and alternate paths remain blocked pending migration and backup.
export function reserveSplitDraft(db,args){
 const {draftId,expectedDraftRevision,input,asOf,quoteReview}=args;
 return withSplitSnapshot(db,args,({source,old,tombstone,cancelReceipt,siblingIds,allocations,docs,reservations,req,done})=>{
  if(cancelReceipt!==undefined)throw Error("This identifier belongs to a cancellation operation.");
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


// Cancel only still-unallocated amounts. Explicit source-bound receipt and
// cancellation allocations commit atomically, not as invoice or cash records.
export function cancelSplitAllowance(db,args){
 const {operationId,confirmed,asOf}=args;
 if(confirmed!==true||!validId(operationId))
  return Promise.reject(Error("Explicit cancellation confirmation and operation ID are required."));
 return withSplitSnapshot(db,{...args,draftId:operationId,expectedDraftRevision:null},({source,old,tombstone,cancelReceipt,allocations,reservations,workspace,req,done})=>{
  if(old||tombstone!==undefined)throw Error("Cancellation identifier belongs to a current or discarded draft.");
  const receipt=cancellationReceipt(source,args);
  if(cancelReceipt!==undefined){
   if(JSON.stringify(cancelReceipt)!==JSON.stringify(receipt))throw Error("Cancellation already exists; the request differs.");
   done(cancelReceipt);return;
  }
  assertCancellationAvailable(source,allocations,receipt,asOf);
  for(const row of receipt.requests){
   req(reservations.add({id:crypto.randomUUID(),quoteId:source.id,quoteRevision:source.revision,
    documentId:operationId,cancellationId:operationId,currency:receipt.currency,state:"canceled",...row}),()=>{});
  }
  req(workspace.add(receipt,cancellationKey(operationId)),()=>done(receipt));
 });
}

// V7 split evidence archive preflight only. No storage, export UI, migration,
// import or activation. Reject legacy archives rather than infer allocations.
// This is a deliberately restricted direct-quote graph, not a full workspace.
export function parseSplitEvidenceArchive(raw){
 if(typeof raw!=="string"||raw.length>8*1024*1024)throw Error("Invalid or oversized split evidence archive.");
 const a=JSON.parse(raw);
 const fields=["type","version","asOf","documents","invoices","allocations","cancellations","discards"];
 if(!a||typeof a!=="object"||Array.isArray(a)||Object.keys(a).length!==fields.length||
    fields.some(k=>!Object.hasOwn(a,k))||a.type!=="bds-split-evidence"||a.version!==7)
  throw Error("A version 7 split evidence archive is required.");
 for(const k of fields.slice(3)){
  const max=k==="allocations"?50000:1000;
  if(!Array.isArray(a[k])||a[k].length>max)throw Error("Invalid or oversized split archive collection.");
 }
 const unique=(rows,key,label)=>{
  const seen=new Set();
  for(const row of rows){
   const v=row&&row[key];
   if(!validId(v)||seen.has(v))throw Error("Invalid or duplicate "+label+".");
   seen.add(v);
  }
  return seen;
 };
 const ids=unique(a.documents,"id","document ID");
 unique(a.invoices,"id","ledger ID");unique(a.allocations,"id","allocation ID");
 const cancellationIds=unique(a.cancellations,"operationId","cancellation ID");
 unique(a.discards,"draftId","discard ID");
 const sources=a.documents.filter(d=>d.kind==="quote");
 const sourceIds=new Set(sources.map(d=>d.id)),roots=new Set();
 // A source is an exact accepted quote, never a reconstructed allowance.
 for(const q of sources){
  if(!validId(q.rootId)||roots.has(q.rootId))throw Error("Ambiguous split source root.");
  roots.add(q.rootId);cancellationCapacity(q,[],a.asOf);
 }
 // Validate the date even for an empty archive (no source to validate it).
 if(!sources.length)throw Error("Split evidence archive must contain an accepted quote.");
 for(const d of a.documents.filter(d=>d.kind!=="quote")){
  const s=sources.find(q=>q.id===d.sourceDocumentId);
  if(!s||d.kind!=="invoice"||!["draft","issued"].includes(d.status)||d.rootId!==s.rootId||
     d.workflowKey!==splitKey(s.rootId,d.id))throw Error("Unsupported or unlinked split document.");
 }
 for(const x of a.allocations)if(!sourceIds.has(x.quoteId))throw Error("Allocation has no archived source.");
 for(const x of a.cancellations){
  if(!sourceIds.has(x.quoteId)||ids.has(x.operationId))throw Error("Invalid cancellation identity in archive.");
 }
 for(const x of a.discards){
  const s=sources.find(q=>q.id===x.quoteId);
  if(!s||x.scope!=="bds-split-discard"||x.quoteRevision!==s.revision||!validRevision(x.draftRevision)||
     ids.has(x.draftId)||cancellationIds.has(x.draftId)||
     a.allocations.some(y=>y.documentId===x.draftId)||a.invoices.some(y=>y.sourceDocumentId===x.draftId))
   throw Error("Invalid discarded draft evidence in archive.");
 }
 const matched=new Set(),numbers=new Set();
 for(const source of sources){
  const siblings=a.documents.filter(d=>d.kind==="invoice"&&d.sourceDocumentId===source.id);
  const siblingIds=new Set(siblings.map(d=>d.id));
  const related=a.invoices.filter(r=>r.sourceRoot===source.rootId||siblingIds.has(r.sourceDocumentId));
  const receiptKeys=a.cancellations.map(r=>cancellationKey(r.operationId));
  const receipts=readCancellations(receiptKeys,a.cancellations,source,a.allocations,a.documents,a.asOf);
  const allocations=a.allocations.filter(r=>r.quoteId===source.id).map(r=>{
   if(r.state==="canceled"){
    if(!receipts.has(r.cancellationId)||r.documentId!==r.cancellationId)throw Error("Orphaned canceled allocation evidence.");
   }else{
    const owner=siblings.find(d=>d.id===r.documentId);
    if(!owner||r.cancellationId!==undefined||r.state!==(owner.status==="issued"?(owner.voidInfo!==undefined?"released":"issued"):"reserved"))
     throw Error("Unsupported or orphaned reservation evidence.");
   }
   return {...r,amountMinor:readAmount(r.amountMinor)};
  });
  cancellationCapacity(source,allocations,a.asOf);
  for(const d of siblings){
   if(d.status==="issued"){
    const id=verifyIssuedSplit(source,d,allocations,related,a.asOf);
    if(matched.has(id))throw Error("Duplicate split ledger link.");
    matched.add(id);
    const row=related.find(r=>r.id===id),number=JSON.stringify([row.businessKey,row.numberKey]);
    if(numbers.has(number))throw Error("Duplicate split invoice number.");
    numbers.add(number);
   }else{
    if(related.some(r=>r.sourceDocumentId===d.id))throw Error("Draft already has ledger evidence.");
    verifySavedReservation(source,d,allocations,a.asOf);
   }
  }
 }
 if(matched.size!==a.invoices.length)throw Error("Unverified ledger evidence in split archive.");
 return a;
}

// A split-only evidence export must observe all four stores in one readonly
// transaction. Do not export a partial view of a real/mixed workspace. The
// returned JSON is structural evidence, not a full workspace backup.
export function readSplitEvidenceArchive(db,{asOf}={}){
 const names=["documents","invoices",STORE,"workspace"];
 if(db?.version!==7||!db.objectStoreNames||db.objectStoreNames.length!==names.length||
    names.some(name=>!db.objectStoreNames.contains(name)))
  return Promise.reject(Error("A compatible isolated split evidence workspace is required."));
 return new Promise((resolve,reject)=>{
  let t,error;
  try{t=db.transaction(names,"readonly")}catch(e){reject(e);return}
  const snapshot={type:"bds-split-evidence",version:7,asOf,documents:[],
   invoices:[],allocations:[],cancellations:[],discards:[]};
  let keys,values;
  const fail=e=>{if(error)return;error=e||Error("Split evidence read failed.");try{t.abort()}catch{reject(error)}};
  const req=(r,fn)=>{r.onsuccess=()=>{try{fn(r.result)}catch(e){fail(e)}};r.onerror=()=>fail(r.error)};
  t.onabort=()=>reject(error||t.error||Error("Split evidence read aborted."));
  t.oncomplete=()=>{
   try{
    if(error)throw error;
    if(!Array.isArray(keys)||!Array.isArray(values)||keys.length!==values.length||keys.length>2001||
      snapshot.documents.length>1000||snapshot.invoices.length>1000||snapshot.allocations.length>50000)
     throw Error("Incomplete or oversized workspace evidence read.");
    for(let i=0;i<keys.length;i++){
     const k=keys[i],v=values[i];
     if(k===markerKey)continue;
     if(typeof k==="string"&&k.startsWith("splitCancellation:")&&v?.scope==="bds-split-cancel"&&validId(v.operationId)&&k===cancellationKey(v.operationId))
      snapshot.cancellations.push(v);
     else if(typeof k==="string"&&k.startsWith("splitDiscardedDraft:")&&v?.scope==="bds-split-discard"&&validId(v.draftId)&&k===discardedKey(v.draftId))
      snapshot.discards.push(v);
     else throw Error("Unsupported workspace evidence; a full workspace backup is required.");
    }
    // JSON must not silently coerce nonfinite numbers, binary data, dates,
    // undefined or other storage values. Check before serialization.
    const seen=new Set();
    function assertJson(v,depth=0){
     if(depth>100)throw Error("Split evidence nesting is too deep.");
     if(v===null||typeof v==="string"||typeof v==="boolean")return;
     if(typeof v==="number"&&Number.isFinite(v)&&!Object.is(v,-0))return;
     if(typeof v!=="object"||seen.has(v)||
       !(Array.isArray(v)||Object.getPrototypeOf(v)===Object.prototype))
      throw Error("Split evidence contains unsupported JSON data.");
     seen.add(v);
     if(Array.isArray(v)&&Object.keys(v).length!==v.length)throw Error("Split evidence contains sparse or extended arrays.");
     for(const key of Object.keys(v))assertJson(v[key],depth+1);
     seen.delete(v);
    }
    assertJson(snapshot);
    const raw=JSON.stringify(snapshot);
    parseSplitEvidenceArchive(raw);
    resolve(raw);
   }catch(e){reject(e)}
  };
  try{
   const docs=t.objectStore("documents"),ledger=t.objectStore("invoices"),reservations=t.objectStore(STORE),workspace=t.objectStore("workspace");
   req(workspace.get(markerKey),marker=>{
    if(marker?.generation!==7||marker?.scope!=="bds-split-allocation"||Object.keys(marker).length!==3)
     throw Error("Split allocation activation is not verified.");
    requireLedgerSchema(ledger,marker);
   });
   // Queue all reads synchronously: no await or second transaction can
   // allow a writer to interleave document, ledger and receipt snapshots.
   // Fetch one above each bound; refuse rather than silently truncate.
   req(docs.getAll(undefined,1001),r=>snapshot.documents=r);
   req(ledger.getAll(undefined,1001),r=>snapshot.invoices=r);
   req(reservations.getAll(undefined,50001),r=>snapshot.allocations=r);
   req(workspace.getAllKeys(undefined,2002),r=>keys=r);
   req(workspace.getAll(undefined,2002),r=>values=r);
  }catch(e){fail(e)}
 });
}

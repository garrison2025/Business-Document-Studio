// Read-only legacy recovery evidence audit. No IndexedDB opening, writes,
// schema upgrade, allocation inference or permission to migrate. A future
// migration must retain the full original graph and compare its readback.
import {validateR51RecoverySnapshot,formatR51RecoverySnapshot,R51_STORE_NAMES} from "./r51-recovery.mjs";
import {trackerSummary,receiptFor,creditFor} from "./tracker.mjs";
import {projectLedger} from "./ledger.mjs";
import {parseBrands,checkBrandPixels} from "./company-brand-profiles.mjs";
import {parseDocumentBackup,assertDocumentBackupSize} from "./document-backup.mjs";
const compare=(a,b)=>a<b?-1:a>b?1:0;
const eventKinds=["payment","refund","credit","credit-reversal"];
// Input has already passed the original recovery validator (bounded JSON,
// supported object keys/depth). Normalize object insertion order only;
// array order, scalar values, record identities and event history stay exact.
function canonical(v){
 if(Array.isArray(v))return v.map(canonical);
 if(v!==null&&typeof v==="object")return Object.fromEntries(Object.keys(v).sort(compare).map(k=>[k,canonical(v[k])]));
 return v;
}
const exact=(a,b)=>JSON.stringify(canonical(a))===JSON.stringify(canonical(b));
const ordered=pairs=>[...pairs].sort((a,b)=>compare(a[0],b[0]));
async function verified(raw,asOf){
 const proof=await validateR51RecoverySnapshot(raw,asOf);
 const envelope=JSON.parse(raw);
 // The predecessor validator checks PNG containers, but not decoded scanlines.
 // Migration must fail closed on damaged pixels, including historical artwork.
 // Deduplicate exact bytes across archives; verify serially before any write.
 const logos=new Set();
 function collect(archive){
  const add=d=>{if(d?.logo!==undefined)logos.add(d.logo)};
  add(archive.quickDraft);
  for(const r of archive.documents){add(r.document);for(const v of r.history||[])add(v.document)}
 }
 collect(parseDocumentBackup(proof.mainBackup,asOf));
 const workspace=new Map(envelope.stores.workspace);
 if(workspace.has("preImport"))collect(parseDocumentBackup(workspace.get("preImport"),asOf));
 for(const key of ["companyBrandProfiles","companyBrandProfilesBeforeImport"])
  if(workspace.has(key))for(const p of parseBrands(workspace.get(key)))logos.add(p.logo);
 for(const logo of logos)await checkBrandPixels(logo);
 return {proof,envelope};
}
function baseline(envelope,asOf){
 const stores=envelope.stores;
 const invoices=ordered(stores.invoices).map(([,r])=>r),documents=ordered(stores.documents).map(([,r])=>r);
 const currencies=new Map();
 const group=currency=>{
  if(!currencies.has(currency))currencies.set(currency,{currency,issued:0,void:0,receipts:0,credits:0,refunds:0,creditReversals:0,draftDeposits:0,issuedDeposits:0});
  return currencies.get(currency);
 };
 const ledgerReadback=invoices.map(r=>{
  const g=group(r.currency);g[r.status==="void"?"void":"issued"]++;
  const projection=projectLedger(r,r.events,asOf),receipts=[],credits=[];
  for(const e of r.events){
   if(e.kind==="payment"){g.receipts++;receipts.push(receiptFor(r,e.id,asOf))}
   if(e.kind==="credit"){g.credits++;credits.push(creditFor(r,e.id,asOf))}
   if(e.kind==="refund")g.refunds++;
   if(e.kind==="credit-reversal")g.creditReversals++;
  }
  return {id:r.id,currency:r.currency,status:r.status,projection,receipts,credits};
 });
 // Deposits on drafts are not issued ledger payments; do not double-count
 // a deposit already represented as an event of an issued invoice.
 const deposits=documents.filter(d=>d.advancePayment!==undefined).map(d=>{
  const p=d.advancePayment,g=group(p.currency);g[d.status==="issued"?"issuedDeposits":"draftDeposits"]++;
  return {documentId:d.id,status:d.status,paymentId:p.id,currency:p.currency,amount:p.amount};
 });
 const events=Object.fromEntries(eventKinds.map(kind=>[kind,invoices.reduce((n,r)=>n+r.events.filter(e=>e.kind===kind).length,0)]));
 return {generation:envelope.generation,captureDate:envelope.date,asOf,
  storeCounts:Object.fromEntries(R51_STORE_NAMES.map(n=>[n,stores[n].length])),
  financialSummary:trackerSummary(invoices,asOf),currencyCounts:[...currencies.values()].sort((a,b)=>compare(a.currency,b.currency)),
  events,ledgerReadback,deposits};
}
export async function auditLegacyRecoveryForMigration(raw,asOf){
 const {envelope}=await verified(raw,asOf);
 return baseline(envelope,asOf);
}
// Verify two complete legacy-format evidence snapshots at one business date.
// Permitted differences: capture date, record order and object property order.
// This is deliberately NOT a V7 archive validator or a conversion function;
// a later V7 migration must export a verified legacy-preservation view.
export async function compareLegacyRecoveryReadback(beforeRaw,readbackRaw,asOf){
 const {envelope:before}=await verified(beforeRaw,asOf);
 const {envelope:after}=await verified(readbackRaw,asOf);
 if(before.generation!==after.generation)throw Error("Legacy readback generation differs; no migration approval.");
 for(const name of R51_STORE_NAMES){
  const a=ordered(before.stores[name]),b=ordered(after.stores[name]);
  if(a.length!==b.length)throw Error("Legacy readback record count differs in "+name+".");
  for(let i=0;i<a.length;i++){
   if(!exact(a[i],b[i]))throw Error("Legacy readback record differs in "+name+"; index "+i+".");
  }
 }
 const a=baseline(before,asOf),b=baseline(after,asOf);
 const {captureDate:ignoreA,...left}=a,{captureDate:ignoreB,...right}=b;
 if(!exact(left,right))throw Error("Legacy financial reconciliation differs.");
 return {legacyEvidencePreserved:true,baseline:a,readback:b};
}


// Readback proof for a PRE-activation synthetic V7 database only. No database
// creation, migration, allocation inference or authorization to activate.
// The original five stores must be unchanged, the new allocation store empty.
// Read every record under one readonly transaction, then validate the complete
// legacy-format view after native commit. Never filter unknown workspace keys.
const preservationStores=[...R51_STORE_NAMES,"quoteAllocations"];
const preservationPrefix=/^bds-split-preservation-fixture-[a-zA-Z0-9_-]{1,100}$/;
const primaryKeys={documents:"id",invoices:"id",operations:"id",entries:"key",workspace:null,quoteAllocations:"id"};
function readInactivePreservationStores(db){
 if(db?.version!==7||!preservationPrefix.test(db.name)||db.objectStoreNames?.length!==preservationStores.length||
    !preservationStores.every(n=>db.objectStoreNames.contains(n)))
  return Promise.reject(Error("An isolated pre-activation V7 preservation fixture is required."));
 return new Promise((resolve,reject)=>{
  let tx,error,bytes=0;
  const stores=Object.fromEntries(R51_STORE_NAMES.map(n=>[n,[]]));
  const complete=new Set(),encoder=new TextEncoder();
  try{tx=db.transaction(preservationStores,"readonly")}catch(e){reject(e);return}
  const fail=e=>{if(error)return;error=e;try{tx.abort()}catch{reject(error)}};
  tx.onabort=()=>reject(error||tx.error||Error("Preservation snapshot aborted."));
  tx.oncomplete=()=>complete.size===preservationStores.length&&!error?resolve(stores):reject(error||Error("Incomplete preservation snapshot."));
  try{
   for(const name of preservationStores){
    const s=tx.objectStore(name);
    if(s.keyPath!==primaryKeys[name]||s.autoIncrement!==false)throw Error("Unexpected preservation store identity.");
    const req=s.openCursor();
    req.onerror=()=>fail(req.error||Error("Preservation cursor failed."));
    req.onsuccess=()=>{
     if(error)return;
     try{
      const cursor=req.result;
      if(!cursor){complete.add(name);return}
      if(name==="quoteAllocations")throw Error("Pre-activation allocations must be empty.");
      const rows=stores[name];
      if(rows.length>=10000)throw Error("Preservation snapshot collection limit exceeded.");
      // This is a size estimate only. The strict serializer below must
      // reject non-JSON structured clone values before reconciliation.
      const pair=[cursor.primaryKey,cursor.value];
      const size=encoder.encode(JSON.stringify(pair)).byteLength;
      bytes+=size;assertDocumentBackupSize(bytes);
      rows.push(pair);cursor.continue();
     }catch(e){fail(e)}
    };
   }
  }catch(e){fail(e)}
 });
}
export async function verifyInactiveV7LegacyReadback(db,beforeRaw,asOf){
 const {envelope}=await verified(beforeRaw,asOf);
 const stores=await readInactivePreservationStores(db);
 const readbackRaw=formatR51RecoverySnapshot({generation:envelope.generation,date:asOf,stores});
 return compareLegacyRecoveryReadback(beforeRaw,readbackRaw,asOf);
}

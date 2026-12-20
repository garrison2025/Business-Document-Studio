// Paired backup validation. No database reads or writes here.
import {parseDocumentBackup,mergeDocumentBackup} from "./document-backup.mjs";
import {checkArchive} from "./sealed-note-archive.mjs";
import {isCleaningLinkedQuote} from "./industry-config.mjs";
const enc=new TextEncoder();
const canonical=v=>Array.isArray(v)?"["+v.map(canonical).join(",")+"]":v&&typeof v==="object"?"{"+Object.keys(v).sort().map(k=>JSON.stringify(k)+":"+canonical(v[k])).join(",")+"}":JSON.stringify(v);
const hex=async(v)=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",enc.encode(JSON.stringify(v)))),n=>n.toString(16).padStart(2,"0")).join("");
async function pair(backupV3,memoArchive,date){
 if(typeof backupV3!=="string"||enc.encode(backupV3).byteLength>10*1024*1024||
    typeof memoArchive!=="string"||enc.encode(memoArchive).byteLength>2*1024*1024)throw Error("Two matched files required within separate file limits.");
 let v,notes;
 try{v=JSON.parse(backupV3);notes=JSON.parse(memoArchive)}catch{throw Error("Invalid paired JSON files.")}
 const newer=v?.schemaVersion===5&&Array.isArray(v.documents)&&v.documents.some(r=>isCleaningLinkedQuote(r.industryInput));
 if(v?.schemaVersion!==3&&!newer)throw Error("Choose the separately prepared workspace backup for this memo.");
 const backup=parseDocumentBackup(backupV3,date),original=notes?.original;
 if(typeof original?.id!=="string"||typeof original?.trackerId!=="string")throw Error("Choose the separate review-only memo archive.");
 const source=backup.documents.find(d=>d.id===original.id),ledger=backup.invoices.find(t=>t.id===original.trackerId);
 if(!source||!ledger)throw Error("The pair is missing its issued original or linked tracker.");
 // Keep the ordinary estimate/quote ancestry intact; reject specialized conversions.
 for(let cursor=source;cursor.sourceDocumentId!==null;){
  const prior=backup.documents.find(r=>r.id===cursor.sourceDocumentId);
  if(!prior||prior.rootId!==source.rootId||prior.revision<cursor.sourceRevision||
     !["estimate","quote"].includes(prior.kind)||prior.workOrder||prior.industryInput)
   throw Error("The linked source document cannot be verified.");
  cursor=prior;
 }
 const checked=await checkArchive(memoArchive,{source,ledger,date});
 const checkpoint=await hex(["bds-memo-pair/1",await hex([newer?"workspace-release-r51":"workspace-v3",backupV3]),checked.head,source.id,ledger.id]);
 return {backup,source,ledger,checkpoint};
}
// Capture from a known-good pair; never auto-trust a checkpoint from supplied files.
export async function captureTrustedCheckpoint({backupV3,memoArchive},date){return(await pair(backupV3,memoArchive,date)).checkpoint}
export async function planMemoRestore({backupV3,memoArchive,previousCheckpoint,date,currentV3,existingHead}){
 if(typeof previousCheckpoint!=="string"||!(/^[a-f0-9]{64}$/).test(previousCheckpoint))throw Error("A separately trusted pair checkpoint is required.");
 const p=await pair(backupV3,memoArchive,date);
 if(p.checkpoint!==previousCheckpoint)throw Error("The files no longer match the trusted pair.");
 const current=parseDocumentBackup(currentV3,date);
 const source=current.documents.find(d=>d.id===p.source.id),ledger=current.invoices.find(t=>t.id===p.ledger.id);
 let original,tracker,kind,plannedWorkspace;
 if(source||ledger||existingHead!==undefined){
  if(!source||!ledger)throw Error("Partial destination pair; conflicts are not repaired automatically.");
  if(canonical(p.source)!==canonical(source))throw Error("Destination original differs; never overwrite it.");
  // Every ancestor is compared, not only the final invoice with its stable link ID.
  for(let cursor=source;cursor.sourceDocumentId!==null;){
   const expected=p.backup.documents.find(d=>d.id===cursor.sourceDocumentId);
   const actual=current.documents.find(d=>d.id===cursor.sourceDocumentId);
   if(!expected||!actual||canonical(expected)!==canonical(actual))throw Error("Linked parent differs; no memo is staged.");
   cursor=actual;
  }
  const fixed=t=>{const {events,revision,...rest}=t;return rest};
  if(canonical(fixed(p.ledger))!==canonical(fixed(ledger))||ledger.events.length<p.ledger.events.length||
     canonical(ledger.events.slice(0,p.ledger.events.length))!==canonical(p.ledger.events))
   throw Error("Destination ledger conflicts; no memo is staged.");
  original=source;tracker=ledger;kind="memo-only";
 }else{
  plannedWorkspace=mergeDocumentBackup(current.documents,current.invoices,p.backup,current.operations,date,
    {library:current.library,quickDraft:current.quickDraft});
  original=p.source;tracker=p.ledger;kind="normal-original-copy-plus-memo";
 }
 const v=await checkArchive(memoArchive,{source:original,ledger:tracker,date,trustedHead:existingHead});
 return {kind,original:original.id,tracker:tracker.id,memoHead:v.head,reviewNotes:v.a.entries.length,
  createdIssuedSnapshotsFromLegacy:0,ledgerEdits:0,plannedWorkspace};
}

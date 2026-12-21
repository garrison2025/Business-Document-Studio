// Local review-note archive for issued originals; not an official document.
// Seals are consistency checks, not signatures or evidence of issuing a document.
import {cleanDocument} from "./documents.mjs";
import {parseDocumentBackup} from "./document-backup.mjs";
import {checkCorrection, correctionContext} from "./correction-draft.mjs";

const format = "bds-issued-source-note-archive/1";
const policy = "offline-review-not-issued";
const hardLimit = {entries:32, bytes:2*1024*1024};
const encode = new TextEncoder(), bytes = s => encode.encode(s).byteLength;
const sealed = x => typeof x==="string" && /^[a-f0-9]{64}$/.test(x);
function spec(input={}){
 const rules={...hardLimit,...input};
 if(!Number.isSafeInteger(rules.entries)||rules.entries<0||rules.entries>hardLimit.entries||
    !Number.isSafeInteger(rules.bytes)||rules.bytes<1||rules.bytes>hardLimit.bytes)throw Error("Invalid archive limits.");
 return rules;
}
function canonical(x){
 if(Array.isArray(x))return "["+x.map(canonical).join(",")+"]";
 if(x&&typeof x==="object")return "{"+Object.keys(x).sort().map(k=>JSON.stringify(k)+":"+canonical(x[k])).join(",")+"}";
 return JSON.stringify(x);
}
async function seal(domain,data){
 const digest=await crypto.subtle.digest("SHA-256",encode.encode(canonical([format,domain,data])));
 return Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,"0")).join("");
}
function pick(x,keys){return Object.fromEntries(keys.map(k=>[k,x[k]]))}
function strictly(x,keys){
 return x!==null&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
}
const revisionFields=["sequence","previous","ledgerCount","ledgerSeal","snapshot","seal"];
const header=["format","policy","original","originalSeal","entries"];
function limited(a,rules){
 const raw=JSON.stringify(a);
 if(a.entries.length>rules.entries||bytes(raw)>rules.bytes)throw Error("Archive capacity exceeded. No snapshot can be appended; keep your existing archive.");
 return raw;
}
async function bound(source,ledger,date){
 const c=await correctionContext(source,source,ledger,date);
 const {id,rootId,revision,trackerId}=source,d=cleanDocument(source.document);
 const original={id,rootId,revision,trackerId,sourceHash:c.originalHash,snapshot:d};
 return {original,originalSeal:await seal("original",original),ctx:c};
}
export async function openArchive(source,ledger,date,limits){
 const {original,originalSeal}=await bound(source,ledger,date);
 const a={format,policy,original,originalSeal,entries:[]};
 return {raw:limited(a,spec(limits)),head:originalSeal};
}
export async function checkArchive(raw,{source,ledger,date,limits,trustedHead}){
 const rules=spec(limits), invalid="Invalid issued-source note archive.";
 if(typeof raw!=="string"||bytes(raw)>rules.bytes)throw Error("Archive file exceeds the byte limit.");
 let a;try{a=JSON.parse(raw)}catch{throw Error(invalid)}
 if(!strictly(a,header)||a.format!==format||a.policy!==policy||!Array.isArray(a.entries)||a.entries.length>rules.entries)throw Error(invalid);
 const b=await bound(source,ledger,date);
 if(canonical(a.original)!==canonical(b.original)||a.originalSeal!==b.originalSeal)throw Error("Archive does not match this issued source and its ledger.");
 const seals=[b.originalSeal], notes=a.original.snapshot.notes;
 let previous=b.originalSeal,lastNote=notes,count=0;
 for(let i=0;i<a.entries.length;i++){
  const row=a.entries[i];
  if(!strictly(row,revisionFields)||row.sequence!==i+1||row.previous!==previous||
     !Number.isSafeInteger(row.ledgerCount)||row.ledgerCount<count||row.ledgerCount>ledger.events.length||!sealed(row.seal)||!sealed(row.ledgerSeal))
   throw Error("Archive entry is duplicate, out of order, or references unavailable tracker activity.");
  const note=row.snapshot?.notes;
  if(typeof note!=="string"||!note.trim()||note.length>5000||/[\u0000-\u0008\u000b-\u001f\u007f]/.test(note)||note.trim()===lastNote.trim()||
      canonical(row.snapshot)!==canonical({...b.original.snapshot,notes:note}))throw Error("Archive snapshot changed fields other than notes, is empty, or is duplicate.");
  if(await seal("ledger-prefix",ledger.events.slice(0,row.ledgerCount))!==row.ledgerSeal)throw Error("Recorded tracker activity no longer matches. Keep both original backups.");
  if(await seal("entry",pick(row,revisionFields.slice(0,-1)))!==row.seal)throw Error("Archive seal mismatch.");
  previous=row.seal;count=row.ledgerCount;lastNote=note;seals.push(previous);
 }
 if(trustedHead!==undefined&&(!sealed(trustedHead)||!seals.includes(trustedHead)))
  throw Error("Archive is truncated or diverges from your verified checkpoint. Nothing to restore.");
 return {a,head:previous,lastNote,ctx:b.ctx};
}
export async function appendSnapshot(raw,{source,ledger,date,limits,proposal,expectedHead}){
 if(!sealed(expectedHead))throw Error("Require the expected current archive head.");
 const verified=await checkArchive(raw,{source,ledger,date,limits,trustedHead:expectedHead});
 if(verified.head!==expectedHead)throw Error("Archive changed; reopen it before appending.");
 const draft=checkCorrection(verified.ctx,proposal);
 if(draft.ledgerChanged)throw Error("Tracker changed since the proposal was prepared. Review its latest activity first.");
 if(draft.note.trim()===verified.lastNote.trim())throw Error("The latest archived note already matches this proposal.");
 const snapshot={...verified.a.original.snapshot,notes:draft.note};
 const entry={
  sequence:verified.a.entries.length+1,previous:verified.head,ledgerCount:ledger.events.length,
  ledgerSeal:await seal("ledger-prefix",ledger.events),snapshot
 };
 const next={...entry,seal:await seal("entry",entry)};
 return {raw:limited({...verified.a,entries:[...verified.a.entries,next]},spec(limits)),head:next.seal};
}
export function inspectLegacyV3(raw,date){
 let data;try{
  if(typeof raw!=="string"||bytes(raw)>10*1024*1024)throw Error("Legacy file size");
  const declared=JSON.parse(raw);if(declared?.schemaVersion!==3)throw Error("Not v3");
  data=parseDocumentBackup(raw,date);
 }catch{throw Error("Choose a valid version 3 legacy workspace backup.");}
 const revisions=data.documents.flatMap(row=>(row.history??[]).map(h=>({
  classification:"legacy-history-not-issued-proof",id:row.id,revision:h.revision
 })));
 return {kind:"legacy-read-only",archivedIssuedSnapshots:0,historicalVersions:revisions};
}

import {replacementLink,protectReplacementNumbers} from "./formal-replacement.mjs";
import {createTrackedInvoice,addTrackedEvent,voidTrackedInvoice} from "./tracker.mjs";
export const trackerBackupCompatibility=2;
const MAX_BYTES=10*1024*1024;
function keys(r){return {businessKey:r.business.normalize("NFKC").toLowerCase(),numberKey:r.number.normalize("NFKC").toLowerCase()}}
function id(v){if(typeof v!=="string"||!/^[a-zA-Z0-9_-]{1,100}$/.test(v))throw Error("Invalid backup ID");return v}
function strictObject(value){if(!value||typeof value!=="object"||Array.isArray(value))throw Error("Invalid backup object");for(const k of Object.keys(value))if(["__proto__","constructor","prototype"].includes(k))throw Error("Unsafe backup key");return value}
function parseBackup(raw,asOf,{allowFormalReplacement=false,linkedDocuments=null}={}){
 if(typeof raw!=="string"||new TextEncoder().encode(raw).byteLength>MAX_BYTES)throw Error("Backup exceeds 10 MB");
 const data=strictObject(JSON.parse(raw));if(data.schemaVersion!==1||!Array.isArray(data.invoices)||data.invoices.length>5000)throw Error("Unsupported backup version or record count");
 const ids=new Set(),numbers=new Set(),eventIds=new Set(),roots=new Set();let count=0;
 return data.invoices.map(source=>{
  const v=strictObject(source);if(!["issued","void"].includes(v.status)||!Array.isArray(v.events)||v.events.length>10000||v.revision!==v.events.length+(v.status==="void"?1:0)||v.status==="void"&&v.events.length||v.status==="issued"&&v.voidInfo!==undefined)throw Error("Invalid invoice state or revision");
  let r=createTrackedInvoice({...v,kind:"invoice",confirmed:true},id(v.id),asOf);
  if(v.sourceRoot!==undefined||v.sourceDocumentId!==undefined){r.sourceRoot=id(v.sourceRoot);r.sourceDocumentId=id(v.sourceDocumentId);if(roots.has(r.sourceRoot))throw Error("Duplicate source workflow in backup");roots.add(r.sourceRoot)}
  const k=keys(r),compound=JSON.stringify([k.businessKey,k.numberKey]);
  if(ids.has(r.id)||numbers.has(compound))throw Error("Duplicate invoice in backup");ids.add(r.id);numbers.add(compound);
  for(const input of v.events){const e=strictObject(input);if(++count>50000)throw Error("Too many ledger events");if(e.invoiceId!==r.id||e.currency!==r.currency||e.confirmed!==true)throw Error("Invalid backup ledger reference");const eid=id(e.id);if(eventIds.has(eid))throw Error("Duplicate event in backup");eventIds.add(eid);if(typeof e.method!=="string"||e.method.length>80||typeof e.reference!=="string"||e.reference.length>120)throw Error("Invalid event metadata");if(e.linkedItems!==undefined&&!linkedDocuments)throw Error("Linked item credits require the complete workspace backup");r=addTrackedEvent(r,e,asOf,{allowAdvance:true,sourceDocument:linkedDocuments?.get(r.sourceDocumentId)||null})}
  if(v.status==="void"){if(!v.voidInfo)throw Error("Missing void confirmation");r=voidTrackedInvoice(r,r.revision,v.voidInfo,asOf)}
  if(v.formalReplacement!==undefined){
   if(!allowFormalReplacement)throw Error("A formal replacement requires the full workspace library backup.");
   r.formalReplacement=replacementLink(v.formalReplacement,true);
  }
  return {...r,...k};
 });
}
function mergeBackup(existing,incoming){
 protectReplacementNumbers(existing,incoming);
 const roots=new Set(existing.map(r=>r.sourceRoot).filter(Boolean));
 const ids=new Set(existing.map(r=>r.id)),numbers=new Set(existing.map(r=>JSON.stringify(Object.values(keys(r))))),events=new Set(existing.flatMap(r=>r.events.map(e=>e.id)));
 for(const r of incoming){if(r.sourceRoot){if(roots.has(r.sourceRoot))throw Error("Backup conflicts with an existing source workflow. No records imported.");roots.add(r.sourceRoot)}const k=JSON.stringify(Object.values(keys(r)));if(ids.has(r.id)||numbers.has(k)||r.events.some(e=>events.has(e.id)))throw Error("Backup conflicts with existing invoices. No records imported.");ids.add(r.id);numbers.add(k);for(const e of r.events)events.add(e.id);}
 return incoming;
}
export {parseBackup,mergeBackup};

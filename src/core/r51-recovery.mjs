import {freightKey,freightRecoveryKey,makeFullBackup,parseFullBackup} from './freight-workspace-backup.mjs';
// Activation/recovery only. Keep ordinary existing workspace backups unchanged.
import {makeDocumentBackup,parseDocumentBackup,assertDocumentBackupSize} from "./document-backup.mjs";
import {parseBrands} from "./company-brand-profiles.mjs";
import {checkArchive} from "./sealed-note-archive.mjs";
import {dueDate} from "./calculations.mjs";
import {R51_STORE_NAMES,R51_MARKER_KEY,validR51GenerationStamp} from "./r51-storage-compat.mjs";
export {R51_STORE_NAMES,R51_MARKER_KEY,r51GenerationStamp,validR51GenerationStamp} from "./r51-storage-compat.mjs";

const TYPE="bds-r51-workspace-recovery";
const keys=["type","schemaVersion","generation","date","stores"];
const stableKey="stableRowGeneration";
const stableStamp=v=>plain(v)&&Object.keys(v).length===2&&v.scope==="bds-stable-row-allocation"&&v.generation===6;

const memoKey=/^review-only-memo:v1:([A-Za-z0-9_-]{1,100})$/;
const known=new Set(["current","preImport","settings:theme:v1","companyBrandProfiles","companyBrandProfilesBeforeImport","legacyMigration",R51_MARKER_KEY]);
const encoder=new TextEncoder();
const bad=(what)=>new Error(what+" No saved data changed.");
const assert=(v,message)=>{if(!v)throw bad(message)};
const plain=v=>!!v&&Object.getPrototypeOf(v)===Object.prototype;
const id=v=>typeof v==="string"&&v.length>0&&v.length<=260;
const own=(o,k)=>Object.hasOwn(o,k);

function jsonable(obj){
 const pending=[[obj,0]];
 while(pending.length){
  const [x,depth]=pending.pop();
  assert(depth<=72,"Recovery snapshot nesting is unsupported.");
  if(x===null||typeof x==="string"||typeof x==="boolean"||typeof x==="number"&&Number.isFinite(x)&&!Object.is(x,-0))continue;
  assert(Array.isArray(x)||plain(x),"Recovery snapshot contains a value that cannot be represented without loss.");
  assert(!Reflect.ownKeys(x).some(k=>typeof k!=="string"||["__proto__","prototype","constructor"].includes(k)),"Recovery snapshot contains an unsupported object key.");
  if(Array.isArray(x))assert(Object.keys(x).length===x.length,"Recovery snapshot contains a nonstandard array.");
  for(const value of Object.values(x))pending.push([value,depth+1]);
 }
}
function shape(envelope){
 assert(plain(envelope)&&Object.keys(envelope).length===keys.length&&keys.every(k=>own(envelope,k))&&envelope.type===TYPE&&((envelope.schemaVersion===1&&[4,5].includes(envelope.generation))||(envelope.schemaVersion===2&&envelope.generation===6)||(envelope.schemaVersion===3&&[4,5,6].includes(envelope.generation))),"Unsupported cleaning quote recovery file.");
 dueDate({date:envelope.date,net_days:0});
 const stores=envelope.stores;
 assert(plain(stores)&&Object.keys(stores).length===R51_STORE_NAMES.length,"Recovery snapshot must cover every current store.");
 const maps=new Map();
 for(const name of R51_STORE_NAMES){
  const pairs=stores[name];
  assert(Array.isArray(pairs),"Missing store in recovery snapshot.");
  const dst=new Map();
  for(const pair of pairs){
   assert(Array.isArray(pair)&&pair.length===2&&id(pair[0])&&!dst.has(pair[0]),"Invalid or duplicate recovery record key.");
   const [key,value]=pair;
   if(name!=="workspace")assert(plain(value)&&value[name==="entries"?"key":"id"]===key,"Recovery key does not match the stored record.");
   else if(key==="recent-saves:v1"){
    const unique=new Set();
    assert(Array.isArray(value)&&value.length<=100&&value.every(row=>{
     if(!plain(row)||Object.keys(row).length!==2||typeof row.key!=="string"||
        !/^(?:quick|(?:doc|bol):[a-zA-Z0-9_-]{1,100})$/.test(row.key)||unique.has(row.key)||
        !Number.isSafeInteger(row.time)||row.time<0||row.time>8640000000000000)return false;
     unique.add(row.key);return true;
    }),"Invalid recent save metadata.");
   }
   else assert(known.has(key)||(envelope.schemaVersion===3&&[freightKey,freightRecoveryKey].includes(key))||(envelope.generation===6&&key===stableKey)||memoKey.test(key),"Recovery snapshot contains an unrecognized workspace entry.");
   dst.set(key,value);
  }
  maps.set(name,dst);
 }
 const freightAware=maps.get("workspace").has(freightKey)||maps.get("workspace").has(freightRecoveryKey);
 assert((envelope.schemaVersion===3)===freightAware,"Freight recovery schema does not match stored data.");
 return maps;
}
// Pure byte comparison for the upgradeneeded transaction: no asynchronous crypto
// or document parsing while the exclusive transaction is live. The reviewed file
// is itself only accepted after the validators below complete.
export function formatR51RecoverySnapshot({generation,date,stores}){
 const snapshot={type:TYPE,schemaVersion:stores?.workspace?.some?.(p=>Array.isArray(p)&&[freightKey,freightRecoveryKey].includes(p[0]))?3:generation===6?2:1,generation,date,stores};
 jsonable(snapshot);shape(snapshot);
 const raw=JSON.stringify(snapshot);
 assertDocumentBackupSize(raw.length);assertDocumentBackupSize(encoder.encode(raw).byteLength);
 return raw;
}
export async function validateR51RecoverySnapshot(raw,asOf){
 assert(typeof raw==="string","Choose the saved recovery JSON file.");
 assertDocumentBackupSize(raw.length);assertDocumentBackupSize(encoder.encode(raw).byteLength);
 let e;
 try{e=JSON.parse(raw)}catch{throw bad("Invalid cleaning quote recovery JSON.")}
 jsonable(e);const maps=shape(e);
 assert(e.date<=asOf,"Recovery snapshot has a future capture date.");
 const w=maps.get("workspace");
 assert(w.get("legacyMigration")===1,"Legacy workspace setup must be completed before backing up this workspace for cleaning quotes.");
 assert(e.generation===4?!w.has(R51_MARKER_KEY):validR51GenerationStamp(w.get(R51_MARKER_KEY)),"Recovery file does not match the cleaning quote workspace generation.");
 if(e.generation===6)assert(stableStamp(w.get(stableKey)),"Recovery file does not match the stable row workspace generation.");
 for(const key of ["companyBrandProfiles","companyBrandProfilesBeforeImport"])if(w.has(key))parseBrands(w.get(key));
 if(w.has("preImport"))(e.schemaVersion===3?parseFullBackup:parseDocumentBackup)(w.get("preImport"),asOf);
 if(w.has(freightRecoveryKey))assert(parseFullBackup(w.get(freightRecoveryKey),asOf).freight.length>0,"Protected freight recovery copy is invalid.");
 const current={library:[...maps.get("entries").values()],quickDraft:w.get("current")??null,...(w.has("settings:theme:v1")?{settings:{theme:w.get("settings:theme:v1")}}:{})};
 const documents=[...maps.get("documents").values()],invoices=[...maps.get("invoices").values()];
 if(e.generation===4)assert(!documents.some(x=>x.industryInput?.path==="/quote/cleaning/"),"The older workspace contains an unexpected cleaning quote.");
 const documentArchive=e.schemaVersion===3
  ?makeFullBackup(documents,invoices,asOf,[...maps.get("operations").values()],{...current,freight:w.get(freightKey)})
  :makeDocumentBackup(documents,invoices,asOf,[...maps.get("operations").values()],current);
 (e.schemaVersion===3?parseFullBackup:parseDocumentBackup)(documentArchive,asOf);
 // Existing memos are a distinct review-only format. Do not drop them from the
 // full snapshot or treat uncheckable ones as a complete confirmed recovery.
 for(const [key,memo] of w){
  const match=memoKey.exec(key);
  if(!match)continue;
  assert(plain(memo)&&Object.keys(memo).length===2&&typeof memo.archive==="string"&&typeof memo.head==="string","A saved review memo could not be verified.");
  const source=maps.get("documents").get(match[1]),ledger=source&&maps.get("invoices").get(source.trackerId);
  assert(source&&ledger,"A saved review memo's original or ledger is not present.");
  const checked=await checkArchive(memo.archive,{source,ledger,date:asOf,trustedHead:memo.head});
  assert(checked.head===memo.head,"A saved review memo is not at its verified checkpoint.");
 }
 return {generation:e.generation,documents:documents.length,invoices:invoices.length,storeCount:maps.size,mainBackup:documentArchive};
}

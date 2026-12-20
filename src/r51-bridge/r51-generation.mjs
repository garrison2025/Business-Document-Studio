// Recovery-only derivative of the reviewed exact storage snapshot reader.
import {formatR51RecoverySnapshot,validateR51RecoverySnapshot} from "./core/r51-recovery.mjs";
import {openExisting,R51_STORE_NAMES,workspaceDatabase,cleaningQuoteGeneration} from "./core/r51-storage-compat.mjs";
function snapshot(tx,done,fail){
 const stores=Object.fromEntries(R51_STORE_NAMES.map(n=>[n,null]));let pending=R51_STORE_NAMES.length*2;
 for(const name of R51_STORE_NAMES){
  const s=tx.objectStore(name),keys=s.getAllKeys(),values=s.getAll();
  const finish=()=>{
   if(--pending)return;
   try{done(stores)}catch(e){fail(e)}
  };
  const accept=()=>{
   if(keys.readyState!=="done"||values.readyState!=="done")return;
   try{
    const k=keys.result,v=values.result;
    if(k.length!==v.length)throw Error("Saved workspace snapshot could not be read consistently.");
    stores[name]=k.map((x,i)=>[x,v[i]]);
   }catch(e){fail(e)}
  };
  keys.onerror=()=>fail(keys.error);values.onerror=()=>fail(values.error);
  keys.onsuccess=()=>{accept();finish()};values.onsuccess=()=>{accept();finish()};
 }
}
async function readSnapshot(db,date){
 try{return await new Promise((resolve,reject)=>{
  const tx=db.transaction(R51_STORE_NAMES,"readonly");let raw,error;
  const fail=e=>{if(error)return;error=e;try{tx.abort()}catch{}};
  tx.oncomplete=()=>error?reject(error):resolve(raw);
  tx.onabort=()=>reject(error||tx.error||Error("Could not read workspace recovery."));
  snapshot(tx,stores=>{raw=formatR51RecoverySnapshot({generation:db.version,date,stores})},fail);
 })}finally{db.close()}
}
// Read/export lane intentionally exposes no opened connection and never
// invokes migrateLegacy, IndexedDB version upgrade or a readwrite transaction.
export async function readCleaningQuoteRecovery(date){
 const db=await openExisting(workspaceDatabase,cleaningQuoteGeneration);
 const raw=await readSnapshot(db,date),proof=await validateR51RecoverySnapshot(raw,date);
 return {raw,proof};
}

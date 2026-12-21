
import {openExistingCompatibleWorkspace,R51_STORE_NAMES} from "./core/r51-storage-compat.mjs";
import {formatR51RecoverySnapshot,validateR51RecoverySnapshot} from "./core/r51-recovery.mjs";

export async function downloadSnapshot(date,{offlineCheck=async()=>{}}={}){
 await offlineCheck();
 const db=await openExistingCompatibleWorkspace();
 let raw;
 try{
  const snapshot=await new Promise((resolve,reject)=>{
   const tx=db.transaction(R51_STORE_NAMES,"readonly");
   const out=Object.fromEntries(R51_STORE_NAMES.map(n=>[n,null]));
   tx.onabort=()=>reject(tx.error||Error("Read-only snapshot aborted. Nothing was changed."));
   tx.onerror=()=>reject(tx.error||Error("Read-only snapshot failed. Nothing was changed."));
   tx.oncomplete=()=>{
    if(R51_STORE_NAMES.some(n=>out[n]===null)){reject(Error("Incomplete snapshot; no recovery file was prepared."));return;}
    resolve(out);
   };
   for(const n of R51_STORE_NAMES){
    const s=tx.objectStore(n),keys=s.getAllKeys(),values=s.getAll();
    const both=()=>{
     if(keys.readyState!=="done"||values.readyState!=="done")return;
     if(keys.result.length!==values.result.length){tx.abort();return;}
     out[n]=keys.result.map((k,i)=>[k,values.result[i]]);
    };
    keys.onsuccess=values.onsuccess=both;
   }
  });
  raw=formatR51RecoverySnapshot({generation:db.version,date,stores:snapshot});
 }finally{db.close();}
 const proof=await validateR51RecoverySnapshot(raw,date);
 await offlineCheck();
 return {raw,proof};
}

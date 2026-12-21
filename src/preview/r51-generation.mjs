import {openExistingCompatibleWorkspace} from "./core/r51-storage-compat.mjs";
// Existing-workspace activation is explicit and does not add, delete or rename a store.
import {formatR51RecoverySnapshot,validateR51RecoverySnapshot} from "./core/r51-recovery.mjs";
import {openExisting,workspaceCatalogEntry,exactStores,R51_MARKER_KEY,R51_STORE_NAMES,R51_INCOMPATIBLE_WORKSPACE,r51GenerationStamp,workspaceDatabase,cleaningQuoteGeneration} from "./core/r51-storage-compat.mjs";
export {workspaceDatabase,cleaningQuoteGeneration,openEnabledCleaningQuoteWorkspace,requireCleaningQuoteGeneration} from "./core/r51-storage-compat.mjs";

const beforeGeneration=4;
const STOPPED="Cleaning quote activation was canceled or blocked. No cleaning quote was saved.";
const CHANGED="Saved workspace data changed after reviewing the recovery file. Prepare and download a new recovery file. Nothing was upgraded.";
const ticketLife=10*60*1000;
const preparedFiles=new WeakMap(),verifiedTickets=new WeakMap();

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
export async function prepareCleaningQuoteRecovery(date){
 const db=await openExisting(workspaceDatabase,beforeGeneration);
 const raw=await readSnapshot(db,date),proof=await validateR51RecoverySnapshot(raw,date);
 const prepared=Object.freeze({raw,counts:Object.freeze({documents:proof.documents,invoices:proof.invoices,stores:proof.storeCount})});
 preparedFiles.set(prepared,{raw,date,until:Date.now()+ticketLife});
 return prepared;
}
export async function verifyDownloadedCleaningQuoteRecovery(prepared,fileRaw,date){
 const p=preparedFiles.get(prepared);
 if(!p||p.date!==date||p.until<Date.now()||p.raw!==fileRaw)throw Error("Select the matching downloaded recovery file again. Nothing was upgraded.");
 await validateR51RecoverySnapshot(fileRaw,date);
 if(p.until<Date.now()||preparedFiles.get(prepared)!==p)throw Error("This recovery review expired. Prepare a fresh file.");
 preparedFiles.delete(prepared);
 const verified=Object.freeze({verified:true});
 verifiedTickets.set(verified,p);
 return verified;
}
export function activateCleaningQuoteWorkspace(verified,{signal,onState=()=>{},blockedWait=15000}={}){
 const ticket=verifiedTickets.get(verified);
 verifiedTickets.delete(verified);
 if(!ticket||ticket.until<Date.now()||signal?.aborted)return Promise.reject(Error("A fresh verified recovery file and explicit confirmation are required."));
 return new Promise((resolve,reject)=>{
  let stopped=false,finished=false,tx,error,ownUpgrade=false,blockedTimer,leaseTimer;
  const notify=state=>{try{onState(state)}catch{}};
  const finish=(e,value)=>{
   if(finished)return;finished=true;clearTimeout(blockedTimer);clearTimeout(leaseTimer);
   signal?.removeEventListener("abort",stop);
   e?reject(e):resolve(value);
  };
  function stop(){
   stopped=true;error=error||Error(STOPPED);
   if(tx){try{tx.abort()}catch{}}
   // A blocked IDB request cannot be canceled directly. Its event handlers
   // must stay attached: any late upgrade will abort before making a change.
   if(!tx)finish(error);
  }
  signal?.addEventListener("abort",stop,{once:true});
  leaseTimer=setTimeout(stop,Math.max(blockedWait,25000));
  workspaceCatalogEntry(workspaceDatabase).then(({idb,version})=>{
   if(stopped||signal?.aborted||ticket.until<Date.now()){finish(Error(STOPPED));return}
   if(version!==beforeGeneration){finish(Error(R51_INCOMPATIBLE_WORKSPACE));return}
   startNativeUpgrade(idb);
  }).catch(e=>finish(e));
  function startNativeUpgrade(idb){
   const r=idb.open(workspaceDatabase,cleaningQuoteGeneration);
   r.onblocked=()=>{
    if(stopped)return;
    notify("blocked");
    if(blockedTimer===undefined)blockedTimer=setTimeout(stop,blockedWait);
   };
   r.onupgradeneeded=e=>{
    tx=r.transaction;
    const fail=x=>{error=error||x;try{tx.abort()}catch{}};
    if(stopped||ticket.until<Date.now()){fail(Error(STOPPED));return}
    if(e.oldVersion!==beforeGeneration||!exactStores(r.result)){fail(Error(R51_INCOMPATIBLE_WORKSPACE));return}
    notify("reviewing");
    snapshot(tx,stores=>{
     if(stopped||ticket.until<Date.now())throw Error(STOPPED);
     if(formatR51RecoverySnapshot({generation:beforeGeneration,date:ticket.date,stores})!==ticket.raw)throw Error(CHANGED);
     // No schema writes here. This marker proves this specific activation ran
     // its recovery gate before the version transaction committed.
     const p=tx.objectStore("workspace").add(r51GenerationStamp(),R51_MARKER_KEY);
     p.onerror=()=>fail(p.error);p.onsuccess=()=>{ownUpgrade=true;notify("committing")};
    },fail);
   };
   r.onerror=()=>finish(error||r.error||Error(STOPPED));
   r.onsuccess=()=>{
    const db=r.result;db.close();
    if(ownUpgrade&&stopped){
     finish(Error("The workspace generation completed, but no quote was saved. Refresh to review the compatible workspace."));return;
    }
    if(!ownUpgrade){
     finish(error||Error("Workspace generation changed separately. Refresh and review the current workspace; no cleaning quote was saved."));
     return;
    }
    notify("ready");
    finish(null,{activated:true});
   };
  }
 });
}

export async function readCompatibleCleaningQuoteRecovery(date){
 const db=await openExistingCompatibleWorkspace();
 const raw=await readSnapshot(db,date),proof=await validateR51RecoverySnapshot(raw,date);
 return {raw,proof};
}

export {openExistingCompatibleWorkspace as openCompatibleCleaningQuoteWorkspace};

// Separate confirmed storage upgrade, with distinct non-reusable review tickets.
// The original R51 V4 -> V5 entry points remain unchanged.
export const {prepareStableRowsRecovery,verifyDownloadedStableRowsRecovery,activateStableRowsWorkspace}=(()=>{
const beforeGeneration=5,cleaningQuoteGeneration=6;
const STOPPED="Stable row activation was canceled or blocked. Nothing was changed.";
const CHANGED="Saved workspace data changed after reviewing the recovery file. Prepare and download a new recovery file. Nothing was upgraded.";
const preparedFiles=new WeakMap(),verifiedTickets=new WeakMap();
async function prepareStableRowsRecovery(date){
 const db=await openExisting(workspaceDatabase,beforeGeneration);
 const raw=await readSnapshot(db,date),proof=await validateR51RecoverySnapshot(raw,date);
 const prepared=Object.freeze({raw,counts:Object.freeze({documents:proof.documents,invoices:proof.invoices,stores:proof.storeCount})});
 preparedFiles.set(prepared,{raw,date,until:Date.now()+ticketLife});
 return prepared;
}
async function verifyDownloadedStableRowsRecovery(prepared,fileRaw,date){
 const p=preparedFiles.get(prepared);
 if(!p||p.date!==date||p.until<Date.now()||p.raw!==fileRaw)throw Error("Select the matching downloaded recovery file again. Nothing was upgraded.");
 await validateR51RecoverySnapshot(fileRaw,date);
 if(p.until<Date.now()||preparedFiles.get(prepared)!==p)throw Error("This recovery review expired. Prepare a fresh file.");
 preparedFiles.delete(prepared);
 const verified=Object.freeze({verified:true});
 verifiedTickets.set(verified,p);
 return verified;
}
function activateStableRowsWorkspace(verified,{signal,date,onState=()=>{},blockedWait=15000}={}){
 const ticket=verifiedTickets.get(verified);
 verifiedTickets.delete(verified);
 if(!ticket||ticket.date!==date||ticket.until<Date.now()||signal?.aborted)return Promise.reject(Error("A fresh verified recovery file and explicit confirmation are required."));
 return new Promise((resolve,reject)=>{
  let stopped=false,finished=false,tx,error,ownUpgrade=false,blockedTimer,leaseTimer;
  const notify=state=>{try{onState(state)}catch{}};
  const finish=(e,value)=>{
   if(finished)return;finished=true;clearTimeout(blockedTimer);clearTimeout(leaseTimer);
   signal?.removeEventListener("abort",stop);
   e?reject(e):resolve(value);
  };
  function stop(){
   stopped=true;error=error||Error(STOPPED);
   if(tx){try{tx.abort()}catch{}}
   // A blocked IDB request cannot be canceled directly. Its event handlers
   // must stay attached: any late upgrade will abort before making a change.
   if(!tx)finish(error);
  }
  signal?.addEventListener("abort",stop,{once:true});
  leaseTimer=setTimeout(stop,Math.max(blockedWait,25000));
  workspaceCatalogEntry(workspaceDatabase).then(({idb,version})=>{
   if(stopped||signal?.aborted||ticket.until<Date.now()){finish(Error(STOPPED));return}
   if(version!==beforeGeneration){finish(Error(R51_INCOMPATIBLE_WORKSPACE));return}
   startNativeUpgrade(idb);
  }).catch(e=>finish(e));
  function startNativeUpgrade(idb){
   const r=idb.open(workspaceDatabase,cleaningQuoteGeneration);
   r.onblocked=()=>{
    if(stopped)return;
    notify("blocked");if(stopped)return;
    if(blockedTimer===undefined)blockedTimer=setTimeout(stop,blockedWait);
   };
   r.onupgradeneeded=e=>{
    tx=r.transaction;
    const fail=x=>{error=error||x;try{tx.abort()}catch{}};
    if(stopped||ticket.until<Date.now()){fail(Error(STOPPED));return}
    if(e.oldVersion!==beforeGeneration||!exactStores(r.result)){fail(Error(R51_INCOMPATIBLE_WORKSPACE));return}
    notify("reviewing");
    snapshot(tx,stores=>{
     if(stopped||ticket.until<Date.now())throw Error(STOPPED);
     if(formatR51RecoverySnapshot({generation:beforeGeneration,date:ticket.date,stores})!==ticket.raw)throw Error(CHANGED);
     // No schema writes here. This marker proves this specific activation ran
     // its recovery gate before the version transaction committed.
     const p=tx.objectStore("workspace").add({scope:"bds-stable-row-allocation",generation:6},"stableRowGeneration");
     p.onerror=()=>fail(p.error);p.onsuccess=()=>{ownUpgrade=true;notify("committing")};
    },fail);
   };
   r.onerror=()=>finish(error||r.error||Error(STOPPED));
   r.onsuccess=()=>{
    const db=r.result;db.close();
    if(ownUpgrade&&stopped){
     finish(Error("The workspace generation completed, but no quote was saved. Refresh to review the compatible workspace."));return;
    }
    if(!ownUpgrade){
     finish(error||Error("Workspace generation changed separately. Refresh and review the current workspace; no document was changed."));
     return;
    }
    notify("ready");
    finish(null,{activated:true});
   };
  }
 });
}

return {prepareStableRowsRecovery,verifyDownloadedStableRowsRecovery,activateStableRowsWorkspace};
})();

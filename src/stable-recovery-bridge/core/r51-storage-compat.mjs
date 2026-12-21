// Small eager generation guard: no backup, export, pricing or mutation dependencies.
export const R51_STORE_NAMES=Object.freeze(["documents","invoices","operations","entries","workspace"]);
export const R51_MARKER_KEY="r51Generation";
const plain=v=>!!v&&Object.getPrototypeOf(v)===Object.prototype;
const stamp=Object.freeze({scope:"r51-cleaning-linked-quote",generation:5});
const isStamp=v=>plain(v)&&Object.keys(v).length===2&&v.scope===stamp.scope&&v.generation===stamp.generation;
export const r51GenerationStamp=()=>structuredClone(stamp);
export const validR51GenerationStamp=isStamp;
export const workspaceDatabase="bds-private-tracker";
const cleaningQuoteGeneration=5;
export const R51_INCOMPATIBLE_WORKSPACE="This workspace does not have the requested compatible storage generation. Nothing was created, upgraded or reset.";

export function exactStores(db){
 return db.objectStoreNames.length===R51_STORE_NAMES.length&&R51_STORE_NAMES.every(name=>db.objectStoreNames.contains(name));
}
const stableDbGeneration=6,stableMarkerKey="stableRowGeneration";
const compatibleStable=v=>plain(v)&&Object.keys(v).length===2&&v.scope==="bds-stable-row-allocation"&&v.generation===stableDbGeneration;
export async function openExistingCompatibleWorkspace(){
 const idb=globalThis.indexedDB;
 const bad=()=>Error(R51_INCOMPATIBLE_WORKSPACE);
 if(!idb||typeof idb.databases!=="function")throw Error("This browser cannot safely check saved workspace compatibility. Update without clearing site data.");
 const list=await idb.databases();
 if(!Array.isArray(list)||list.some(e=>!e||typeof e.name!=="string"))throw bad();
 const hits=list.filter(e=>e.name===workspaceDatabase);
 if(hits.length!==1||![cleaningQuoteGeneration,stableDbGeneration].includes(hits[0].version))throw bad();
 const checked=hits[0].version;
 return new Promise((resolve,reject)=>{
  // Pin the observed generation. A newer database returns VersionError
  // without yielding a connection. An unexpectedly missing/older database
  // aborts its version-change transaction before doing any work.
  const req=idb.open(workspaceDatabase,checked);let blocked=false;
  req.onblocked=()=>{blocked=true;reject(bad())};
  req.onupgradeneeded=()=>{try{req.transaction.abort()}catch{}};
  req.onerror=()=>reject(bad());
  req.onsuccess=()=>{
   const db=req.result;db.onversionchange=()=>db.close();
   if(blocked||db.name!==workspaceDatabase||db.version!==checked||!exactStores(db)){db.close();if(!blocked)reject(bad());return}
   try{
    const tx=db.transaction("workspace","readonly"),w=tx.objectStore("workspace");
    const r=w.get(R51_MARKER_KEY),s=checked===stableDbGeneration?w.get(stableMarkerKey):null;
    const stop=()=>{db.close();reject(bad())};
    tx.onabort=stop;tx.onerror=stop;
    tx.oncomplete=()=>{if(validR51GenerationStamp(r.result)&&(!s||compatibleStable(s.result)))resolve(db);else stop()};
   }catch{db.close();reject(bad())}
  };
 });
}
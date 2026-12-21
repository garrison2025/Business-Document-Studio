// Small eager generation guard: no backup, export, pricing or mutation dependencies.
export const R51_STORE_NAMES=Object.freeze(["documents","invoices","operations","entries","workspace"]);
export const R51_MARKER_KEY="r51Generation";
const plain=v=>!!v&&Object.getPrototypeOf(v)===Object.prototype;
const stamp=Object.freeze({scope:"r51-cleaning-linked-quote",generation:5});
const isStamp=v=>plain(v)&&Object.keys(v).length===2&&v.scope===stamp.scope&&v.generation===stamp.generation;
export const r51GenerationStamp=()=>structuredClone(stamp);
export const validR51GenerationStamp=isStamp;
export const workspaceDatabase="bds-private-tracker";
export const cleaningQuoteGeneration=5;
export const R51_INCOMPATIBLE_WORKSPACE="This workspace does not have the requested compatible storage generation. Nothing was created, upgraded or reset.";

export function exactStores(db){
 return db.objectStoreNames.length===R51_STORE_NAMES.length&&R51_STORE_NAMES.every(name=>db.objectStoreNames.contains(name));
}
export async function workspaceCatalogEntry(name){
 const idb=globalThis.indexedDB;
 if(!idb||typeof idb.databases!=="function")throw Error("This browser cannot safely check saved workspace compatibility. Update this browser without clearing site data, then reload. Nothing was enabled or changed.");
 const list=await idb.databases();
 if(!Array.isArray(list)||list.some(entry=>!entry||typeof entry.name!=="string"))throw Error(R51_INCOMPATIBLE_WORKSPACE);
 const matches=list.filter(entry=>entry.name===name);
 if(!matches.length)return {idb,version:undefined};
 const version=matches[0].version;
 if(matches.length!==1||!Number.isSafeInteger(version)||version<1||version>cleaningQuoteGeneration)throw Error(R51_INCOMPATIBLE_WORKSPACE);
 return {idb,version};
}
export async function openExisting(name,expected){
 const {idb,version}=await workspaceCatalogEntry(name);
 if(version!==expected)throw Error(R51_INCOMPATIBLE_WORKSPACE);
 return new Promise((resolve,reject)=>{
  const r=idb.open(name);let blocked=false;
  // If another tab removes the known database after the catalog check,
  // abort a late creation before committing stores or durable records.
  r.onupgradeneeded=()=>{try{r.transaction.abort()}catch{};};
  r.onerror=()=>reject(r.error?.name==="AbortError"?Error(R51_INCOMPATIBLE_WORKSPACE):r.error);
  r.onblocked=()=>{blocked=true;reject(Error("Another workspace tab is blocking readback."));};
  r.onsuccess=()=>{
   const db=r.result;db.onversionchange=()=>db.close();
   if(blocked){db.close();return}
   if(db.version!==expected||!exactStores(db)){db.close();reject(Error(R51_INCOMPATIBLE_WORKSPACE));return}
   resolve(db);
  };
 });
}
export async function openEnabledCleaningQuoteWorkspace(){
 const db=await openExisting(workspaceDatabase,cleaningQuoteGeneration);
 try{
  await new Promise((resolve,reject)=>{
   const t=db.transaction("workspace","readonly"),r=t.objectStore("workspace").get(R51_MARKER_KEY);
   let value;r.onsuccess=()=>{value=r.result};t.onabort=()=>reject(t.error||Error(R51_INCOMPATIBLE_WORKSPACE));
   t.oncomplete=()=>validR51GenerationStamp(value)?resolve():reject(Error(R51_INCOMPATIBLE_WORKSPACE));
  });
  return db;
 }catch(e){db.close();throw e}
}
export function requireCleaningQuoteGeneration(tx){
 if(tx.db.version!==cleaningQuoteGeneration&&!(tx.db.version===6&&verifiedGen6.has(tx)))throw Error("Activate linked cleaning quotes in the Cleaning Estimate workspace only after verifying a full recovery backup.");
}

const stableDbGeneration=6;
const verifiedGen6=new WeakSet();
export const stableMarkerKey="stableRowGeneration";
const compatibleStable=v=>plain(v)&&Object.keys(v).length===2&&v.scope==="bds-stable-row-allocation"&&v.generation===6;
export function gateR51CompatibleTransaction(t, req, work) {
 if(t.db.version!==6) return work();
 if(t.db.name!==workspaceDatabase||!exactStores(t.db))throw Error("Unrecognized workspace. Nothing changed.");
 const s=t.objectStore("workspace");
 req(s.get(R51_MARKER_KEY), r51=>{
  if(!validR51GenerationStamp(r51))throw Error("Missing verified cleaning marker. Nothing changed.");
  req(s.get(stableMarkerKey),stable=>{
   if(!compatibleStable(stable))throw Error("Missing verified stable-row marker. Nothing changed.");
   verifiedGen6.add(t);
   work();
  });
 });
}
export function requireStableRowGeneration(t){if(t.db.version!==6||!verifiedGen6.has(t))throw Error("Enable stable rows before changing this saved data. Nothing changed.");}
export async function openExistingCompatibleWorkspace(){
 const idb=globalThis.indexedDB;
 const bad=()=>Error(R51_INCOMPATIBLE_WORKSPACE);
 if(!idb||typeof idb.databases!=="function")throw Error("This browser cannot safely check saved workspace compatibility. Update this browser without clearing site data, then reload. Nothing was enabled or changed.");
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
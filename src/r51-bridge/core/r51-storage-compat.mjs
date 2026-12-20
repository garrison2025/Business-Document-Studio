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
 if(!idb||typeof idb.databases!=="function")throw Error("This browser cannot safely check saved workspace compatibility. Update this browser without clearing site data, then reload. No editor opened and no data changed.");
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
 if(tx.db.version!==cleaningQuoteGeneration)throw Error("Activate linked cleaning quotes in the Cleaning Estimate workspace only after verifying a full recovery backup.");
}

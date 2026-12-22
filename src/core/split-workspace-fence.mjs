// Experimental V7 evidence opener. Only explicitly named synthetic workspaces
// are permitted. No creation, upgrade, migration or production activation.
// Old code must continue to reject newer generations; a future real migration
// needs a separately approved schema, backup and version-change protocol.
const names=["documents","invoices","quoteAllocations","workspace"];
const scope="bds-split-allocation";
const bad=()=>Error("Incompatible isolated split workspace. Nothing was created, upgraded or reset.");
const matchesName=name=>typeof name==="string"&&/^synthetic-split-[a-z0-9-]{1,70}$/.test(name);
const exact=(list,want)=>list?.length===want.length&&want.every(k=>list.contains(k));
function verifySchema(t){
 const check=(store,keyPath,indexes)=>{
  if(store.keyPath!==keyPath||store.autoIncrement!==false||!exact(store.indexNames,indexes.map(x=>x[0])))throw bad();
  for(const [name,path,unique] of indexes){
   const i=store.index(name);
   if(i.unique!==unique||i.multiEntry||JSON.stringify(i.keyPath)!==JSON.stringify(path))throw bad();
  }
 };
 check(t.objectStore("documents"),"id",[["workflowKey","workflowKey",true]]);
 check(t.objectStore("invoices"),"id",[["sourceRoot","sourceRoot",false],["sourceDocumentId","sourceDocumentId",true],["businessNumber",["businessKey","numberKey"],true]]);
 check(t.objectStore("quoteAllocations"),"id",[]);
 check(t.objectStore("workspace"),null,[]);
}
export async function openExistingSplitEvidenceWorkspace(name,{idb=globalThis.indexedDB}={}){
 if(!matchesName(name)||!idb||typeof idb.databases!=="function")throw bad();
 const list=await idb.databases();
 if(!Array.isArray(list)||list.some(x=>!x||typeof x.name!=="string"))throw bad();
 const found=list.filter(x=>x.name===name);
 if(found.length!==1||found[0].version!==7)throw bad();
 return new Promise((resolve,reject)=>{
  let blocked=false,r;
  try{r=idb.open(name,7)}catch(e){reject(e);return}
  r.onblocked=()=>{blocked=true;reject(bad())};
  // The catalog is advisory. A deleted/downgraded database can race
  // this open; abort any creation/upgrade regardless of the prior result.
  r.onupgradeneeded=()=>{try{r.transaction.abort()}catch{};};
  r.onerror=()=>reject(bad());
  r.onsuccess=()=>{
   const db=r.result;let closing=false;
   db.onversionchange=()=>{closing=true;db.close()};
   const stop=()=>{db.close();reject(bad())};
   if(blocked||db.name!==name||db.version!==7||!exact(db.objectStoreNames,names)){stop();return}
   try{
    const tx=db.transaction(names,"readonly");
    tx.onabort=stop;tx.onerror=stop;
    verifySchema(tx);
    const marker=tx.objectStore("workspace").get("splitAllocationGeneration");
    tx.oncomplete=()=>{
     const m=marker.result;
     if(closing||!m||Object.keys(m).length!==3||m.scope!==scope||m.generation!==7||m.ledgerMode!=="split-v1"){stop();return}
     resolve(db);
    };
   }catch{stop()}
  };
 });
}

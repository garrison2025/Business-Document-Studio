// The original databases are deliberately retained, never deleted by migration.
// Close older-version tabs before using the upgraded workspace.
function legacyRead(name,store,key){
 return new Promise((resolve,reject)=>{
  const req=indexedDB.open(name,1);
  req.onupgradeneeded=()=>{if(!req.result.objectStoreNames.contains(store)){if(store==="entries")req.result.createObjectStore(store,{keyPath:"key"});else req.result.createObjectStore(store)}};
  req.onerror=()=>reject(req.error);req.onblocked=()=>reject(Error("Close older workspace tabs and retry migration."));
  req.onsuccess=()=>{
   const db=req.result;let result;
   try{const tx=db.transaction(store,"readonly"),s=tx.objectStore(store),read=key===undefined?s.getAll():s.get(key);
    read.onsuccess=()=>{result=read.result};tx.oncomplete=()=>{db.close();resolve(result)};tx.onabort=()=>{db.close();reject(tx.error||Error("Legacy data read failed."))};
   }catch(e){db.close();reject(e)}
  };
 });
}
function migrated(db){return new Promise((resolve,reject)=>{const t=db.transaction("workspace","readonly"),q=t.objectStore("workspace").get("legacyMigration");let value;q.onsuccess=()=>{value=q.result};t.oncomplete=()=>resolve(value===1);t.onabort=()=>reject(t.error||Error("Migration state could not be read."))})}
async function migrateLegacy(db){
 if(await migrated(db))return;
 const [entries,draft]=await Promise.all([legacyRead("bds-private-library","entries"),legacyRead("bds-dev-preview","draft","current")]);
 return new Promise((resolve,reject)=>{
  const t=db.transaction(["entries","workspace"],"readwrite"),s=t.objectStore("workspace"),e=t.objectStore("entries");let err;
  const fail=x=>{err=x;try{t.abort()}catch{reject(x)}};
  t.oncomplete=()=>resolve();t.onabort=()=>reject(err||t.error||Error("Legacy migration failed. Original data retained."));
  const q=s.get("legacyMigration");q.onsuccess=()=>{try{
   if(q.result===1)return;
   for(const entry of entries)e.add(entry);
   if(draft!==undefined)s.add(draft,"current");
   s.add(1,"legacyMigration");
  }catch(x){fail(x)}};
 });
}
export {migrateLegacy};

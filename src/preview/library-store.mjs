import {party,catalog} from "./core/library.mjs";
function open(){return new Promise((resolve,reject)=>{const r=indexedDB.open("bds-private-library",1);r.onupgradeneeded=()=>r.result.createObjectStore("entries",{keyPath:"key"});r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);r.onblocked=()=>reject(Error("Library blocked by another tab"))})}
async function run(mode,fn){const db=await open();try{return await new Promise((resolve,reject)=>{const tx=db.transaction("entries",mode);let req;tx.oncomplete=()=>resolve(req.result);tx.onabort=()=>reject(tx.error||req?.error||Error("Library transaction aborted"));try{req=fn(tx.objectStore("entries"))}catch(e){tx.abort();reject(e)}})}finally{db.close()}}
function listLibrary(){return run("readonly",s=>s.getAll())}
function addParty(kind,name){return run("readwrite",s=>s.add(party(kind,name)))}
function addCatalog(input,currency){return run("readwrite",s=>s.add(catalog(input,currency)))}
function deleteEntry(key){return run("readwrite",s=>s.delete(key))}
export {listLibrary,addParty,addCatalog,deleteEntry};
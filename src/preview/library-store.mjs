import {party,catalog} from "./core/library.mjs";
import * as workspaceDb from "./workspace-db.mjs";
const open=()=>typeof workspaceDb.openWorkspaceV9==="function"?workspaceDb.openWorkspaceV9():Promise.reject(Error("Reload the latest workspace; saved data has not been removed."));
async function run(mode,fn){const db=await open();try{return await new Promise((resolve,reject)=>{const tx=db.transaction("entries",mode);let req;tx.oncomplete=()=>resolve(req.result);tx.onabort=()=>reject(tx.error||req?.error||Error("Library transaction aborted"));try{req=fn(tx.objectStore("entries"))}catch(e){tx.abort();reject(e)}})}finally{db.close()}}
function listLibrary(){return run("readonly",s=>s.getAll())}
function addParty(kind,name,details){return run("readwrite",s=>s.add(party(kind,name,details)))}
function addCatalog(input,currency){return run("readwrite",s=>s.add(catalog(input,currency)))}
function deleteEntry(key){return run("readwrite",s=>s.delete(key))}
export {listLibrary,addParty,addCatalog,deleteEntry};
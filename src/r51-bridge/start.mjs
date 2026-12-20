// Same-origin recovery bridge. Activation and upgrading are deliberately absent.
import {workspaceDatabase,cleaningQuoteGeneration,exactStores,R51_MARKER_KEY,validR51GenerationStamp,workspaceCatalogEntry} from "./r51-bridge-recovery/core/r51-storage-compat.mjs";
const permitted=new Set(["/workspace/calculator.mjs", "/workspace/industry.mjs", "/workspace/operations.mjs", "/workspace/settlements.mjs", "/workspace/studio.mjs", "/workspace/templates.mjs", "/workspace/tracker.mjs", "/workspace/workspace-menu.mjs"]);
const main=document.querySelector("main"),status=document.querySelector("#r51BridgeBootStatus");
const unknown=()=>Error("This saved workspace version is not recognized. No editor loaded and no data changed. Keep your backup and do not clear site data.");
const incompatibleWorker=()=>Error("An older offline app is still active for this workspace. Save or download any unsaved work in old tabs, then close them and reload. No storage was changed here.");
async function checkOfflineController(){
 const sw=navigator.serviceWorker;if(!sw)return;
 if(sw.controller)throw incompatibleWorker();
 const registrations=await sw.getRegistrations();
 if(registrations.some(r=>location.href.startsWith(r.scope)&&(r.active||r.waiting||r.installing)))throw incompatibleWorker();
}
async function discover(){
 const {idb,version}=await workspaceCatalogEntry(workspaceDatabase);
 if(version===undefined)return "fresh"; // A missing name must not get an open request from the bridge.
 return probeExisting(idb,version);
}
function probeExisting(idb,observed){return new Promise((resolve,reject)=>{
 let blocked=false;
 const r=idb.open(workspaceDatabase); // no version requested; verify the actual DB after the catalog
 r.onupgradeneeded=()=>{try{r.transaction.abort()}catch{};reject(unknown());};
 r.onblocked=()=>{blocked=true;reject(Error("Another workspace tab is blocking the compatibility check. Save its edits and close it yourself, then reload. No editor loaded here."));};
 r.onerror=()=>reject(unknown());
 r.onsuccess=()=>{
  const db=r.result;db.onversionchange=()=>db.close();
  if(blocked){db.close();return}
  if(db.version<observed){db.close();reject(unknown());return}
  if(db.version>=1&&db.version<=4){db.close();resolve("legacy");return}
  if(db.version!==cleaningQuoteGeneration||!exactStores(db)){db.close();reject(unknown());return}
  let marker;const tx=db.transaction("workspace","readonly"),q=tx.objectStore("workspace").get(R51_MARKER_KEY);
  q.onsuccess=()=>{marker=q.result};tx.onabort=()=>{db.close();reject(unknown())};
  tx.oncomplete=()=>{db.close();validR51GenerationStamp(marker)?resolve("recovery"):reject(unknown())};
 };
})}
const today=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-")};
try{
 await checkOfflineController();let mode=await discover();await checkOfflineController();
 // Recheck absence after the asynchronous worker check without opening a missing name.
 if(mode==="fresh")mode=await discover();
 if(mode==="legacy"||mode==="fresh"){
  const list=[...document.querySelectorAll('meta[name="bds-r51-legacy-module"]')].map(m=>m.content);
  if(!list.length||list.some(url=>!permitted.has(url)))throw unknown();
  for(const url of list)await import(url);
  status.hidden=true;
 }else{
  const {mountCleaningQuoteRecoveryLane}=await import("./r51-bridge-recovery/r51-workspace-ui.mjs");
  mountCleaningQuoteRecoveryLane(main,today);main.querySelector('a[href="/workspace/estimate/cleaning/"]')?.closest("p")?.remove();
  status.textContent="This workspace is in recovery mode. No editor can save here. Other open tabs are not closed by this page. Save or download any unsaved work there, close those tabs yourself, then reload.";
 }
 document.documentElement.dataset.r51BridgeMode=mode==="fresh"?"legacy":mode;main.hidden=false;main.inert=false;
}catch(error){
 document.documentElement.dataset.r51BridgeMode="blocked";status.textContent=error?.message||unknown().message;status.focus({preventScroll:true});
}

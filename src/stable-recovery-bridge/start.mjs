
import {downloadSnapshot} from "./workspace-reader.mjs";
const status=document.querySelector("#stableRecoveryStatus"),complete=document.querySelector("#stableRecoveryComplete"),ordinary=document.querySelector("#stableRecoveryLibrary");
const localDay=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");};
async function offlineCheck(){
 const sw=navigator.serviceWorker;if(!sw)return;
 const warn=()=>Error("An offline workspace version is still active. Save any pending work and close its tabs yourself before reopening recovery. Do not clear site data.");
 if(sw.controller)throw warn();
 const r=await sw.getRegistrations();
 if(r.some(x=>location.href.startsWith(x.scope)&&(x.active||x.waiting||x.installing)))throw warn();
}
function save(text,name){
 const u=URL.createObjectURL(new Blob([text],{type:"application/json"}));
 const a=document.createElement("a");a.href=u;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),60000);
}
async function exportOnly(full){
 complete.disabled=ordinary.disabled=true;status.textContent="Validating a read-only snapshot.";
 try{
  const {raw,proof}=await downloadSnapshot(localDay(),{offlineCheck});
  save(full?raw:proof.mainBackup,full?"bds-v6-complete-recovery.json":"bds-v6-document-library.json");
  status.textContent="Downloaded from storage version "+proof.generation+". Keep the complete file: document-library backups do not include separate logo profiles or review memos.";
 }catch(e){status.textContent=e?.message||"Could not prepare a recovery file. Nothing changed.";}
 finally{complete.disabled=ordinary.disabled=false;status.focus({preventScroll:true});}
}
complete.addEventListener("click",()=>void exportOnly(true));
ordinary.addEventListener("click",()=>void exportOnly(false));

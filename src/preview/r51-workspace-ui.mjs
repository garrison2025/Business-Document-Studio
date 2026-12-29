import {prepareStableRowsRecovery,verifyDownloadedStableRowsRecovery,activateStableRowsWorkspace} from "./r51-generation.mjs";
import {assertDocumentBackupSize} from "./core/document-backup.mjs";
import {prepareCleaningQuoteRecovery,verifyDownloadedCleaningQuoteRecovery,activateCleaningQuoteWorkspace,readCompatibleCleaningQuoteRecovery,openCompatibleCleaningQuoteWorkspace} from "./r51-generation.mjs";

function sendFile(raw,name){
 const blob=new Blob([raw],{type:"application/json"}),url=URL.createObjectURL(blob),a=document.createElement("a");
 a.href=url;a.download=name;document.body.append(a);a.click();a.remove();
 setTimeout(()=>URL.revokeObjectURL(url),1500);
}
export function mountCleaningQuoteActivation(host,{date,usable,change}){
 const panel=document.createElement("section");
 panel.id="r51Activation";panel.className="wide";panel.hidden=true;
 panel.innerHTML=`
 <h3 id="r51ActivationTitle">Enable linked cleaning quotes on this browser</h3>
 <p id="r51ActivationHelp">Save work in other Invoice Builder Kit tabs and close them yourself. Prepare a complete recovery file, download it, then select the same file to verify it. Older Invoice Builder Kit tabs cannot save after the storage upgrade. This does not send, accept or pay a quote.</p>
 <div class="libraryButtons">
  <button id="r51Prepare" type="button">Prepare complete recovery backup</button>
  <button id="r51Download" type="button" hidden>Download complete recovery backup</button>
  <label id="r51FileWrap" hidden>Verify the downloaded recovery file<input id="r51File" type="file" accept=".json,application/json" aria-describedby="r51ActivationHelp"></label>
  <button id="r51Enable" type="button" hidden>Upgrade and enable linked cleaning quotes</button>
  <button id="r51Cancel" type="button" hidden>Cancel upgrade request</button>
 </div>
 <p id="r51Status" role="status" tabindex="-1"></p>
 <p><a href="/workspace/estimate/cleaning/?r51=recover">Open compatibility recovery (read and export only)</a></p>`;
 host.append(panel);
 const el=id=>panel.querySelector("#r51"+id);
 let busy=false,enabled=false,discoveryDone=false,visible=false,prepared,verified,controller,fileDownloadStarted=false;
 const say=(text,focus=false)=>{const r=el("Status");r.textContent=text;if(focus)r.focus({preventScroll:true});};
 function controls(){
  panel.hidden=!visible||enabled;
  el("Prepare").disabled=busy||!usable();
  el("Download").hidden=!prepared;el("Download").disabled=busy;
  el("FileWrap").hidden=!prepared||!fileDownloadStarted;el("File").disabled=busy;
  el("Enable").hidden=!verified;el("Enable").disabled=busy||!usable();
  el("Cancel").hidden=!controller;
 }
 function reset(){
  prepared=verified=undefined;fileDownloadStarted=false;el("File").value="";
 }
 function setEnabled(){
  enabled=true;reset();controls();change();
 }
 function confirmExisting(){
  if(discoveryDone)return;
  discoveryDone=true;
  // Discovery opens an existing DB only, requires its exact marker and
  // never installs a new version or initializes storage.
  openCompatibleCleaningQuoteWorkspace().then(db=>{db.close();setEnabled()}).catch(()=>{});
 }
 async function run(f){
  if(busy)return;
  busy=true;controls();
  try{await f()}catch(e){say(e?.message||"Could not verify the workspace. Nothing was enabled.",true)}
  finally{busy=false;controls()}
 }
 el("Prepare").onclick=()=>run(async()=>{
  if(!usable())throw Error("Save the current cleaning estimate before enabling linked quotes.");
  reset();say("Validating all local stores before preparing the recovery file.");
  prepared=await prepareCleaningQuoteRecovery(date());
  say("Verified "+prepared.counts.documents+" documents and "+prepared.counts.invoices+" tracker entries across "+prepared.counts.stores+" stores. Download the complete file and select it here.",true);
 });
 el("Download").onclick=()=>{
  if(!prepared)return;
  fileDownloadStarted=true;
  sendFile(prepared.raw,"bds-cleaning-quote-before-upgrade.json");controls();
  say("Keep the recovery file securely. It is not encrypted. Select the downloaded file to verify it before upgrading.",true);
 };
 el("File").onchange=()=>run(async()=>{
  verified=undefined;
  if(!prepared||!fileDownloadStarted)return;
  const f=el("File").files[0];if(!f)return;
  assertDocumentBackupSize(f.size);
  verified=await verifyDownloadedCleaningQuoteRecovery(prepared,await f.text(),date());
  say("Ready. Save any work in older Invoice Builder Kit tabs and close those tabs. Upgrading here still does not create a quote.",true);
 });
 el("Enable").onclick=()=>run(async()=>{
  if(!verified||!usable())throw Error("Save the estimate and verify a fresh recovery file.");
  if(!window.confirm("Enable linked cleaning quotes after the verified recovery file is saved? Older Invoice Builder Kit tabs must be closed by you. No quote, invoice or payment will be created now."))return;
  const check=verified;verified=undefined;controller=new AbortController();controls();
  say("Checking saved workspace data. No quote is being created.");
  try{
   await activateCleaningQuoteWorkspace(check,{signal:controller.signal,onState:stage=>{
    if(stage==="blocked")say("Another tab is still open. Save its edits and close that tab yourself, or cancel here. No quote has been saved.",true);
    if(stage==="reviewing")say("Rechecking the exact reviewed workspace.");
    if(stage==="committing"){controller=null;controls();say("Completing only the storage version upgrade. No quote is being created.")}
   }});
   setEnabled();
  }catch(e){
   reset();discoveryDone=false;throw e;
  }finally{controller=null;controls();}
 });
 el("Cancel").onclick=()=>{controller?.abort();};
 return {
  get enabled(){return enabled},
  sync(show){visible=show;controls();if(show)confirmExisting();}
 };
}

export function mountCleaningQuoteRecoveryLane(main,date){
 const node=document.createElement("section");node.className="panel";
 node.innerHTML=`<h1>Cleaning quote workspace recovery</h1>
 <p>This page can only read and export an existing compatible workspace. It does not initialize, upgrade, import, save or delete anything. Do not clear site data to recover older tabs.</p>
 <button id="r51RecoveryExport" type="button">Validate and download complete recovery backup</button>
 <button id="r51RecoveryDocumentBackup" type="button">Download an importable document-library backup</button>
 <p id="r51RecoveryStatus" role="status" tabindex="-1"></p>
 <p><a href="/workspace/estimate/cleaning/">Return to cleaning estimates</a></p>`;
 main?.replaceChildren(node);
 const b=node.querySelector("#r51RecoveryExport"),library=node.querySelector("#r51RecoveryDocumentBackup"),status=node.querySelector("#r51RecoveryStatus");
 const exportCurrent=async complete=>{
  b.disabled=library.disabled=true;status.textContent="Validating current saved data without writing.";
  try{
   const {raw,proof}=await readCompatibleCleaningQuoteRecovery(date());
   if(complete){
    sendFile(raw,"bds-cleaning-quote-recovery.json");
    status.textContent="Complete recovery file prepared for "+proof.documents+" documents and "+proof.invoices+" tracker entries. Keep it securely with the pre-upgrade file.";
   }else{
    sendFile(proof.mainBackup,"bds-cleaning-quote-document-library.json");
    status.textContent="Document-library backup prepared for import in a compatible workspace. Keep the complete recovery file too: ordinary document backups do not include separate review memos or company logo profiles.";
   }
  }catch(e){status.textContent=e?.message||"Could not export this workspace. Nothing changed."}
  finally{b.disabled=library.disabled=false;status.focus({preventScroll:true});}
 };
 b.onclick=()=>exportCurrent(true);library.onclick=()=>exportCurrent(false);
}


export function mountStableRowsActivation(host,{date,usable,change}){
 const panel=document.createElement("section");panel.id="stableRowsStorage";panel.hidden=true;
 panel.innerHTML=`<h3>Stable line allocation storage</h3>
 <p>Keep a downloaded recovery file. This upgrade does not issue a document or change any saved amounts. Close other studio tabs yourself before continuing.</p>
 <button id="stableRowsPrepare" type="button">Prepare complete recovery file</button>
 <button id="stableRowsDownload" type="button" hidden>Download recovery file</button>
 <label id="stableRowsFileWrap" hidden>Verify the downloaded file <input id="stableRowsFile" type="file" accept=".json,application/json"></label>
 <button id="stableRowsEnable" type="button" hidden>Enable stable line allocation</button>
 <button id="stableRowsCancel" type="button" hidden>Cancel waiting</button>
 <p id="stableRowsStatus" role="status" tabindex="-1"></p>
 <p><a href="/workspace/estimate/cleaning/?r51=recover">Open read-only recovery</a></p>`;
 host.append(panel);
 const el=id=>panel.querySelector("#stableRows"+id);
 let visible=false,generation,seen=false,busy=false,prepared,downloaded=false,verified,controller;
 const say=s=>{el("Status").textContent=s;el("Status").focus({preventScroll:true});};
 const controls=()=>{
  panel.hidden=!visible||![5,6].includes(generation);const can=generation===5;
  el("Prepare").hidden=!can;el("Prepare").disabled=busy||!usable();
  el("Download").hidden=!can||!prepared;el("Download").disabled=busy;
  el("FileWrap").hidden=!can||!downloaded;el("File").disabled=busy;
  el("Enable").hidden=!can||!verified;el("Enable").disabled=busy||!usable();
  el("Cancel").hidden=!controller;
 };
 const reset=()=>{prepared=verified=undefined;downloaded=false;el("File").value=""};
 const refresh=async()=>{
  if(!visible||busy)return;seen=true;
  try{const db=await openCompatibleCleaningQuoteWorkspace();generation=db.version;db.close();
   if(generation===6){reset();say("Stable line allocation is enabled on this browser.");}
  }catch{generation=undefined}
  controls();
 };
 const run=async f=>{
  if(busy)return;busy=true;controls();
  try{await f()}catch(e){say(e?.message||"Nothing was enabled.")}
  finally{busy=false;controls()}
 };
 el("Prepare").onclick=()=>run(async()=>{
  if(generation!==5||!usable())throw Error("Save your work and reopen a compatible version-5 workspace.");
  reset();prepared=await prepareStableRowsRecovery(date());
  say("Download the complete recovery file, then select that same file here.");
 });
 el("Download").onclick=()=>{
  if(!prepared||busy||generation!==5)return;
  sendFile(prepared.raw,"bds-stable-rows-before-upgrade.json");downloaded=true;controls();
 };
 el("File").onchange=()=>run(async()=>{
  verified=undefined;
  if(!prepared||!downloaded||generation!==5)return;
  const f=el("File").files?.[0];if(!f)return;
  assertDocumentBackupSize(f.size);
  verified=await verifyDownloadedStableRowsRecovery(prepared,await f.text(),date());
  say("Recovery file verified. Keep it before enabling stable line allocation.");
 });
 el("Enable").onclick=()=>run(async()=>{
  if(!verified||generation!==5||!usable())throw Error("Verify a fresh recovery file before enabling.");
  if(!window.confirm("Enable stable line allocation after saving the verified recovery file? Close other studio tabs first. No document will be issued or changed."))return;
  const ticket=verified;verified=undefined;controller=new AbortController();controls();
  try{
   await activateStableRowsWorkspace(ticket,{date:date(),signal:controller.signal,onState:stage=>{
    if(stage==="blocked")say("Another studio tab is open. Save it and close it yourself, or cancel here.");
    if(stage==="reviewing")say("Rechecking the saved workspace against the downloaded file.");
   }});
   generation=6;reset();say("Stable line allocation is enabled on this browser.");change();
  }catch(e){reset();throw e}
  finally{controller=undefined;controls()}
 });
 el("Cancel").onclick=()=>controller?.abort();
 return {sync(show){visible=show;controls();return show&&!seen?refresh():Promise.resolve()},refresh,get generation(){return generation}};
}

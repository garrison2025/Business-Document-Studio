import {readCleaningQuoteRecovery} from "./r51-generation.mjs";

function sendFile(raw,name){
 const blob=new Blob([raw],{type:"application/json"}),url=URL.createObjectURL(blob),a=document.createElement("a");
 a.href=url;a.download=name;document.body.append(a);a.click();a.remove();
 setTimeout(()=>URL.revokeObjectURL(url),1500);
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
   const {raw,proof}=await readCleaningQuoteRecovery(date());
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

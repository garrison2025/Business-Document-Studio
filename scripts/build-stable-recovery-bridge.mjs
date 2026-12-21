
import {mkdir,writeFile} from "node:fs/promises";
import {dirname,resolve,join} from "node:path";
import {createHash} from "node:crypto";
const exact=["core/advance-payment.mjs","core/backup.mjs","core/calculations.mjs","core/company-brand-profiles.mjs","core/correction-draft.mjs","core/document-backup.mjs","core/document-details.mjs","core/document-logo.mjs","core/documents.mjs","core/industry-config.mjs","core/industry-workflow.mjs","core/industry.mjs","core/invoice-styles.mjs","core/ledger.mjs","core/library.mjs","core/operation-workflow.mjs","core/operations.mjs","core/quote-lifecycle.mjs","core/r51-recovery.mjs","core/r51-storage-compat.mjs","core/sealed-note-archive.mjs","core/templates.mjs","core/tracker.mjs","core/work-workflow.mjs","index.html","start.mjs","workspace-reader.mjs"];
export function planStableRecoveryBridge(stage,assets){
 const base=resolve(stage,"workspace","stable-recovery-bridge");
 if(!assets||Object.keys(assets).sort().join("\n")!==exact.join("\n"))throw Error("Unexpected recovery source graph.");
 const files=exact.map(path=>{
  const data=assets[path];if(typeof data!=="string"||!data)throw Error("Missing "+path);
  return {path,output:join(base,path),data,hash:createHash("sha256").update(data).digest("hex")};
 });
 return {base,files};
}
export async function stageStableRecoveryBridge(stage,assets){
 const plan=planStableRecoveryBridge(stage,assets);
 // No old asset can be replaced: create the isolated route once and fail closed
 // on a previously existing target. Run against a fresh unpublished artifact.
 await mkdir(plan.base);
 for(const f of plan.files){
  if(dirname(f.output)!==plan.base)await mkdir(dirname(f.output),{recursive:true});
  await writeFile(f.output,f.data,{flag:"wx"});
 }
 return plan.files.map(({path,hash})=>({path,hash}));
}


import {mkdir,readFile,writeFile} from "node:fs/promises";
import {dirname,resolve,join} from "node:path";
import {fileURLToPath} from "node:url";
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

const sourceOrder=["index.html","start.mjs","workspace-reader.mjs","core/r51-recovery.mjs","core/r51-storage-compat.mjs","core/document-backup.mjs","core/company-brand-profiles.mjs","core/sealed-note-archive.mjs","core/calculations.mjs","core/library.mjs","core/advance-payment.mjs","core/tracker.mjs","core/work-workflow.mjs","core/quote-lifecycle.mjs","core/operation-workflow.mjs","core/industry-workflow.mjs","core/documents.mjs","core/industry-config.mjs","core/backup.mjs","core/document-logo.mjs","core/correction-draft.mjs","core/ledger.mjs","core/document-details.mjs","core/operations.mjs","core/industry.mjs","core/invoice-styles.mjs","core/templates.mjs"];
export const stableRecoveryManifest="e5ff67f88875d82332035f15a7f3d77617ebb0623ab89f79c427418e718f0583";
const sha=bytes=>createHash("sha256").update(bytes).digest("hex");
export async function readStableRecoveryAssets(root=fileURLToPath(new URL("../src/stable-recovery-bridge/",import.meta.url))){
 const assets=Object.fromEntries(await Promise.all(sourceOrder.map(async p=>[p,await readFile(join(root,p),"utf8")])));
 const manifest=Object.fromEntries(sourceOrder.map(p=>[p,{bytes:Buffer.byteLength(assets[p]),sha256:sha(assets[p])}]));
 if(sha(JSON.stringify(manifest))!==stableRecoveryManifest)throw Error("Read-only recovery source manifest changed; review required.");
 return assets;
}

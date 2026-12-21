import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {createServer} from "node:http";
import {readFile} from "node:fs/promises";
import {resolve,join} from "node:path";
import {checkStableRecoveryBridge} from "./check-stable-recovery-bridge.mjs";
const names=["index.html","start.mjs","workspace-reader.mjs","core/r51-recovery.mjs","core/r51-storage-compat.mjs","core/document-backup.mjs","core/company-brand-profiles.mjs","core/sealed-note-archive.mjs","core/calculations.mjs","core/library.mjs","core/advance-payment.mjs","core/tracker.mjs","core/work-workflow.mjs","core/quote-lifecycle.mjs","core/operation-workflow.mjs","core/industry-workflow.mjs","core/documents.mjs","core/industry-config.mjs","core/backup.mjs","core/document-logo.mjs","core/correction-draft.mjs","core/ledger.mjs","core/document-details.mjs","core/operations.mjs","core/industry.mjs","core/invoice-styles.mjs","core/templates.mjs"];
const fingerprint="e5ff67f88875d82332035f15a7f3d77617ebb0623ab89f79c427418e718f0583";
const sha=bytes=>createHash("sha256").update(bytes).digest("hex");
const prefix="/workspace/stable-recovery-bridge/";
const staged=resolve(process.argv[2]??"dist/site/workspace/stable-recovery-bridge");
const assets=Object.fromEntries(await Promise.all(names.map(async n=>[n,await readFile(join(staged,n))])));
const manifest=Object.fromEntries(names.map(n=>[n,{bytes:assets[n].length,sha256:sha(assets[n])}]));
assert.equal(sha(JSON.stringify(manifest)),fingerprint,"Refusing to test a different or stale recovery bundle.");
if(process.argv.includes("--manifest-only")){console.log(JSON.stringify({assets:names.length,fingerprint,realBrowserExecuted:false}));}
else{
 const {chromium,firefox,webkit}=await import("playwright");
 const native={chromium,firefox,webkit};
 const target=process.argv[3]??"chromium";assert.ok(Object.hasOwn(native,target),"Unknown Playwright browser engine.");
 const server=createServer((req,res)=>{
  const path=new URL(req.url,"http://localhost").pathname;
  if(req.method!=="GET"||!path.startsWith(prefix)){res.writeHead(404).end();return;}
  const key=path.slice(prefix.length)||"index.html",body=assets[key];
  if(!Object.hasOwn(assets,key)){res.writeHead(404).end();return;}
  res.writeHead(200,{"Content-Type":key.endsWith(".mjs")?"text/javascript; charset=utf-8":"text/html; charset=utf-8","Cache-Control":"no-store","X-Robots-Tag":"noindex, nofollow","Referrer-Policy":"no-referrer","Content-Security-Policy":"default-src 'none'; script-src 'self'; base-uri 'none'; connect-src 'none'; form-action 'none'; frame-ancestors 'none'; object-src 'none'"}).end(body);
 });
 await new Promise((ok,fail)=>{server.once("error",fail);server.listen(0,"127.0.0.1",ok);});
 try{
  const browser=await native[target].launch({headless:true});
  try{
   const outcome=await checkStableRecoveryBridge(browser,"http://127.0.0.1:"+server.address().port);
   console.log(JSON.stringify({native:true,target,browserVersion:browser.version(),fingerprint,outcome}));
  }finally{await browser.close();}
 }finally{await new Promise(ok=>server.close(ok));}
}

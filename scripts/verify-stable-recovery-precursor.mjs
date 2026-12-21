
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {createServer} from "node:http";
import {readFile} from "node:fs/promises";
import {resolve,sep} from "node:path";
import {checkStableRecoveryBridge} from "./check-stable-recovery-precursor.mjs";
import {readStableRecoveryAssets,stableRecoveryManifest} from "./build-stable-recovery-bridge.mjs";
const head=await readStableRecoveryAssets();
const output=resolve(process.argv[2]??"dist/site");
const headers=await readFile(resolve(output,"_headers"),"utf8");
assert.match(headers,/^\/\*\n/);
assert.match(headers,/X-Robots-Tag: noindex, nofollow/);assert.match(headers,/connect-src 'none'/);
const prefix="workspace/stable-recovery-bridge/";
const sha=x=>createHash("sha256").update(x).digest("hex");
for(const [rel,data] of Object.entries(head)){const f=resolve(output,prefix+rel);const raw=await readFile(f);assert.equal(sha(raw),sha(data),rel);}
if(process.argv.includes("--manifest-only"))console.log(JSON.stringify({stagedAssets:Object.keys(head).length,stableRecoveryManifest,nativeBrowsers:false}));
else{
 const {chromium,firefox,webkit}=await import("playwright");
 const types={chromium,firefox,webkit},select=process.argv[3]??"all";
 assert.ok(select==="all"||Object.hasOwn(types,select));
 const server=createServer(async(req,res)=>{
  try{
   assert.equal(req.method,"GET");
   const reqPath=new URL(req.url,"http://localhost").pathname;
   const file=resolve(output,"."+reqPath+(reqPath.endsWith("/")?"index.html":""));
   assert.ok(file.startsWith(output+sep));
   const data=await readFile(file);
   res.writeHead(200,{"Content-Type":file.endsWith(".mjs")?"text/javascript; charset=utf-8":file.endsWith(".html")?"text/html; charset=utf-8":file.endsWith(".css")?"text/css; charset=utf-8":"application/octet-stream","Cache-Control":"no-store","X-Robots-Tag":"noindex, nofollow","Referrer-Policy":"no-referrer","Content-Security-Policy":"default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; font-src 'self'; base-uri 'none'; connect-src 'none'; form-action 'none'; frame-ancestors 'none'; object-src 'none'"}).end(data);
  }catch{res.writeHead(404).end();}
 });
 await new Promise((ok,fail)=>{server.once("error",fail);server.listen(0,"127.0.0.1",ok);});
 try{
  const url="http://127.0.0.1:"+server.address().port;
  for(const key of select==="all"?Object.keys(types):[select]){
   const b=await types[key].launch({headless:true});
   try{
    const report=await checkStableRecoveryBridge(b,url);
    console.log(JSON.stringify({engine:key,version:b.version(),native:true,stableRecoveryManifest,report}));
   }finally{await b.close();}
  }
 }finally{await new Promise(ok=>server.close(ok));}
}

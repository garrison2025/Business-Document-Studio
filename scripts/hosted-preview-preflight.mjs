import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {lstat,readFile,realpath} from "node:fs/promises";
import {isIP} from "node:net";
import {join,resolve,sep} from "node:path";
import {pathToFileURL} from "node:url";

export function hostedOrigins(env) {
 const origin=(name)=>{
  const raw=env[name];
  assert.ok(typeof raw==="string"&&/^https:\/\/[^/?#\\\s]+\/?$/i.test(raw),name+" must be an explicit HTTPS origin without credentials, path, query or fragment");
  const u=new URL(raw),host=u.hostname.toLowerCase().replace(/\.$/,"");
  assert.ok(!u.username&&!u.password&&!u.port&&host===u.hostname&&!isIP(host.replace(/^\[|\]$/g,""))&&host.includes(".")&&!/\.(?:localhost|local)$/.test(host),name+" must be a named hosted HTTPS origin (default port only)");
  return u;
 };
 const pub=origin("BDS_PUBLIC_PREVIEW_ORIGIN"),priv=origin("BDS_PRIVATE_PREVIEW_ORIGIN");
 assert.notEqual(pub.origin,priv.origin,"Public and private preview origins must differ");
 return {pub,priv};
}

export async function verifyHostedPreview({pub,priv},base="dist") {
 const paths=["public-preview","private-preview"].map(d=>join(base,d));
 const dirs=await Promise.all(paths.map(async d=>{
  assert.ok((await lstat(d)).isDirectory(),d+" must be its own output directory");
  return realpath(d);
 }));
 assert.ok(dirs[0]!==dirs[1]&&!dirs[0].startsWith(dirs[1]+sep)&&!dirs[1].startsWith(dirs[0]+sep),"Distinct, non-nested output directories required");
 for(const d of dirs){
  const h=await readFile(join(d,"_headers"),"utf8");
  assert.match(h,/^\/\*\n(?:^[ \t]+[^\n]+\n)*?^[ \t]*X-Robots-Tag: noindex, nofollow[ \t]*$/m,d+" missing preview-wide noindex");
 }
 assert.match(await readFile(join(dirs[1],"_headers"),"utf8"),/\bscript-src 'self';/,"Private preview must constrain scripts to its origin");
 const routes=JSON.parse(await readFile(new URL("../src/config/routes.json",import.meta.url),"utf8")).filter(r=>r.renderer!=="specialized");
 assert.equal(new Set(routes.map(r=>r.path)).size,80,"Frozen private entry count changed");
 for(const {path} of routes){
  const html=await readFile(join(dirs[0],path,"index.html"),"utf8");
  const links=[...html.matchAll(/<a\b[^>]*\bhref="([^"]+)"[^>]*>Open private tool<\/a>/g)];
  assert.equal(links.length,1,path+" must have one private entry");
  assert.equal(links[0][1],priv.origin+path,path+" does not point to its configured private HTTPS origin");
  for(const dir of dirs){
   const page=dir===dirs[0]?html:await readFile(join(dir,path,"index.html"),"utf8");
   assert.match(page,/<meta name="robots" content="noindex,nofollow">/,dir+path);
  }
 }
 return {publicOrigin:pub.origin,privateOrigin:priv.origin,verifiedPrivateLinks:routes.length,deployed:false};
}

if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 const origins=hostedOrigins(process.env);
 if(process.argv[2]==="--build"){
  for(const script of ["build-preview.mjs","build-public-preview.mjs"]){
   const r=spawnSync(process.execPath,["scripts/"+script],{stdio:"inherit",env:{...process.env,BDS_PRIVATE_PREVIEW_ORIGIN:origins.priv.origin}});
   if(r.error)throw r.error;
   if(r.status!==0)process.exit(r.status??1);
  }
 }
 console.log(JSON.stringify(await verifyHostedPreview(origins)));
}

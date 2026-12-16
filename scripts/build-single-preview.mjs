import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {cp,mkdir,mkdtemp,readdir,readFile,rename,rm,stat,symlink,writeFile} from "node:fs/promises";
import {join,relative,resolve} from "node:path";
const bridge="https://workspace-build.invalid",workspace="/workspace",output="dist/single-preview";
async function files(dir){
 return (await Promise.all((await readdir(dir,{withFileTypes:true})).map(e=>{
  assert.ok(e.isDirectory()||e.isFile(),"Invalid artifact "+e.name);
  const p=join(dir,e.name);
  return e.isDirectory()?files(p):[p];
 }))).flat();
}
await mkdir("dist",{recursive:true});
const scratch=await mkdtemp("dist/.single-preview-"),stage=join(scratch,"site"),privateStage=join(stage,workspace);
const read=f=>readFile(f,"utf8");
try{
 await symlink(resolve("src"),join(scratch,"src"),"dir");
 for(const script of ["build-preview.mjs","build-public-preview.mjs"]){
  const r=spawnSync(process.execPath,[resolve("scripts",script)],{cwd:scratch,stdio:"inherit",env:{...process.env,BDS_PRIVATE_PREVIEW_ORIGIN:bridge}});
  if(r.error)throw r.error;
  if(r.status!==0)throw Error(script+" failed (exit "+r.status+")");
 }
 await cp(join(scratch,"dist/public-preview"),stage,{recursive:true,force:false,errorOnExist:true});
 const publicFiles=await files(stage);
 await cp(join(scratch,"dist/private-preview"),privateStage,{recursive:true,force:false,errorOnExist:true});
 for(const f of publicFiles.filter(f=>f.endsWith(".html"))){
  let h=await read(f);
  assert.doesNotMatch(h,/<script\b|<iframe\b|<form\b|<base\b/i,relative(stage,f));
  h=h.replaceAll('href="'+bridge+'/','href="'+workspace+'/')
   .replaceAll("Private editor on a separate origin","Browser-local editor on this site")
   .replaceAll("Opens the isolated workspace.","Opens the browser-local workspace.");
  assert.ok(!h.includes(bridge),relative(stage,f)+" unresolved private origin");
  await writeFile(f,h);
 }
 for(const f of (await files(privateStage)).filter(f=>f.endsWith(".html"))){
  let h=(await read(f)).replace(/\b(href|src|action)="\/(?!\/)/g,'$1="'+workspace+'/');
  assert.doesNotMatch(h,/<base\b|\b(?:href|src|action)="\/\//i,relative(stage,f));
  h=h.replace('<nav aria-label="Workspace tools">','<nav aria-label="Workspace tools"><a href="/">Public tool directory</a>');
  await writeFile(f,h);
 }
 for(const k of ["_headers","robots.txt"])await rm(join(privateStage,k),{force:true});
 await writeFile(join(stage,"_headers"),"/*\n  Content-Security-Policy: default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; font-src 'self'; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'\n  Referrer-Policy: no-referrer\n  X-Content-Type-Options: nosniff\n  X-Frame-Options: DENY\n  X-Robots-Tag: noindex, nofollow\n  Permissions-Policy: camera=(), microphone=(), geolocation=()\n");
 await writeFile(join(stage,"robots.txt"),"User-agent: *\nDisallow:\n");
 const routes=JSON.parse(await readFile("src/config/routes.json","utf8")).map(r=>r.path);
 assert.equal(new Set(routes).size,70);
 for(const p of routes){
  const h=await read(join(stage,p,"index.html"));
  assert.equal(h.split('href="'+workspace+p+'">Open private tool</a>').length,2,p+" private entry");
  assert.ok((await stat(join(privateStage,p,"index.html"))).isFile(),workspace+p);
 }
 const root=resolve(stage),origin="https://preview.invalid";
 for(const f of (await files(stage)).filter(f=>f.endsWith(".html"))){
  const p="/"+relative(stage,f).replace(/(^|\/)index\.html$/,"$1"),html=await read(f);
  assert.match(html,/<meta name="robots" content="noindex,nofollow">/,p);
  for(const m of html.matchAll(/\b(?:href|src|action)="([^"]+)"/g)){
   const u=new URL(m[1],origin+p);
   assert.equal(u.origin,origin,p+" unsupported origin");
   const dest=resolve(root,"."+u.pathname+(u.pathname.endsWith("/")?"index.html":""));
   assert.ok(dest.startsWith(root+"/")&&(await stat(dest)).isFile(),p+" broken target "+u.pathname);
  }
 }
 await rm(output,{recursive:true,force:true});
 await rename(stage,output);
 console.log("Single-host noindex preview: 70 public and 70 workspace routes. No deployment performed.");
}finally{await rm(scratch,{recursive:true,force:true})}

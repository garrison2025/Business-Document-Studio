import {firstWaveRoutes} from "../src/config/v14-first-wave.mjs";
import {normalV15Pairs} from "../src/config/v15-route-pairs.mjs";
import {buildV15Bol} from "../src/public/build-v15-bol.mjs";
import {buildV15InvoiceES} from "../src/public/build-v15-invoice-es.mjs";
import {buildV15ReceiptES} from "../src/public/build-v15-receipt-es.mjs";
import {supportFooter,spanishSupportFooter,supportPage,supportPaths} from "../src/public/support-pages.mjs";
import {verifyLibraryIndex} from "./library-search-index.mjs";
import {assembleA7s} from "./assemble-a7s-ui.mjs";
import assert from "node:assert/strict";
import {ledgerHome} from "../src/public/d1-home.mjs";
import {spawnSync} from "node:child_process";
import {cp,mkdir,mkdtemp,readdir,readFile,rename,rm,stat,symlink,writeFile} from "node:fs/promises";
import {join,relative,resolve} from "node:path";
const bridge="https://workspace-build.invalid",workspace="/workspace",output="dist/site";
async function files(dir){
 return (await Promise.all((await readdir(dir,{withFileTypes:true})).map(e=>{
  assert.ok(e.isDirectory()||e.isFile(),"Invalid artifact "+e.name);
  const p=join(dir,e.name);
  return e.isDirectory()?files(p):[p];
 }))).flat();
}
await mkdir("dist",{recursive:true});
const scratch=await mkdtemp("dist/.single-preview-"),stage=join(scratch,"site"),privateStage=join(stage,workspace);
const routesForBuild=new Set(JSON.parse(await readFile("src/config/routes.json","utf8")).map(r=>r.path));
const additions=new Set(firstWaveRoutes.map(r=>r.path));
assert.equal(additions.size,firstWaveRoutes.length);
assert.ok(firstWaveRoutes.every(r=>!r.indexable&&!routesForBuild.has(r.path)));
const read=f=>readFile(f,"utf8");
try{
 await symlink(resolve("src"),join(scratch,"src"),"dir");
 for(const script of ["build-preview.mjs","build-public-preview.mjs"]){
  const r=spawnSync(process.execPath,[resolve("scripts",script)],{cwd:scratch,encoding:"utf8",env:{...process.env,BDS_PRIVATE_PREVIEW_ORIGIN:bridge}});
  if(r.error)throw r.error;
  if(r.status!==0){process.stderr.write((r.stdout||"")+(r.stderr||""));throw Error(script+" failed (exit "+r.status+")");}
 }
 await cp(join(scratch,"dist/public-preview"),stage,{recursive:true,force:false,errorOnExist:true});
 const publicFiles=await files(stage);
 await cp("src/public/d1.css",join(stage,"d1.css"),{force:false,errorOnExist:true});
 await cp("src/public/template-catalog.mjs",join(stage,"template-catalog.mjs"),{force:false,errorOnExist:true});
 await cp(join(scratch,"dist/private-preview"),privateStage,{recursive:true,force:false,errorOnExist:true});
 for(const f of publicFiles.filter(f=>f.endsWith(".html"))){
  let h=await read(f);
  assert.doesNotMatch(h,/<script\b|<iframe\b|<form\b|<base\b/i,relative(stage,f));
  h=h.replaceAll('href="'+bridge+'/','href="'+workspace+'/')
   .replaceAll("Development preview · No advertising · No indexing · Private editor on a separate origin","Document Studio · Browser-local tools · No advertising")
   .replaceAll("Development preview. Opens the isolated workspace. No document data is passed in the link.","Open the editor on this site. Your document data stays in this browser and is not passed in the link.")
   .replaceAll("Development preview; verify the document before use.","Verify the document before use.")
   .replaceAll(">Open private tool</a>",">Open in workspace</a>")
   .replace('class="brand" href="/">Document Studio</a>','class="brand" href="/">Business Document Studio</a>');
  if(f===join(stage,"index.html")){
   assert.match(h,/<section class="hero home-hero">[\s\S]*?<\/section>/);
   h=h.replace(/<section class="hero home-hero">[\s\S]*?<\/section>/,()=>ledgerHome())
    .replace('<html lang="en">','<html lang="en" data-d1="home">')
    .replace('</head>','<link rel="stylesheet" href="/d1.css"></head>');
   assert.doesNotMatch(h,/<script\b|<iframe\b|<form\b|<base\b/i);
  }else{
   h=h.replace('<html lang="en">','<html lang="en" data-d1="public">')
    .replace('</head>','<link rel="stylesheet" href="/d1.css"></head>');
  }
  if(f===join(stage,"invoice-templates","index.html")){
   h=h.replace("</head>",'<script type="module" src="/template-catalog.mjs"></script></head>');
  }
  assert.ok(!h.includes(bridge),relative(stage,f)+" unresolved private origin");
  await writeFile(f,h);
 }
 for(const f of (await files(privateStage)).filter(f=>f.endsWith(".html"))){
  let h=(await read(f)).replace(/\b(href|src|action)="\/(?!\/)/g,'$1="'+workspace+'/');
  assert.doesNotMatch(h,/<base\b|\b(?:href|src|action)="\/\//i,relative(stage,f));
  const toolPath="/"+relative(privateStage,f).replace(/(^|\/)index\.html$/,"$1");
  h=h.replaceAll(" / DEVELOPMENT PREVIEW","")
   .replaceAll("<div>Document Studio<small>","<div>Business Document Studio<small>")
   .replaceAll("Development only. No payment or acceptance recorded. No documents sent.","No payment or acceptance is recorded unless you explicitly confirm it. No documents are sent.")
   .replaceAll("Development preview · Invoice, estimate and quote only.","Invoice, estimate and quote only.")
   .replaceAll("Do not use real personal data during development tests.","Keep backup files private; they are not encrypted.");
  if(["/","/invoice-generator/","/estimate-generator/","/quote-generator/"].includes(toolPath)){
   h=h.replace('<html lang="en">','<html lang="en" data-d1="editor">')
    .replace('</head>','<link rel="stylesheet" href="/d1.css"></head>');
  }else if(toolPath!=="/404.html"){
   h=h.replace('<html lang="en">','<html lang="en" data-d1="workspace">')
    .replace('</head>','<link rel="stylesheet" href="/d1.css"></head>');
  }else{
   h=h.replace('<html lang="en">','<html lang="en" data-d1="public">')
    .replace('</head>','<link rel="stylesheet" href="/d1.css"></head>');
  }
  const pageBack=(routesForBuild.has(toolPath)||additions.has(toolPath))?'<a href="'+toolPath+'">Back to this tool</a>':"";
  h=h.replace('<nav aria-label="Workspace tools">','<nav aria-label="Workspace tools"><a href="/">Public tool directory</a>'+pageBack);
  await writeFile(f,h);
 }
 for(const k of ["_headers","robots.txt"])await rm(join(privateStage,k),{force:true});
 await writeFile(join(stage,"_headers"),"/*\n  Content-Security-Policy: default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; font-src 'self'; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'\n  Referrer-Policy: no-referrer\n  X-Content-Type-Options: nosniff\n  X-Frame-Options: DENY\n  X-Robots-Tag: noindex, nofollow\n  Permissions-Policy: camera=(), microphone=(), geolocation=()\n");
 await writeFile(join(stage,"robots.txt"),"User-agent: *\nDisallow:\n");
 assert.equal(routesForBuild.size,70);
 for(const p of [...routesForBuild,...additions]){
  const h=await read(join(stage,p,"index.html"));
  assert.equal(h.split('href="'+workspace+p+'">Open in workspace</a>').length,2,p+" private entry");
  assert.ok((await stat(join(privateStage,p,"index.html"))).isFile(),workspace+p);
 }
 const v15Public=new Set([...routesForBuild,...additions]),v15Private=new Set([...v15Public].map(path=>workspace+path));
 for(const entry of normalV15Pairs){
  assert.match(entry.path,/^\/(?:[a-z0-9-]+\/)+$/);
  assert.match(entry.workspacePath,/^\/workspace\/(?:[a-z0-9-]+\/)+$/);
  assert.ok(entry.indexable===false&&!v15Public.has(entry.path),entry.id);
  v15Public.add(entry.path);v15Private.add(entry.workspacePath);
  if(entry.id==="P84")await buildV15Bol(stage,entry);
  else if(entry.id==="P83")await buildV15ReceiptES(stage,entry);
  else if(entry.id==="P81"||entry.id==="P82")await buildV15InvoiceES(stage,entry);
  else throw Error("Unimplemented V15 normal route "+entry.id);
  const html=await read(join(stage,entry.path,"index.html"));
  assert.match(html,/<meta name="robots" content="noindex,nofollow">/,entry.id);
  const filterScript='<script src="./p82.js" defer></script>';
  const publicMarkup=entry.id==="P82"?html.replace(filterScript,""):html;
  if(entry.id==="P82")assert.equal(html.split(filterScript).length,2,"P82 exact same-origin filter module");
  assert.doesNotMatch(publicMarkup,/<script\b|<form\b|<iframe\b|\bhreflang=/i,entry.id);
  const query=entry.editorQuery??"";
  assert.equal(query,entry.locale==="es-US"?"?lang=es-US":"",entry.id+" explicit locale");
  assert.ok(html.includes('href="'+entry.workspacePath+query+'"'),entry.id+" private link");
  const title=entry.title.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;");
  assert.ok(html.includes("<title>"+title+"</title>"),entry.id+" exact title");
  assert.ok((await stat(join(stage,entry.workspacePath,"index.html"))).isFile(),entry.id+" private workspace");
 }
 await verifyLibraryIndex(stage);
 await assembleA7s(stage);
 // Public support links are local, not injected into exported documents.
 for(const f of (await files(stage)).filter(f=>f.endsWith(".html")&&!f.startsWith(privateStage+"/"))){
  let h=await read(f);
  h=h.replace(/<footer\b[^>]*>[\s\S]*?<\/footer>/i,"");
  await writeFile(f,h.replace("</body>",(/<html\b[^>]*\blang="es-US"/.test(h)?spanishSupportFooter():supportFooter())+"</body>"));
 }
 for(const path of supportPaths){
  const dest=join(stage,path);await mkdir(dest,{recursive:true});
  await writeFile(join(dest,"index.html"),supportPage(path));
 }
 const root=resolve(stage),origin="https://preview.invalid";
 for(const f of (await files(stage)).filter(f=>f.endsWith(".html"))){
  const p="/"+relative(stage,f).replace(/(^|\/)index\.html$/,"$1"),html=await read(f);
  assert.match(html,/<meta name="robots" content="noindex,nofollow">/,p);
  for(const m of html.matchAll(/\b(?:href|src|action)="([^"]+)"/g)){
   const u=new URL(m[1],origin+p);
   if(p==="/contact/"&&m[1]==="https://github.com/garrison2025/Business-Document-Studio")continue;
   assert.equal(u.origin,origin,p+" unsupported origin");
   const dest=resolve(root,"."+u.pathname+(u.pathname.endsWith("/")?"index.html":""));
   assert.ok(dest.startsWith(root+"/")&&(await stat(dest)).isFile(),p+" broken target "+u.pathname);
  }
 }
 await rm(output,{recursive:true,force:true});
 await rename(stage,output);
 console.log("Business Document Studio build (indexing off): 70 frozen public/workspace route pairs + "+additions.size+" approved V14 pair(s) + "+normalV15Pairs.length+" implemented V15 route(s); "+v15Public.size+" core public / "+v15Private.size+" distinct core private paths. Deployment not performed.");
}finally{await rm(scratch,{recursive:true,force:true})}

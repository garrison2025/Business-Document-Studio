import {publishIndex} from "./publish-index.mjs";
import {identify,email,previous,origin as official} from "./site-identity.mjs";
import {editorialAudit} from "./editorial-audit.mjs";
import {fieldNotes} from "../src/config/field-notes.mjs";
import {illustrate} from "./industry-sheets.mjs";
import {linkFinalFour,finalFour} from "../src/public/final-four-pages.mjs";
import {readStableRecoveryAssets,stageStableRecoveryBridge} from "./build-stable-recovery-bridge.mjs";
import {supportFooter,supportPage,supportPaths} from "../src/public/support-pages.mjs";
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
const routesForBuild=new Set(JSON.parse(await readFile("src/config/routes.json","utf8")).filter(r=>r.renderer!=="specialized").map(r=>r.path));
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
  const pageBack=routesForBuild.has(toolPath)?'<a href="'+toolPath+'">Back to this tool</a>':"";
  h=h.replace('<nav aria-label="Workspace tools">','<nav aria-label="Workspace tools"><a href="/">Public tool directory</a>'+pageBack);
  await writeFile(f,h);
 }
 for(const k of ["_headers","robots.txt"])await rm(join(privateStage,k),{force:true});
 await writeFile(join(stage,"_headers"),"/*\n  Content-Security-Policy: default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; font-src 'self'; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'\n  Referrer-Policy: no-referrer\n  X-Content-Type-Options: nosniff\n  X-Frame-Options: DENY\n  X-Robots-Tag: noindex, nofollow\n  Permissions-Policy: camera=(), microphone=(), geolocation=()\n");
 await writeFile(join(stage,"robots.txt"),"User-agent: *\nDisallow:\n");
 assert.equal(routesForBuild.size,80);
 for(const p of routesForBuild){
  const h=await read(join(stage,p,"index.html"));
  assert.equal(h.split('href="'+workspace+p+'">Open in workspace</a>').length,2,p+" private entry");
  assert.ok((await stat(join(privateStage,p,"index.html"))).isFile(),workspace+p);
 }
 await verifyLibraryIndex(stage);
 await assembleA7s(stage);
 await linkFinalFour(stage);
 await illustrate(stage);
 // Public support links are local, not injected into exported documents.
 for(const f of (await files(stage)).filter(f=>f.endsWith(".html")&&!f.startsWith(privateStage+"/"))){
  let h=await read(f);
  h=h.replace(/<footer\b[^>]*>[\s\S]*?<\/footer>/i,"");
  const footer=/<html\b[^>]*lang="es-US"/i.test(h)?supportFooter()
   .replace("Browser-local tools","Herramientas locales").replace("Site information","Información del sitio")
   .replace(">About<",">Acerca de<").replace(">Privacy<",">Privacidad<").replace(">Terms of use<",">Condiciones<")
   .replace(">Help<",">Ayuda<").replace(">Contact<",">Contacto<"):supportFooter();
  await writeFile(f,h.replace("</body>",footer+"</body>"));
 }
 for(const path of supportPaths){
  const dest=join(stage,path);await mkdir(dest,{recursive:true});
  await writeFile(join(dest,"index.html"),supportPage(path));
 }
 // Add only the verified, noindex, same-origin recovery package. Existing editors and stored generations are unchanged.
 for(const asset of await readdir("src/public/identity"))await cp(join("src/public/identity",asset),join(stage,asset),{force:false,errorOnExist:true});
 await stageStableRecoveryBridge(stage,await readStableRecoveryAssets());
 for(const [id,p,parent] of finalFour){
  const html=await read(join(stage,p,"index.html")),back=await read(join(stage,parent,"index.html"));assert.ok(back.includes('href="'+p+'"'),id+" missing final inbound link");assert.ok(html.includes('href="'+workspace+p+'"'),id+" missing workspace");assert.ok((await stat(join(privateStage,p,"index.html"))).isFile(),id+" missing private tool");
 }
 const root=resolve(stage),origin="https://preview.invalid";
 const composers=new Set(["/workspace/","/workspace/invoice-generator/","/workspace/quote-generator/","/workspace/estimate-generator/"]);
 for(const f of (await files(stage)).filter(f=>f.endsWith(".html"))){
  const p="/"+relative(stage,f).replace(/(^|\/)index\.html$/,"$1"),html=identify(await read(f),p);
  if(!p.startsWith("/workspace/")&&p!=="/404.html"){
   assert.deepEqual(html.match(/<link rel="canonical"[^>]*>/g),['<link rel="canonical" href="'+official+p+'">'],p);
  }
  await writeFile(f,html);
  assert.match(html,/<meta name="robots" content="noindex,nofollow">/,p);
  // Check the final served DOM contract, after every engine and A7s transform.
  const scripts=(html.match(/<script\b[^>]*\bsrc="\/workspace\/studio\.mjs"/g)||[]).length;
  assert.equal(scripts,composers.has(p)?1:0,p+" document engine loading contract");
  if(scripts){
   for(const id of ["main-content","documentPanel","downloadPreImport","downloadFreightRecovery"])
    assert.equal((html.match(new RegExp('\\bid="'+id+'"',"g"))||[]).length,1,p+" required document control "+id);
   assert.match(html,/<main\b[^>]*\bid="main-content"[^>]*\binert\b/,p+" must remain inert until the engine binds");
   assert.match(html,/<button\b[^>]*id="downloadFreightRecovery"[^>]*type="button"[^>]*>[^<]+<\/button>/,p+" usable recovery button");
  }
  for(const m of html.matchAll(/\b(?:href|src|action)="([^"]+)"/g)){
   if(p==="/contact/"&&m[1]==="mailto:"+email)continue;
   if(p==="/help/"&&[previous+"/workspace/",official+"/workspace/"].includes(m[1]))continue;
   if(m[1]===official+p && html.includes('<link rel="canonical" href="'+m[1]+'">'))continue;
   if(m[1].startsWith(official+"/")&&["en-US","es-US"].some(lang=>html.includes('hreflang="'+lang+'" href="'+m[1]+'"'))){
    assert.ok((await stat(join(stage,new URL(m[1]).pathname,"index.html"))).isFile());
    continue;
   }
   const u=new URL(m[1],origin+p);
   if(p==="/contact/"&&["https://github.com/garrison2025/Business-Document-Studio","https://github.com/garrison2025/Business-Document-Studio/issues/new"].includes(m[1]))continue;
   if(m[0].startsWith('href=') && m[1]===fieldNotes[p]?.source && u.protocol==="https:" && html.includes('<a href="'+m[1]+'" rel="noreferrer">'))continue;
   assert.equal(u.origin,origin,p+" unsupported origin");
   const dest=resolve(root,"."+u.pathname+(u.pathname.endsWith("/")?"index.html":""));
   assert.ok(dest.startsWith(root+"/")&&(await stat(dest)).isFile(),p+" broken target "+u.pathname);
  }
 }
 await editorialAudit(stage);
 const release=process.env.IBK_RELEASE==="1"||(process.env.CF_PAGES==="1"&&process.env.CF_PAGES_BRANCH==="main");
 if(release)await publishIndex(stage);
 await rm(output,{recursive:true,force:true});
 await rename(stage,output);
 // Release checks run before the separate preview build. Keep the manifest outside the published site.
 await cp(join(scratch,"dist/page-routing-audit.json"),"dist/page-routing-audit.json");
 console.log("Invoice Builder Kit build (indexing "+(release?"87 public pages":"off")+"): 86 public and 86 workspace routes. Cloudflare Pages static output; deployment not performed.");
}finally{await rm(scratch,{recursive:true,force:true})}

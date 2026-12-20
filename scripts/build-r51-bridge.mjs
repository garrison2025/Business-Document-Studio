import assert from "node:assert/strict";
import {copyFile,mkdir,readFile,writeFile} from "node:fs/promises";
import {createHash} from "node:crypto";
import {join,relative,posix} from "node:path";
const src=new URL("../src/r51-bridge/",import.meta.url),hash=s=>createHash("sha256").update(s).digest("hex");
const legacyModules=["calculator","industry","operations","settlements","studio","templates","tracker","workspace-menu"].map(n=>"/workspace/"+n+".mjs");
const sharedPureCore=["advance-payment","backup","calculations","company-brand-profiles","correction-draft","document-details","document-logo","documents","invoice-styles","ledger","library","operation-workflow","operations","quote-lifecycle","sealed-note-archive","templates","tracker","work-workflow"].map(n=>n+".mjs");
const ownSource=["r51-generation.mjs","r51-workspace-ui.mjs","core/r51-recovery.mjs","core/r51-storage-compat.mjs"];
const scriptPattern=/<script type="module" src="([^\"]+)"><\/script>/g;
// Apply solely within the assembled private workspace and leave all normal V4 modules untouched.
export async function applyR51Bridge(stage,privateHTML){
 const workspace=join(stage,"workspace"),isolated=join(workspace,"r51-bridge-recovery");
 await mkdir(join(isolated,"core"),{recursive:true});
 for(const n of ownSource)await copyFile(new URL(n,src),join(isolated,n));
 for(const n of sharedPureCore)await copyFile(join(workspace,"core",n),join(isolated,"core",n));
 const overrides=JSON.parse(await readFile(new URL("core-overrides.json",src),"utf8"));
 for(const [name,rule] of Object.entries(overrides)){
  assert.ok(["document-backup.mjs","industry-config.mjs","industry-workflow.mjs","industry.mjs"].includes(name));
  let content=await readFile(join(workspace,"core",name),"utf8");
  assert.equal(hash(content),rule.legacySha256,name+" legacy recovery base changed; revalidate and update the separate bridge reader");
  for(const [from,to] of rule.patches){assert.ok(from);assert.equal(content.split(from).length,2,name+" lost unique recovery context");content=content.replace(from,()=>to);}
  assert.equal(hash(content),rule.readerSha256,name+" recovery derivative changed unexpectedly");await writeFile(join(isolated,"core",name),content);
 }
 await copyFile(new URL("start.mjs",src),join(workspace,"r51-bridge-start.mjs"));
 let wrapped=0,errorPages=0;
 for(const file of privateHTML){
  const url="/"+relative(stage,file).split("\\").join("/");assert.ok(url.startsWith("/workspace/"));
  let html=await readFile(file,"utf8");const tags=[...html.matchAll(scriptPattern)];
  if(url==="/workspace/404.html"){assert.doesNotMatch(html,/<script\b/i);errorPages++;continue;}
  assert.ok(tags.length);assert.equal(tags.length,[...html.matchAll(/<script\b/gi)].length);
  assert.equal([...html.matchAll(/<main(?=\s|>)/g)].length,1);assert.doesNotMatch(html,/modulepreload|rel="preload"\s+as="script"|\bon\w+="/i);
  const urls=tags.map(m=>posix.normalize(posix.join(posix.dirname(url),m[1].startsWith("/")?posix.relative(posix.dirname(url),m[1]):m[1])));
  assert.ok(urls.every(n=>legacyModules.includes(n)),url+" changed its approved legacy editor entry");
  html=html.replace(scriptPattern,"").replace(/<main(?=\s|>)/,"<main hidden inert");
  const boot=urls.map(n=>'<meta name="bds-r51-legacy-module" content="'+n+'">').join("")+'<script type="module" src="/workspace/r51-bridge-start.mjs"></script>';
  assert.ok(html.includes("</head>"));html=html.replace("</head>",boot+"</head>");
  const help='<p id="r51BridgeBootStatus" role="status" tabindex="-1">Checking saved workspace compatibility. Nothing is being upgraded.</p>';
  assert.match(html,/<body(?:\s[^>]+)?>/);html=html.replace(/<body(?:\s[^>]+)?>/,tag=>tag+help);
  await writeFile(file,html);wrapped++;
 }
 assert.equal(wrapped,75);assert.equal(errorPages,1);
}

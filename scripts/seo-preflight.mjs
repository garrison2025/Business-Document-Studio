import {createHash} from "node:crypto";
import {industryRoutes,profiles} from "../src/core/industry-config.mjs";
import {readFile,readdir,writeFile,mkdir,stat} from "node:fs/promises";
import {join} from "node:path";
import assert from "node:assert/strict";
const routes=JSON.parse(await readFile("src/config/routes.json","utf8")),root="dist/public-preview",priv="dist/private-preview",paths=["/",...routes.map(r=>r.path)],read=p=>readFile(p,"utf8");
const unique={title:new Set(),description:new Set(),h1:new Set()},report=[];
const sampleFile=JSON.parse(await readFile("docs/V13_SEARCH_INTENT_SAMPLES_2026-12-18.json","utf8")),sampled=new Map();
for(const sample of sampleFile.samples){
 const r=routes.find(x=>x.path===sample.path);
 assert.ok(r&&r.primaryIntent===sample.query&&!sampled.has(sample.path),sample.path+" sampled query mismatch");
 assert.ok(sample.sources.length>=2&&sample.sources.every(s=>s.url.startsWith("https://")),sample.path+" missing source evidence");
 sampled.set(sample.path,{date:sampleFile.date,method:sampleFile.method,...sample});
}

function value(html,pattern,label){const m=html.match(pattern);assert.ok(m?.[1]?.trim(),label);return m[1]}
for(const path of paths){
 const html=await read(root+path+"index.html"),label=path;
 assert.match(html,/<html lang="en">/);assert.equal((html.match(/<h1>/g)||[]).length,1);
 const title=value(html,/<title>([^<]+)<\/title>/,label+" title"),description=value(html,/<meta name="description" content="([^"]+)"/,label+" description"),h1=value(html,/<h1>([^<]+)<\/h1>/,label+" H1");
 for(const [k,v] of Object.entries({title,description,h1})){assert.ok(!unique[k].has(v),label+" duplicate "+k);unique[k].add(v)}
 assert.equal(value(html,/<meta property="og:description" content="([^"]+)"/,label+" og description"),description);
 assert.equal(value(html,/<meta property="og:title" content="([^"]+)"/,label+" og title"),title.replace(/ \| Document Studio$/,""));
 assert.match(html,/<meta name="robots" content="noindex,nofollow">/);
 assert.doesNotMatch(html,/<link[^>]+rel="canonical"|property="og:url"|<script\b|<form\b|<input\b/i);
 const bc=html.match(/<nav class="crumb"[^>]*>([\s\S]*?)<\/nav>/)?.[1];
 if(path!=="/"){assert.ok(bc,label+" breadcrumbs");assert.equal((bc.match(/itemtype="https:\/\/schema.org\/ListItem"/g)||[]).length,3);assert.deepEqual([...bc.matchAll(/itemprop="position" content="(\d+)"/g)].map(m=>m[1]),["1","2","3"]);assert.match(bc,/aria-current="page"/)}
 const anchors=[...html.matchAll(/href="(\/[^"]*)"/g)].map(m=>m[1]);
 for(const href of anchors){const [target,fragment]=href.split("#");const f=root+target+(target.endsWith("/")?"index.html":"");assert.ok((await stat(f)).isFile(),href);if(fragment){const dest=await read(f);assert.ok(dest.includes('id="'+fragment+'"'),label+" broken fragment "+href)}}
 for(const m of html.matchAll(/href="#([^"]+)"/g))assert.ok(html.includes('id="'+m[1]+'"'),label+" broken local anchor "+m[1]);
 if(path==="/rent-receipt/")assert.ok(anchors.includes("/invoice/rental/"),"Link to rent due, not just payment records");
 if(path==="/invoice/rental/")assert.ok(anchors.includes("/rent-receipt/"));
 const examples={
  "/invoice/rental/":["monthly-rent-example","USD 1200.00","USD 325.00"],
  "/estimate/cleaning/":["carpet-cleaning-example","USD 200.00","USD 183.00"]
 }[path];
 if(examples){
  const [primary,first,other]=examples;
  const actions=value(html,/<div class="receipt-actions">([^]*?)<\/div>/,path+" examples");
  const links=[...actions.matchAll(/href="#([^"]+-example)"/g)].map(m=>m[1]);
  assert.deepEqual(links,[primary,"receipt-example"],path+" example order");
  for(const [id,amount] of [[primary,first],["receipt-example",other]]){
   assert.equal(html.split('id="'+id+'"').length,2,id);
   assert.ok(html.split('id="'+id+'"')[1].split("</section>")[0].includes(amount),id+" incorrect example");
  }
 }
 if(path==="/invoice-templates/"){
  const actions=html.match(/<div class="receipt-actions">([^]*?)<\/div>/)?.[1];
  assert.match(actions,/^<a class="primary" href="#by-format">Browse templates by format<\/a>/);
  assert.match(actions,/<a class="secondary" href="#by-industry">Browse templates by industry<\/a>/);
  assert.match(actions,/<a class="secondary" rel="noreferrer" href="https?:[^"]+">Open private tool<\/a>/);
  assert.doesNotMatch(actions,/#receipt-example/);
 }
 if(path==="/invoice-templates/pdf/"){
  const actions=html.match(/<div class="receipt-actions">([^]*?)<\/div>/)?.[1];
  assert.match(actions,/^<a class="primary" download href="\/invoice-templates\/pdf\/example-letter\.pdf">Download sample PDF \(US Letter\)<\/a>/);
  assert.match(actions,/<a class="secondary" href="#pdf-examples">See both sample sizes<\/a>/);
  assert.match(actions,/<a class="secondary" href="#blank-pdf-invoices">Blank and fillable PDFs<\/a>/);
  assert.match(actions,/<a class="secondary" rel="noreferrer" href="https?:[^"]+">Open private tool<\/a>/);
 }
 if(path==="/invoice-templates/google-sheets/"){
  const actions=html.match(/<div class="receipt-actions">([^]*?)<\/div>/)?.[1];
  assert.match(actions,/^<a class="primary" id="formula-workbook-download" download href="\/invoice-templates\/google-sheets\/invoice-template\.xlsx">Download formula XLSX<\/a>/);
  assert.match(actions,/<a class="secondary" rel="noreferrer" href="https?:[^"]+">Open private tool<\/a>/);
  assert.equal((html.match(/\bdownload href="\/invoice-templates\/google-sheets\/invoice-template\.xlsx"/g)||[]).length,1,path+" duplicate formula download");
  assert.match(html,/href="#formula-workbook-download"/);
 }
 const privatePage=await read(priv+path+"index.html");
 assert.match(privatePage,/<meta name="robots" content="noindex,nofollow">/);
 const industry=industryRoutes.find(r=>r.path===path);
 const downloads=[];
 for(const m of html.matchAll(/<a\b([^>]+)>/g)){
  if(!/\bdownload(?:\s|=|$)/.test(m[1]))continue;
  const href=m[1].match(/\bhref="(\/[^"]+\.(?:pdf|docx|xlsx))"/)?.[1];
  if(!href)continue;
  const bytes=await readFile(root+href);
  assert.ok(bytes.subarray(0,href.endsWith(".pdf")?5:4).equals(Buffer.from(href.endsWith(".pdf")?"%PDF-":[80,75,3,4])),label+" invalid download "+href);
  downloads.push({href,bytes:bytes.length,sha256:createHash("sha256").update(bytes).digest("hex")});
 }
 if(industry){
  assert.ok(privatePage.includes('data-preset="'+path+'"'),label+" missing specialized private preset");
  assert.ok(downloads.some(x=>x.href===path+"blank-template.docx"),label+" missing direct editable blank");
  assert.match(html,/FICTIONAL EXAMPLE|Fictional example/,label+" missing labeled sample");
  const fields=html.match(/<h2>Industry details<\/h2><ul>([\s\S]*?)<\/ul>/)?.[1];
  assert.ok(fields,label+" no visible industry fields");
  for(const [,name] of profiles[industry.industry].fields){
   const escaped=name.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;").replaceAll("'","&#39;");
   assert.ok(fields.includes("<li>"+escaped+"</li>"),label+" industry field missing: "+name);
  }
 }
 const r=routes.find(r=>r.path===path);report.push({path,title,description,h1,breadcrumbs:path!=="/",indexPlan:r?.indexPlan??"home",historicalRepresentativeSample:r?.serpSample??null,actualIndexApproved:false,currentSERPVerified:false,representativeSearchSample:sampled.get(path)??null,semanticReviewed:false,privatePreset:industry?path:null,specializedFields:industry?profiles[industry.industry].fields.map(([id,name])=>({id,name})):[],downloads,canonical:null,sitemapIncluded:false,status:"preview-noindex"});
}
async function htmlFiles(dir){const out=[];for(const e of await readdir(dir,{withFileTypes:true})){const p=join(dir,e.name);if(e.isDirectory())out.push(...await htmlFiles(p));else if(e.name.endsWith(".html"))out.push(p)}return out}
const privateFiles=await htmlFiles(priv);for(const p of privateFiles){assert.match(await read(p),/<meta name="robots" content="noindex,nofollow">/,p)}
for(const dir of [root,priv]){const headers=await read(dir+"/_headers");assert.match(headers,/X-Robots-Tag: noindex, nofollow/);assert.match(await read(dir+"/robots.txt"),/Disallow: \//);assert.match(await read(dir+"/404.html"),/<meta name="robots" content="noindex,nofollow">/);assert.ok(!(await readdir(dir)).includes("sitemap.xml"))}
const summary={publicEntries:report.length,uniqueTitles:unique.title.size,uniqueDescriptions:unique.description.size,uniqueH1:unique.h1.size,structuredBreadcrumbs:report.filter(r=>r.breadcrumbs).length,privateHtmlFilesNoindex:privateFiles.length,approvedIndexPages:0,planned:routes.filter(r=>r.indexPlan==="planned").length,conditional:routes.filter(r=>r.indexPlan==="conditional").length,representativeSamples:routes.filter(r=>r.serpSample).length,missingRepresentativeSamples:routes.filter(r=>!r.serpSample).length,newRepresentativeSearchSamples:sampled.size,withoutHistoricalOrNewSample:routes.filter(r=>!r.serpSample&&!sampled.has(r.path)).length,frozenRoutePageFilesVerified:routes.length,routeDownloadLinks:report.reduce((n,r)=>n+r.downloads.length,0),specializedIndustryRoutesVerified:report.filter(r=>r.privatePreset).length,productionVerified:false};
await mkdir("artifacts/keyword-evidence",{recursive:true});await writeFile("artifacts/keyword-evidence/seo-preflight.json",JSON.stringify({commit:process.env.GITHUB_SHA||null,summary,report},null,2));console.log(JSON.stringify(summary,null,2));

import {auditFinalRoutes} from "./audit-v15-final-routes.mjs";
import {plannedLinks} from "../src/config/planned-links.mjs";
import {pdfPaths,xlsxPaths} from "../src/config/format-demand.mjs";
import {templates} from "../src/core/templates.mjs";
import {readFile,stat} from "node:fs/promises";
import assert from "node:assert/strict";
const routes=JSON.parse(await readFile("src/config/routes.json","utf8")).filter(r=>r.renderer!=="specialized");
const a=JSON.parse(await readFile("dist/page-routing-audit.json","utf8"));
assert.equal(a.length,84);assert.equal(routes.length,80);const legacy=a.slice(0,80);assert.deepEqual(legacy.map(x=>x.path),routes.map(x=>x.path));assert.ok(a.every(x=>!x.indexable));assert.equal(a.filter(x=>x.indexPlan==="conditional").length,14);
const titles=new Set();
for(const r of routes){const publicPage=await readFile("dist/public-preview"+r.path+"index.html","utf8"),privatePage=await readFile("dist/private-preview"+r.path+"index.html","utf8");
assert.match(publicPage,/name="robots" content="noindex,nofollow"/);assert.match(privatePage,/name="robots" content="noindex,nofollow"/);assert.equal((publicPage.match(/<h1>/g)||[]).length,1);assert.ok(publicPage.includes("http://localhost:4174"+r.path));assert.doesNotMatch(publicPage,/<script\b|<form\b|<input\b/);titles.add(publicPage.match(/<title>(.*?)<\/title>/)[1]);const related=publicPage.split('<h2>Related tools</h2>').at(-1);for(const link of plannedLinks(r.path,routes.map(x=>x.path)))assert.ok(related.includes('href="'+link+'"'),r.path+" missing planned link "+link);assert.match(publicPage,/<meta property="og:title" content="[^"]+"/);assert.match(publicPage,/<meta property="og:description" content="[^"]+"/);
for(const m of publicPage.matchAll(/href="(\/[^"]*)"/g)){const p=m[1].split("#")[0];await stat("dist/public-preview"+p+(p.endsWith("/")?"index.html":""));}
}
assert.equal(titles.size,80);await auditFinalRoutes(routes,a,titles);console.log("80 public + 80 private routes, unique titles, all links resolve, no public editor inputs or scripts; all noindex.");

assert.equal(legacy.filter(x=>x.priorityContent).length,72);for(const r of legacy.filter(x=>x.priorityContent)){const html=await readFile("dist/public-preview"+r.path+"index.html","utf8"),bytes=await readFile("dist/public-preview"+r.path+"blank-template.docx");assert.match(html,/FICTIONAL EXAMPLE/);assert.match(html,/Download blank Word/);assert.equal(bytes.readUInt32LE(0),0x04034b50);assert.ok(!bytes.includes(Buffer.from("EXAMPLE-00")));}console.log("72 enriched pages: fictional examples, blank DOCX and content sections.");

assert.equal(legacy.filter(x=>x.taskContent).length,8);
assert.ok(legacy.every(x=>x.priorityContent!==x.taskContent));
assert.ok(a.slice(80).every(x=>x.priorityContent===false&&x.taskContent===false),"four specialized tools must not masquerade as legacy content tiers");
for(const r of legacy.filter(x=>x.taskContent)){
 const html=await readFile("dist/public-preview"+r.path+"index.html","utf8");
 assert.match(html,/ILLUSTRATIVE EXAMPLE \/ FORMAT DETAILS/);assert.match(html,/Common questions/);
}
for(const t of templates){const b=await readFile("dist/public-preview/invoice-templates/word/invoice-"+t.id+".docx");assert.equal(b.readUInt32LE(0),0x04034b50);assert.ok(!b.includes(Buffer.from("EXAMPLE-001")));}
for(const p of ["excel","google-sheets"]){const b=await readFile("dist/public-preview/invoice-templates/"+p+"/invoice-template.xlsx");assert.equal(b.readUInt32LE(0),0x04034b50);assert.ok(b.includes(Buffer.from("<f>")));}
console.log("80/80 content tiers; 12 direct styled DOCX files and 2 formula workbook downloads in addition to previous files.");

for(const p of pdfPaths)for(const paper of ["letter","a4"]){const b=await readFile("dist/public-preview"+p+"blank-"+paper+".pdf");assert.equal(b.subarray(0,8).toString(),"%PDF-1.4");assert.ok(!b.includes(Buffer.from("/AcroForm")));assert.ok(!b.includes(Buffer.from("EXAMPLE-")));}
for(const p of xlsxPaths){const b=await readFile("dist/public-preview"+p+"blank-template.xlsx");assert.equal(b.readUInt32LE(0),0x04034b50);assert.ok(!b.includes(Buffer.from("EXAMPLE-")));}
console.log("17 routes: printable PDF Letter/A4; 4 routes: manual task-specific XLSX.");

const tracker=await readFile("dist/public-preview/invoice-tracker/invoice-tracker-template.xlsx");assert.equal(tracker.readUInt32LE(0),0x04034b50);assert.ok(tracker.includes(Buffer.from("CHECK INPUT")));assert.ok(tracker.includes(Buffer.from("A6:O106")));

const directory=await readFile("dist/public-preview/invoice-templates/index.html","utf8");assert.equal((directory.match(/class="directory-list"/g)||[]).length,5);for(const r of routes.filter(r=>r.path.startsWith("/invoice/")))assert.ok(directory.includes('download href="'+r.path+'blank-template.docx"'),r.path);
for(const paper of ["letter","a4"]){const b=await readFile("dist/public-preview/invoice-templates/pdf/example-"+paper+".pdf");assert.equal(b.subarray(0,8).toString(),"%PDF-1.4");assert.ok(b.includes(Buffer.from("FICTIONAL-EXAMPLE-NOT-FOR-ISSUE")));assert.ok(!b.includes(Buffer.from("/AcroForm")));}

const roofingWordPage=await readFile("dist/public-preview/invoice/roofing/index.html","utf8");
assert.match(roofingWordPage,/Use this blank Word file to invoice a roofing job\./);
assert.match(roofingWordPage,/roof address, measured area and waste allowance/);
const hvacWordPage=await readFile("dist/public-preview/invoice/hvac/index.html","utf8");
assert.doesNotMatch(hvacWordPage,/Use this blank Word file to invoice a roofing job\./);

const roofingQuoteWordPage=await readFile("dist/public-preview/quote/roofing/index.html","utf8");
assert.match(roofingQuoteWordPage,/Use this blank Word file to propose a roofing job\./);
assert.match(roofingQuoteWordPage,/valid-until date and terms/);
assert.doesNotMatch(roofingWordPage,/Use this blank Word file to propose a roofing job\./);
assert.doesNotMatch(hvacWordPage,/Use this blank Word file to propose a roofing job\./);

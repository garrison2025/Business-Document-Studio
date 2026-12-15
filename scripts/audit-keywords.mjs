import {readFile,writeFile,readdir} from "node:fs/promises";
import {join} from "node:path";
import assert from "node:assert/strict";
const normalize=v=>v.toLowerCase().normalize("NFKC").replace(/&amp;/g," and ").replace(/&(?:[a-z]+|#\d+);/g," ").replace(/[^a-z0-9]+/g," ").trim();
const text=html=>normalize(html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi," ").replace(/<[^>]*>/g," "));
const rows=[],plan=process.argv[2],evidence=process.argv[4]?JSON.parse(await readFile(process.argv[4],"utf8")):null,routes=evidence?.routes||JSON.parse(await readFile("src/config/routes.json","utf8"));if(!plan)throw Error("Usage: node scripts/audit-keywords.mjs /private/V13-plan.md [output.json] (after build:site-preview)");
let current=null;const expectedLinks=new Map();
for(const line of (await readFile(plan,"utf8")).split(/\r?\n/)){
 const heading=line.match(/^#### (P\d{2}) .*? — \x60([^\x60]+)\x60/);if(heading){current=routes.find(r=>r.id===heading[1]&&r.path===heading[2]);assert.ok(current,heading[0]);}
 if(current&&line.startsWith("**内部链接：**"))expectedLinks.set(current.path,[...line.matchAll(/\x60([^\x60]+)\x60/g)].map(m=>m[1]));
 const cells=line.startsWith("|")?line.trim().replace(/^\||\|$/g,"").split("|").map(x=>x.trim()):[];
 if(!current||cells.length!==6||!/^[\d,]+$/.test(cells[1])||!/^\d+$/.test(cells[2])||!/^\$\d+(\.\d+)?$/.test(cells[3]))continue;
 rows.push({pageId:current.id,path:current.path,keyword:cells[0],volume:Number(cells[1].replaceAll(",","")),kd:Number(cells[2]),cpc:Number(cells[3].slice(1)),role:cells[4],source:cells[5],historicalRepresentativeSample:current.serpSample,indexPlan:current.indexPlan});
}
assert.equal(rows.length,917);assert.equal(new Set(rows.map(x=>x.keyword)).size,917);const variants=new Map();for(const r of rows){const k=normalize(r.keyword);if(!variants.has(k))variants.set(k,[]);variants.get(k).push(r)}const normalizedVariants=[...variants].filter(([,v])=>v.length>1).map(([key,v])=>({key,keywords:v.map(x=>x.keyword),paths:[...new Set(v.map(x=>x.path))]}));assert.equal(variants.size,916);assert.ok(normalizedVariants.every(v=>v.paths.length===1),"Normalized variants assigned to different pages");assert.equal(rows.reduce((s,r)=>s+r.volume,0),207260);assert.ok(rows.every(x=>x.kd<=29&&x.cpc>=1));
const all=new Map();
for(const r of routes){
 const dir="dist/public-preview"+r.path,record=evidence?.pages.find(x=>x.path===r.path);if(evidence&&!record)throw Error("Missing actual page evidence "+r.path);const html=record?.html??await readFile(join(dir,"index.html"),"utf8"),main=html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/)?.[1]||"";
 const h1=html.match(/<h1>(.*?)<\/h1>/)?.[1]||"",title=html.match(/<title>(.*?)<\/title>/)?.[1]||"",desc=html.match(/<meta name="description" content="([^"]*)"/)?.[1]||"";
 const files=record?.files??(await readdir(dir)).filter(f=>/\.(docx|pdf|xlsx)$/.test(f)),downloads=record?.downloads??Array.from(html.matchAll(/<a\b[^>]*\bdownload\b[^>]*href="([^"]+)"/g),m=>m[1]);
 const contextualLinks=Array.from(main.matchAll(/href="(\/[^"#]+\/)"/g),m=>m[1]);const missingLinks=(expectedLinks.get(r.path)||[]).filter(x=>!contextualLinks.includes(x));all.set(r.path,{h1,title,desc,body:text(main),files,downloads,missingLinks});
}
const matches=(str,query)=>(" "+str+" ").includes(" "+query+" ");
const out=rows.map(r=>{
 const p=all.get(r.path),q=normalize(r.keyword),fmt=/\bgoogle docs?\b/.test(q)?"google-docs":/\bgoogle (sheets?|spreadsheets?)\b/.test(q)?"google-sheets":/\b(pdf|fillable)\b/.test(q)?"pdf":/\bxls\b/.test(q)?"legacy-xls":/\b(excel|xlsx)\b/.test(q)?"xlsx":/\b(word|docx)\b/.test(q)?"docx":null;
 const extension=fmt==="google-docs"?"docx":fmt==="google-sheets"?"xlsx":fmt;
 const matching=extension?p.downloads.filter(x=>x.endsWith("."+extension)):[];
 const samplePDF=fmt==="pdf"&&/\b(sample|example)\b/.test(q),fillable=fmt==="pdf"&&/\bfillable\b/.test(q);
 const formatEvidence=fmt===null?"not_explicit":fmt==="legacy-xls"?"legacy_format_review":matching.length===0?"no_direct_file":samplePDF&&!matching.some(x=>/example-.*\.pdf$/.test(x))?"no_completed_pdf_example":fillable&&!matching.some(x=>/fillable-.*\.pdf$/.test(x))?"no_fillable_pdf":fmt.startsWith("google-")?"importable_file_only":"direct_file_present";
 return {...r,title:p.title,h1:p.h1,exactTitle:matches(text(p.title),q),exactH1:matches(text(p.h1),q),exactDescription:matches(text(p.desc),q),exactMainText:matches(p.body,q),explicitFormat:fmt,formatEvidence,formatLinks:matching,missingPlannedLinks:p.missingLinks,semanticStatus:"review_required",currentSERPStatus:"not_verified",indexApproved:false};
});
assert.equal(expectedLinks.size,70);const report={builtCommit:evidence?.commit||null,plannedLinkPagesMissing:[...all].filter(([,p])=>p.missingLinks.length).map(([path,p])=>({path,missing:p.missingLinks})),source:"V13 frozen historical/mixed US keyword candidates; no live rankings",normalizedVariants,summary:{rows:out.length,normalizedUnique:variants.size,volume:out.reduce((s,x)=>s+x.volume,0),pages:all.size,exactMainText:out.filter(x=>x.exactMainText).length,formatEvidence:Object.fromEntries([...new Set(out.map(x=>x.formatEvidence))].map(k=>[k,out.filter(x=>x.formatEvidence===k).length]))},rows:out};
await writeFile(process.argv[3]||"dist/private-keyword-audit.json",JSON.stringify(report,null,2));
console.log(JSON.stringify(report.summary,null,2));console.log("Literal coverage and direct-file evidence only. No semantic or SERP pass inferred. Do not deploy the private audit report.");

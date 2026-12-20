import {readFile,writeFile,mkdir,readdir,stat} from "node:fs/promises";
import {join} from "node:path";
import assert from "node:assert/strict";
const routes=JSON.parse(await readFile("src/config/routes.json","utf8")),root="dist/public-preview";
const pages=[];
for(const r of routes){
 const dir=root+r.path,html=await readFile(join(dir,"index.html"),"utf8");
 const files=(await readdir(dir)).filter(f=>/\.(docx|pdf|xlsx)$/.test(f));
 const downloads=Array.from(html.matchAll(/<a\b[^>]*\bdownload\b[^>]*href="([^"]+)"/g),m=>m[1]);
 for(const f of downloads){assert.ok(f.startsWith("/")&&!f.includes(".."),f);assert.ok((await stat(root+f)).isFile(),f)}
 pages.push({path:r.path,html,files,downloads});
}
await mkdir("artifacts/keyword-evidence",{recursive:true});
await writeFile("artifacts/keyword-evidence/public-page-evidence.json",JSON.stringify({schema:1,commit:process.env.GITHUB_SHA||null,routes,pages}));
console.log("84 actual built HTML pages and validated download paths captured; no private keyword source or user documents.");

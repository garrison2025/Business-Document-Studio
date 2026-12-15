import {readFile,stat} from "node:fs/promises";
import assert from "node:assert/strict";
const routes=JSON.parse(await readFile("src/config/routes.json","utf8"));
const a=JSON.parse(await readFile("dist/page-routing-audit.json","utf8"));
assert.equal(a.length,70);assert.deepEqual(a.map(x=>x.path),routes.map(x=>x.path));assert.ok(a.every(x=>!x.indexable));assert.equal(a.filter(x=>x.indexPlan==="conditional").length,14);
const titles=new Set();
for(const r of routes){const publicPage=await readFile("dist/public-preview"+r.path+"index.html","utf8"),privatePage=await readFile("dist/private-preview"+r.path+"index.html","utf8");
assert.match(publicPage,/name="robots" content="noindex,nofollow"/);assert.match(privatePage,/name="robots" content="noindex,nofollow"/);assert.equal((publicPage.match(/<h1>/g)||[]).length,1);assert.ok(publicPage.includes("http://localhost:4174"+r.path));assert.doesNotMatch(publicPage,/<script\b|<form\b|<input\b/);titles.add(publicPage.match(/<title>(.*?)<\/title>/)[1]);
for(const m of publicPage.matchAll(/href="(\/[^"]*)"/g)){const p=m[1];await stat("dist/public-preview"+p+(p.endsWith("/")?"index.html":""));}
}
assert.equal(titles.size,70);console.log("70 public + 70 private routes, unique titles, all links resolve, no public editor inputs or scripts; all noindex.");

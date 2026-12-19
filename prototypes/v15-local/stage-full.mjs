import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {join,resolve,relative} from "node:path";
import {access,readFile,writeFile,readdir} from "node:fs/promises";
import {fileURLToPath} from "node:url";
import {localRoutePairs,assertLocalV15Build} from "./routes.mjs";
import {stageReceiptES} from "../p83/stage-local.mjs";
import {stageBol84} from "../bol84/integration/stage.mjs";
import {stationerInnerPage} from "../../src/public/stationer-shell.mjs";
assertLocalV15Build(process.env,"BDS_LOCAL_V15_FULL");
const home=fileURLToPath(new URL("../../",import.meta.url));
const maker=spawnSync(process.execPath,[join(home,"prototypes/es-integrated/stage.mjs")],{
 cwd:home,encoding:"utf8",env:{...process.env,BDS_LOCAL_V15_ES:"1"}
});
if(maker.error)throw maker.error;
assert.equal(maker.status,0,maker.stderr);
const site=resolve(maker.stdout.trim());
assert.equal(relative(resolve(home,"dist/site"),site).startsWith(".."),true);
const p83=localRoutePairs.find(r=>r.id==="P83"),p84=localRoutePairs.find(r=>r.id==="P84");
await stageReceiptES(site,p83);
await stageBol84(site);
for(const [path,part] of [[p84.publicPath,"tool"],[p84.workspacePath,"workspace"]]){
 const file=join(site,path,"index.html");
 const html=stationerInnerPage(await readFile(file,"utf8"),part).replace("</head>",
 '<link rel="stylesheet" href="/a7s-ui/a7s-editorial-detail.css"><link rel="stylesheet" href="/a7s-ui/a7s-editorial.css"><link rel="stylesheet" href="/a7s-ui/brand/stationery.css"><link rel="stylesheet" href="/a7s-ui/brand/stationer-tools.css"></head>');
 assert.equal(html.split('class="stationery-brand"').length,2);
 await writeFile(file,html);
}
const english=JSON.parse(await readFile(join(home,"src/config/routes.json"),"utf8"));
const {firstWaveRoutes}=await import(join(home,"src/config/v14-first-wave.mjs"));
const all=[...english.map(r=>r.path),...firstWaveRoutes.map(r=>r.path),...localRoutePairs.map(r=>r.publicPath)];
assert.equal(all.length,84);
assert.equal(all.length,new Set(all).size);
for(const p of all)await access(join(site,p,"index.html"));
for(const r of localRoutePairs){
 assert.equal(r.indexable,false,r.id);
 await access(join(site,r.workspacePath,"index.html"));
 const p=join(site,r.publicPath,"index.html"),html=await readFile(p,"utf8");
 assert.match(html,/<meta name="robots" content="noindex,nofollow">/,r.id);
 assert.doesNotMatch(html,/\bhreflang=|adsbygoogle|googlesyndication|<iframe\b/i,r.id);
 assert.ok(html.includes(r.workspacePath),r.id+" workspace pointer");
 assert.doesNotMatch(html,/<style\b|<script(?=[^>]*>)(?![^>]*\bsrc=)/i,r.id);
}
assert.equal((await readdir(site)).some(p=>/^(sitemap|ads\.txt)/.test(p)),false);
console.log(site);

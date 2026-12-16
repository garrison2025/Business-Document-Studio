import {chromium} from "playwright";
import {createServer} from "node:http";
import {readFile,writeFile,mkdir} from "node:fs/promises";
import {resolve,extname} from "node:path";
import {gzipSync} from "node:zlib";
import assert from "node:assert/strict";
const routes=JSON.parse(await readFile("src/config/routes.json","utf8"));
const mime={".html":"text/html; charset=utf-8",".css":"text/css",".mjs":"text/javascript",".js":"text/javascript"};
const servers=[],records=[],failures=[];
async function serve(dir){const root=resolve(dir);const s=createServer(async(req,res)=>{try{const p=new URL(req.url,"http://localhost").pathname;const f=resolve(root,"."+p+(p.endsWith("/")?"index.html":""));if(!f.startsWith(root+"/"))throw Error("path");res.writeHead(200,{"Content-Type":mime[extname(f)]||"application/octet-stream","Cache-Control":"no-store"});res.end(await readFile(f))}catch{res.writeHead(404);res.end()}});await new Promise(ok=>s.listen(0,"127.0.0.1",ok));servers.push(s);return "http://127.0.0.1:"+s.address().port}
let browser;
try{
 const pub=await serve("dist/public-preview"),priv=await serve("dist/private-preview");
 browser=await chromium.launch({headless:true});
 for(const [kind,origin,paths] of [["public",pub,["/",...routes.map(r=>r.path)]],["private",priv,["/invoice-generator/","/invoice/auto-repair/","/rent-receipt/","/purchase-order/","/invoice-tracker/","/invoice-templates/","/invoice-calculator/"]]]){
 for(const path of paths){
 const ctx=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:1});try{
 const page=await ctx.newPage(),cdp=await ctx.newCDPSession(page);
 await cdp.send("Network.enable");await cdp.send("Network.setCacheDisabled",{cacheDisabled:true});await cdp.send("Emulation.setCPUThrottlingRate",{rate:4});
 await cdp.send("Network.emulateNetworkConditions",{offline:false,latency:100,downloadThroughput:200000,uploadThroughput:93750});
 const resources=new Map(),errors=[];page.on("pageerror",e=>errors.push(String(e)));page.on("response",res=>{const url=res.url();if(res.status()>=400)errors.push(res.status()+" "+url);if(!url.startsWith(origin+"/"))errors.push("External "+url);if(/\.(m?js|css)(?:\?|$)/.test(url))resources.set(url,res)});
 await page.addInitScript(()=>{window.__perf={lcp:null,cls:0};let start=0,last=0,sum=0;new PerformanceObserver(list=>{for(const e of list.getEntries())window.__perf.lcp=e.startTime}).observe({type:"largest-contentful-paint",buffered:true});new PerformanceObserver(list=>{for(const e of list.getEntries()){if(e.hadRecentInput)continue;if(e.startTime-last>1000||e.startTime-start>5000){start=e.startTime;sum=0}last=e.startTime;sum+=e.value;window.__perf.cls=Math.max(window.__perf.cls,sum)}}).observe({type:"layout-shift",buffered:true})});
 await page.goto(origin+path,{waitUntil:"load"});await page.waitForTimeout(750);
 const perf=await page.evaluate(()=>({...window.__perf,domNodes:document.querySelectorAll("*").length,load:performance.getEntriesByType("navigation")[0].loadEventEnd}));
 let js=0,css=0;for(const [url,res] of resources){const bytes=await res.body();const n=gzipSync(bytes).length;if(/\.css(?:\?|$)/.test(url))css+=n;else js+=n}
 const rec={kind,path,...perf,jsGzipBytes:js,cssGzipBytes:css,errors};records.push(rec);
 if(perf.lcp===null||perf.lcp>2500||perf.cls>.1||errors.length||(kind==="public"&&js>102400))failures.push(rec);
 }finally{await ctx.close()}
 }
 }
 const ctx=await browser.newContext({viewport:{width:390,height:844}});try{const page=await ctx.newPage();await page.goto(priv+"/invoice-generator/");const cdp=await ctx.newCDPSession(page);await cdp.send("Emulation.setCPUThrottlingRate",{rate:4});const timings=await page.evaluate(()=>{const add=document.querySelector("#add");for(let i=0;i<49;i++)add.click();const price=document.querySelector('[data-key="price"]');const times=[];for(let i=0;i<10;i++){const t=performance.now();price.value=String(i+1);price.dispatchEvent(new Event("input",{bubbles:true}));times.push(performance.now()-t)}return {rows:document.querySelector("#items").children.length,synchronousHandlerMs:times}});assert.equal(timings.rows,50);records.push({kind:"interaction",...timings});}finally{await ctx.close()}
}finally{await mkdir("artifacts/browser",{recursive:true});await writeFile("artifacts/browser/performance-lab.json",JSON.stringify({records,failures,conditions:"Chromium Linux, cold context, 390x844, 4x CPU slowdown, 100ms latency, 1.6Mbps download; single sample per route; gzip estimated from decoded bytes; synchronous handler duration is not INP; no ads or production CDN"},null,2));if(browser)await browser.close();await Promise.all(servers.map(s=>new Promise(ok=>s.close(ok))))}
assert.equal(failures.length,0,JSON.stringify(failures));

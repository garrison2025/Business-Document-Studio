import assert from "node:assert/strict";
import {createServer} from "node:http";
import {mkdir,readFile,writeFile} from "node:fs/promises";
import {extname,resolve} from "node:path";
import {gzipSync} from "node:zlib";
import {chromium} from "playwright";

const root=resolve("dist/site");
const workspacePaths=[
 "/", "/invoice-generator/", "/estimate-generator/", "/quote-generator/",
 "/invoice/auto-repair/", "/rent-receipt/", "/purchase-order/",
 "/invoice-tracker/", "/invoice-templates/", "/invoice-calculator/"
].map(path=>"/workspace"+path);
const publicPaths=["/",...JSON.parse(await readFile("src/config/routes.json","utf8")).map(route=>route.path)];
const budgets={publicJsGzipBytes:100*1024,lcpMs:2500,cls:0.1,fieldInpMs:200};
const conditions={
 build:"npm run build → dist/site (the Cloudflare Pages output)", browser:"Chromium",
 viewport:{width:390,height:844},deviceScaleFactor:1,cpuSlowdown:4,rttMs:100,downloadBytesPerSecond:200000,
 uploadBytesPerSecond:93750,settleMs:750,samplesPerRoute:1,
 notes:"Cold browser context, same-origin loopback only, exact build headers for all requests. JS/CSS/HTML gzip sizes estimated from decoded response bytes; images/fonts count encoded file bytes. Timing targets are advisory lab observations, not p75 field Core Web Vitals. No Cloudflare network, ads, or field INP."
};
const mime={
 ".html":"text/html; charset=utf-8",".css":"text/css",".js":"text/javascript",".mjs":"text/javascript",
 ".png":"image/png",".webp":"image/webp",".svg":"image/svg+xml",".woff":"font/woff",".woff2":"font/woff2"
};
const records=[],failures=[],timingObservations=[],sizeCache=new Map();
let server,browser,interaction;
try{
 const [pattern,...headerLines]=(await readFile(resolve(root,"_headers"),"utf8")).trim().split(/\r?\n/);
 assert.equal(pattern,"/*","Lab expects the assembled site's single global header rule");
 const headers=Object.fromEntries(headerLines.map(line=>{
  const i=line.indexOf(":");
  return [line.slice(0,i).trim(),line.slice(i+1).trim()];
 }));
 server=createServer(async(req,res)=>{
  try{
   const path=new URL(req.url,"http://localhost").pathname.replace(/\/$/,"/index.html");
   const file=resolve(root,"."+path);
   assert.ok(file.startsWith(root+"/"),"asset path escapes build");
   const data=await readFile(file);
   res.writeHead(200,{...headers,"Content-Type":mime[extname(file)]||"application/octet-stream","Cache-Control":"no-store"}).end(data);
  }catch{res.writeHead(404,{...headers,"Content-Type":"text/plain; charset=utf-8"}).end("Not found")}
 });
 await new Promise((ok,fail)=>{server.once("error",fail);server.listen(0,"127.0.0.1",ok)});
 const origin="http://127.0.0.1:"+server.address().port;
 browser=await chromium.launch(process.env.BDS_CHROMIUM_PATH?{executablePath:process.env.BDS_CHROMIUM_PATH}:{});
 async function coldPage(ctx){
  await ctx.route("**/*",route=>route.request().url().startsWith(origin+"/")&&route.request().method()==="GET"?route.continue():route.abort("blockedbyclient"));
  const page=await ctx.newPage(),cdp=await ctx.newCDPSession(page);
  await cdp.send("Network.enable");
  await cdp.send("Network.setCacheDisabled",{cacheDisabled:true});
  await cdp.send("Emulation.setCPUThrottlingRate",{rate:conditions.cpuSlowdown});
  await cdp.send("Network.emulateNetworkConditions",{
   offline:false,latency:conditions.rttMs,downloadThroughput:conditions.downloadBytesPerSecond,
   uploadThroughput:conditions.uploadBytesPerSecond
  });
  return page;
 }
 async function measure(kind,path){
  const ctx=await browser.newContext({viewport:conditions.viewport,deviceScaleFactor:conditions.deviceScaleFactor});
  try{
   const page=await coldPage(ctx),resources=new Map(),errors=[];
   page.on("pageerror",error=>errors.push(error.message));
   page.on("requestfailed",request=>errors.push("Failed "+request.url()+" ("+request.failure()?.errorText+")"));
   page.on("response",response=>{
    const url=new URL(response.url());
    if(response.status()>=400)errors.push(response.status()+" "+url.pathname);
    if(url.origin!==origin)errors.push("Unexpected origin "+url.origin);
    const ext=extname(url.pathname),key=url.pathname+url.search;
    if([".js",".mjs",".css",".woff",".woff2",".png",".webp",".svg"].includes(ext))resources.set(key,{response,ext});
   });
   await page.addInitScript(()=>{
    window.__labVitals={lcpMs:null,lcpElement:null,cls:0};
    let start=null,last=0,sum=0;
    new PerformanceObserver(list=>{
     for(const entry of list.getEntries()){
      window.__labVitals.lcpMs=entry.startTime;
      window.__labVitals.lcpElement=entry.element?.tagName.toLowerCase()||null;
     }
    }).observe({type:"largest-contentful-paint",buffered:true});
    new PerformanceObserver(list=>{
     for(const entry of list.getEntries()){
      if(entry.hadRecentInput)continue;
      if(start===null||entry.startTime-last>=1000||entry.startTime-start>=5000){
       start=entry.startTime;sum=0;
      }
      last=entry.startTime;sum+=entry.value;
      window.__labVitals.cls=Math.max(window.__labVitals.cls,sum);
     }
    }).observe({type:"layout-shift",buffered:true});
   });
   const response=await page.goto(origin+path,{waitUntil:"load"});
   await page.waitForTimeout(conditions.settleMs);
   const metrics=await page.evaluate(()=>{
    const nav=performance.getEntriesByType("navigation")[0];
    return {...window.__labVitals,
     fcpMs:performance.getEntriesByName("first-contentful-paint")[0]?.startTime??null,
     domContentLoadedMs:nav.domContentLoadedEventEnd,loadMs:nav.loadEventEnd,
     domNodes:document.querySelectorAll("*").length,
     stationer:!!document.querySelector(".stationery-home .stationery-brand, .stationery-shell .stationery-brand")
    };
   });
   const sizes={htmlGzipBytes:gzipSync(await response.body()).length,jsGzipBytes:0,cssGzipBytes:0,fontBytes:0,imageBytes:0};
   for(const [key,{response:asset,ext}] of resources){
    if(!sizeCache.has(key)){
     const bytes=await asset.body();
     sizeCache.set(key,[".css",".mjs",".js"].includes(ext)?gzipSync(bytes).length:bytes.length);
    }
    const field=ext===".css"?"cssGzipBytes":[".js",".mjs"].includes(ext)?"jsGzipBytes":[".woff",".woff2"].includes(ext)?"fontBytes":"imageBytes";
    sizes[field]+=sizeCache.get(key);
   }
   const assets=[...resources.keys()].sort();
   const initialExportAssets=assets.filter(path=>/\/(?:exports|document-zip|structured-export|pdf(?:-fonts|-font-data)?)\.mjs$/.test(path));
   const record={kind,path,...metrics,...sizes,assetCount:assets.length,initialExportAssets,errors};
   records.push(record);
   if(response.status()!==200||!metrics.stationer||metrics.lcpMs===null||metrics.fcpMs===null||errors.length){
    failures.push({path,reason:"Unexpected document, missing performance measurement, or resource/runtime failure",status:response.status(),...record});
   }
   if(kind==="public"&&sizes.jsGzipBytes>budgets.publicJsGzipBytes){
    failures.push({path,reason:"Public initial JS larger than the gzip byte budget",observed:sizes.jsGzipBytes,budget:budgets.publicJsGzipBytes});
   }
   if(metrics.lcpMs>budgets.lcpMs||metrics.cls>budgets.cls){
    timingObservations.push({path,lcpMs:metrics.lcpMs,cls:metrics.cls});
   }
  }finally{await ctx.close()}
 }
 for(const path of publicPaths)await measure("public",path);
 for(const path of workspacePaths)await measure("workspace",path);

 const ctx=await browser.newContext({viewport:conditions.viewport});
 try{
  const page=await coldPage(ctx);
  await page.goto(origin+"/workspace/invoice-generator/");
  await page.locator("#main-content:not([inert])").waitFor();
  interaction=await page.evaluate(()=>{
   for(let i=0;i<49;i++)document.querySelector("#add").click();
   const prices=document.querySelectorAll('#items [data-key="price"]');
   const timings=[];
   for(let i=1;i<=10;i++){
    const start=performance.now();prices[0].value=String(i);
    prices[0].dispatchEvent(new Event("input",{bubbles:true}));
    timings.push(performance.now()-start);
   }
   return {rows:prices.length,
    visibleTotal:[...document.querySelectorAll("#totals dd")].at(-1)?.textContent,
    synchronousHandlerMs:timings};
  });
  assert.equal(interaction.rows,50);
  assert.equal(interaction.visibleTotal,"USD 10.00");
 }finally{await ctx.close()}
}finally{
 await mkdir("artifacts/browser",{recursive:true});
 await writeFile("artifacts/browser/performance-lab.json",JSON.stringify({
  conditions,budgets,sampleCounts:{public:publicPaths.length,workspace:workspacePaths.length},
  chromiumVersion:browser?.version(),records,interaction,timingObservations,failures
 },null,2));
 if(browser)await browser.close();
 if(server)await new Promise(ok=>server.close(ok));
}
console.log(`Assembled site: ${records.length} cold Chromium routes, ${timingObservations.length} lab timing observations over field target values (advisory), ${failures.length} hard budget/coverage failures.`);
assert.equal(failures.length,0,JSON.stringify(failures));

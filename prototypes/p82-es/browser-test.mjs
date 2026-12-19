import assert from "node:assert/strict";
import {createServer} from "node:http";
import {readFile,writeFile,mkdir} from "node:fs/promises";
import {join,resolve,extname} from "node:path";
import {createRequire} from "node:module";
const require=createRequire(process.env.BDS_PLAYWRIGHT_RESOLVE_FROM||import.meta.url);
const {chromium}=require("playwright");
const root=resolve("dist/p82-local"),output=resolve("witness");
await mkdir(output,{recursive:true});
const types={".html":"text/html; charset=utf-8",".css":"text/css",".js":"text/javascript",".pdf":"application/pdf",".webp":"image/webp",".docx":"application/vnd.openxmlformats-officedocument.wordprocessingml.document",".xlsx":"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"};
const server=createServer(async(req,res)=>{
 try {
  const url=new URL(req.url,"http://127.0.0.1");
  const p=url.pathname.endsWith("/")?url.pathname+"index.html":url.pathname;
  if(!/^\/es\/plantillas-de-facturas\/(?:index\.html|p82\.(?:css|js)|archivos\/[a-z0-9.\-]+|previews\/[a-z.\-]+)$/.test(p))throw Error("Outside standalone route");
  const bytes=await readFile(join(root,p)); res.writeHead(200,{"Content-Type":types[extname(p)],"X-Robots-Tag":"noindex, nofollow"});res.end(bytes);
 } catch{res.writeHead(404);res.end("Not found");}
});
await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
const origin="http://127.0.0.1:"+server.address().port;
const path="/es/plantillas-de-facturas/";
const engine=await chromium.launch({...(process.env.BDS_CHROMIUM?{executablePath:process.env.BDS_CHROMIUM}:{}),headless:true,args:["--no-sandbox","--disable-dev-shm-usage","--disable-gpu"]});
const bad=[],mobile=[];
const check=(page)=>{page.on("request",r=>{if(!r.url().startsWith(origin+"/"))bad.push(r.url());});page.on("pageerror",e=>bad.push(e.message));};
try{
 for(const width of [360,390,430]){
  const ctx=await engine.newContext({viewport:{width,height:850},acceptDownloads:true});
  const page=await ctx.newPage();check(page);
  const response=await page.goto(origin+path);
  assert.equal(response.status(),200);assert.equal(response.headers()["x-robots-tag"],"noindex, nofollow");
  assert.equal(await page.locator("html").getAttribute("lang"),"es-US");
  assert.equal(await page.locator("meta[name=robots]").getAttribute("content"),"noindex,nofollow");
  assert.equal(await page.getByRole("heading",{level:1}).textContent(),"Plantillas de facturas en español");
  const visible=()=>page.locator("#templates a:visible").count();
  const status=()=>page.getByRole("status").textContent();
  assert.equal(await visible(),16);assert.equal(await status(),"2 plantillas disponibles");
  await page.keyboard.press("Tab");
  assert.equal(await page.locator(":focus").getAttribute("id"),"industry");
  await page.keyboard.press("ArrowDown"); await page.keyboard.press("Tab");
  assert.equal(await status(),"1 plantilla disponible");assert.equal(await page.locator("#industry").inputValue(),"limpieza-residencial");
  assert.equal(await visible(),8);
  const format=page.getByLabel("Formato");await format.selectOption("xlsx");
  assert.equal(await visible(),2);assert.equal(await status(),"1 plantilla disponible");
  const anchor=page.getByRole("link",{name:/Excel con fórmulas.*Limpieza residencial, ejemplo ficticio/});
  const checked=await Promise.all([page.waitForEvent("download"),anchor.click()]);
  assert.equal(checked[0].suggestedFilename(),"factura-limpieza-residencial-ejemplo.xlsx");
  const names=[...new Set(await page.locator("a[download]").evaluateAll(xs=>xs.map(x=>x.href)))];
  assert.equal(names.length,16);
  for(const href of names){const r=await ctx.request.get(href);assert.equal(r.status(),200);assert.equal(r.headers()["content-type"],types[extname(href)]);}
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  await page.getByRole("button",{name:"Quitar filtros"}).focus();await page.keyboard.press("Enter");
  assert.equal(await visible(),16);assert.equal(await status(),"2 plantillas disponibles");assert.equal(await page.locator(":focus").getAttribute("id"),"reset");
  const feature=page.locator("details").first(),summary=feature.locator("summary");
  await summary.focus();await page.keyboard.press("Enter");assert.equal(await feature.getAttribute("open"),"");
  await page.waitForFunction(()=>{const i=document.querySelector('details[open] img');return i?.complete&&i.naturalWidth===527&&i.naturalHeight===682;});
  const sample=await feature.textContent();
  for(const expected of ["Paola Núñez","Limpieza Río Claro","Subtotal","$59.97","$4.95","$64.92","19 de diciembre de 2026"])assert.ok(sample.includes(expected),expected);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  const lowContrast=await page.locator("a[download]:visible").first().evaluate(a=>getComputedStyle(a).color);
  if(width===390){await page.screenshot({path:join(output,"p82-390.png"),fullPage:true});const download=await checked[0].path();await writeFile(join(output,"browser.xlsx"),await readFile(download));}
  mobile.push({width,noOverflow:true,visibleAfterReset:16,allAssetLinksHttp200:16,actualXlsxDownload:true,linkColor:lowContrast});
  await ctx.close();
 }
 const nojs=await engine.newContext({javaScriptEnabled:false,viewport:{width:360,height:740}});
 const page=await nojs.newPage();await page.goto(origin+path);assert.equal(await page.locator("#templates a:visible").count(),16);assert.ok(await page.locator(".filters").isHidden());await nojs.close();
 assert.deepEqual(bad,[]);
 console.log(JSON.stringify({mobile,noJsStaticLinks:true,nonlocalRequestsOrPageErrors:bad},null,2));
}finally{await engine.close();await new Promise(resolve=>server.close(resolve));}

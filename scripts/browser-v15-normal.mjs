/* Direct same-origin smoke of the normal compiler, not the historical trial.
   Runs no production browser, provider APIs, real invoices, or test uploads. */
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {readFile} from "node:fs/promises";
import {extname,resolve} from "node:path";
import {chromium} from "playwright";
import {firstWaveRoutes} from "../src/config/v14-first-wave.mjs";
import {normalV15Pairs} from "../src/config/v15-route-pairs.mjs";
const originBuild=resolve("dist/site");
const core=JSON.parse(await readFile("src/config/routes.json","utf8"));
assert.equal(core.length,70,"frozen original scope");
assert.equal(firstWaveRoutes.length,10,"approved English additions");
assert.deepEqual(normalV15Pairs.map(p=>p.id),["P81","P82","P83","P84"]);
const publicPaths=new Set([...core,...firstWaveRoutes,...normalV15Pairs].map(p=>p.path));
const workspacePaths=new Set([...core,...firstWaveRoutes].map(p=>"/workspace"+p.path).concat(normalV15Pairs.map(p=>p.workspacePath)));
assert.equal(publicPaths.size,84);
assert.equal(workspacePaths.size,81);
const exactPublicFilter='<script src="./p82.js" defer></script>';
for(const path of new Set([...publicPaths,...workspacePaths])){
 const html=await readFile(originBuild+path+"index.html","utf8");
 assert.match(html,/<meta name="robots" content="noindex,nofollow">/,path);
 assert.doesNotMatch(html,/\bhreflang=/i,path);
 if(path===normalV15Pairs[1].path){
  assert.equal(html.split(exactPublicFilter).length,2);
  assert.doesNotMatch(html.replace(exactPublicFilter,""),/<script\b/i);
 }else if(normalV15Pairs.some(p=>path===p.path)){
  assert.doesNotMatch(html,/<script\b|<form\b|\bstyle="/i,path);
 }
}
const [pattern,...rules]=(await readFile(originBuild+"/_headers","utf8")).trim().split(/\r?\n/);
assert.equal(pattern,"/*");
const headers=Object.fromEntries(rules.map(x=>x.trim().split(/: (.*)/s).slice(0,2)));
assert.equal(headers["X-Robots-Tag"],"noindex, nofollow");
assert.match(headers["Content-Security-Policy"],/script-src 'self'; style-src 'self';/);
assert.match(headers["Content-Security-Policy"],/connect-src 'none'/);
const mime={".html":"text/html; charset=utf-8",".css":"text/css",".js":"text/javascript",".mjs":"text/javascript",".webp":"image/webp",".woff2":"font/woff2",".xlsx":"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",".docx":"application/vnd.openxmlformats-officedocument.wordprocessingml.document",".pdf":"application/pdf"};
const server=createServer(async(req,res)=>{
 try{
  assert.equal(req.method,"GET");
  const path=new URL(req.url,"http://127.0.0.1").pathname.replace(/\/$/,"/index.html");
  const file=resolve(originBuild,"."+path);
  assert.ok(file.startsWith(originBuild+"/"));
  const bytes=await readFile(file);
  res.writeHead(200,{...headers,"Content-Type":mime[extname(file)]||"application/octet-stream","Cache-Control":"no-store"}).end(bytes);
 }catch{res.writeHead(404,headers).end("Not found")}
});
await new Promise((resolve,reject)=>{server.once("error",reject);server.listen(0,"127.0.0.1",resolve)});
const origin="http://127.0.0.1:"+server.address().port;
let browser;
async function pageForViewport(width=320){
 const context=await browser.newContext({viewport:{width,height:850},acceptDownloads:true});
 const requests=[],errors=[];
 await context.route("**/*",r=>r.request().url().startsWith(origin+"/")&&r.request().method()==="GET"?r.continue():r.abort("blockedbyclient"));
 const page=await context.newPage();
 page.on("request",r=>requests.push(r.url()));
 page.on("pageerror",e=>errors.push(e.message));
 return {context,page,requests,errors};
}
async function open(page,path){
 const response=await page.goto(origin+path);
 assert.equal(response?.status(),200,path);
 assert.equal(response?.headers()["x-robots-tag"],"noindex, nofollow",path);
 await page.waitForFunction(()=>document.documentElement.scrollWidth<=innerWidth);
}
async function fetchDownload(page,selector,prefix){
 const [download]=await Promise.all([page.waitForEvent("download"),page.locator(selector).click()]);
 const bytes=await readFile(await download.path());
 assert.equal(bytes.subarray(0,prefix.length).toString("ascii"),prefix);
 return bytes;
}
async function printCheck(page,select,button){
 await page.evaluate(()=>{window.v15PrintCount=0;window.print=()=>window.v15PrintCount++});
 const before=await page.locator('link[media=print][href$="/paper.css"]').getAttribute("href");
 for(const [paper,want] of [["letter",[612,792]],["a4",[595,842]],["letter",[612,792]]]){
  await page.locator(select).selectOption(paper);
  assert.equal(await page.locator("html").getAttribute("data-v15-paper"),paper);
  assert.equal(await page.locator('link[media=print][href$="/paper.css"]').getAttribute("href"),before);
  await page.locator(button).press("Enter");
  await page.emulateMedia({media:"print"});
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  const pdf=await page.pdf({preferCSSPageSize:true});
  const size=pdf.toString("latin1").match(/\/MediaBox\s*\[\s*0\s+0\s+([\d.]+)\s+([\d.]+)\s*\]/);
  assert.ok(size,"physical Chromium PDF has a MediaBox");
  assert.ok(want.every((x,i)=>Math.abs(x-Number(size[i+1]))<=2),paper+" physical size "+size.slice(1));
  await page.emulateMedia({media:"screen"});
 }
 assert.equal(await page.evaluate(()=>window.v15PrintCount),3,"existing native print action");
}
async function invoiceAndCatalogue(){
 const {context,page:p,requests,errors}=await pageForViewport();
 try{
  const [invoice,catalogue]=normalV15Pairs;
  await open(p,invoice.path);
  assert.equal(await p.title(),invoice.title);
  await p.getByRole("link",{name:"Buscar una plantilla por oficio"}).click();
  await p.waitForFunction(()=>document.querySelector("#results")?.textContent==="2 plantillas disponibles");
  assert.equal(await p.title(),catalogue.title);
  assert.equal(await p.locator("a[download]:visible").count(),16);
  const links=await p.locator("a[download]").evaluateAll(nodes=>nodes.map(n=>n.href));
  assert.equal(new Set(links).size,16);
  for(const href of links){
   assert.ok(href.startsWith(origin+catalogue.path+"archivos/"));
   const response=await p.request.get(href);
   assert.equal(response.status(),200,href);
   const bytes=await response.body();
   assert.equal(bytes.subarray(0,href.endsWith(".pdf")?4:2).toString("ascii"),href.endsWith(".pdf")?"%PDF":"PK",href);
  }
  await p.locator("#industry").selectOption("limpieza-residencial");
  await p.locator("#format").selectOption("xlsx");
  await p.waitForFunction(()=>document.querySelector("#results").textContent==="1 plantilla disponible");
  assert.equal(await p.locator("a[download]:visible").count(),2);
  await p.getByRole("link",{name:"Editar factura de limpieza residencial"}).click();
  await p.waitForFunction(()=>!document.querySelector("#main-content").hasAttribute("aria-busy"));
  assert.equal(new URL(p.url()).pathname,invoice.workspacePath);
  assert.equal(await p.locator("#style option").count(),12);
  assert.equal(await p.locator("#items input[data-key=description]").inputValue(),"Lavado de ventanas interiores");
  for(const [id,value] of Object.entries({business:"Tax",customer:"Paola Núñez",number:"SYNTHETIC-R81",issueDate:"2026-12-19",dueDate:"2027-01-18"}))await p.locator("#"+id).fill(value);
  for(const [key,value] of Object.entries({quantity:"3",price:"19.99",taxRate:"8.25"}))await p.locator("#items input[data-key="+key+"]").fill(value);
  await p.waitForFunction(()=>document.querySelector("#totals").textContent.includes("USD 64.92"));
  assert.equal(await p.locator("#pvKind").textContent(),"FACTURA");
  await p.locator("#invoiceUiLocale").selectOption("en-US");
  assert.equal(await p.locator("#pvKind").textContent(),"FACTURA");
  assert.equal(await p.locator("#desk-kind-title").textContent(),"Create an invoice");
  await p.locator("#invoiceUiLocale").selectOption("es-US");
  await p.locator("#invoiceOutputLocale").selectOption("en-US");
  assert.equal(await p.locator("#pvKind").textContent(),"INVOICE");
  assert.equal(await p.locator("#business").inputValue(),"Tax");
  assert.equal(await p.locator("#issueDate").inputValue(),"2026-12-19");
  assert.equal(await p.locator("#dueDate").inputValue(),"2027-01-18");
  await context.setOffline(true);const before=requests.length;
  await fetchDownload(p,"#documentZip","PK");
  await p.locator("#invoiceOutputLocale").selectOption("es-US");
  await p.locator("#invoiceOutputPaper").selectOption("a4");
  assert.equal(await p.locator("html").getAttribute("data-v15-paper"),"a4");
  await printCheck(p,"#invoiceOutputPaper","#print");
  await fetchDownload(p,"#pdf","%PDF");
  assert.deepEqual(requests.slice(before),[],"invoice first offline export attempted a request");
  assert.deepEqual(errors,[]);
 }finally{await context.close()}
}
async function receipt(){
 const {context,page:p,requests,errors}=await pageForViewport(390);
 try{
  const route=normalV15Pairs[2];await open(p,route.path);assert.equal(await p.title(),route.title);
  assert.equal(await p.locator("a[download]").count(),4);
  await p.getByRole("link",{name:"Abrir el editor de recibos"}).click();
  await p.locator("#sample").click();
  assert.equal(new URL(p.url()).pathname,route.workspacePath);
  assert.deepEqual(await p.evaluate(()=>indexedDB.databases()),[],"read-only blank receipt created a database");
  assert.equal(await p.locator("#pdf").isDisabled(),true);
  await p.locator("#confirm").check();
  assert.match(await p.locator(".total").textContent(),/125\.00/);
  await context.setOffline(true);const before=requests.length;
  await fetchDownload(p,"#pdf","%PDF");
  await printCheck(p,"#paper","#print");
  assert.deepEqual(requests.slice(before),[],"receipt first offline export attempted a request");
  assert.deepEqual(errors,[]);
 }finally{await context.close()}
}
async function bol(){
 const {context,page:p,requests,errors}=await pageForViewport(390);
 try{
  const route=normalV15Pairs[3];await open(p,route.path);assert.equal(await p.title(),route.title);
  let unblock;const paused=new Promise(resolve=>{unblock=resolve});
  await p.route("**/workspace/bill-of-lading-generator/mount.mjs",async r=>{await paused;await r.continue()});
  try{
   const opening=p.waitForURL(origin+route.workspacePath,{waitUntil:"commit"});
   await p.getByRole("link",{name:"Prepare a private shipment"}).click({noWaitAfter:true});await opening;
   await p.locator("#bol-loading").waitFor({state:"visible"});
   assert.equal(await p.locator("#main-content").getAttribute("aria-busy"),"true");
   assert.equal(await p.locator("#sample").evaluate(button=>{button.focus();return button===document.activeElement}),false,"uninitialized BOL accepted focus");
  }finally{unblock()}
  await p.locator("#bol-loading").waitFor({state:"detached"});
  assert.equal(new URL(p.url()).pathname,route.workspacePath);
  assert.deepEqual(await p.evaluate(()=>indexedDB.databases()),[],"opening blank BOL created a database");
  await p.getByRole("button",{name:"Load fictional shipment"}).click();
  await p.waitForFunction(()=>/Shipment weight \(lb\): 290 lb/.test(document.querySelector("#report")?.textContent||""));
  assert.match(await p.locator("#report").textContent(),/Package count \(carton\): 7/);
  await context.setOffline(true);const before=requests.length;
  const [file]=await Promise.all([p.waitForEvent("download"),p.getByRole("button",{name:"PDF",exact:true}).click()]);
  assert.equal((await readFile(await file.path())).subarray(0,4).toString("ascii"),"%PDF");
  assert.deepEqual(requests.slice(before),[],"BOL first offline export attempted a request");
  assert.deepEqual(errors,[]);
 }finally{await context.close()}
}
try{
 browser=await chromium.launch(process.env.BDS_CHROMIUM_PATH?{executablePath:process.env.BDS_CHROMIUM_PATH}:{});
 await invoiceAndCatalogue();
 await receipt();
 await bol();
 console.log("Normal V15: 84 public / 81 physical workspaces, strict noindex and same-origin CSP, R81 $64.92 / 12 styles / 2 file languages, 16 R82 files, confirmed R83 $125, R84 7/290, first offline native files.");
}finally{
 if(browser)await browser.close();
 await new Promise(resolve=>server.close(resolve));
}

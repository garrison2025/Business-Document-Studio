import {focusedIndustryPaths} from "../src/config/focused-industry-content.mjs";
import {coreDocumentPaths} from "../src/config/core-document-content.mjs";
import {receiptPaths} from "../src/config/receipt-content.mjs";
import {pdfPaths,xlsxPaths} from "../src/config/format-demand.mjs";
import {taskContent} from "../src/config/task-content.mjs";
import {templates} from "../src/core/templates.mjs";
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {readFile,mkdir} from "node:fs/promises";
import {resolve,extname} from "node:path";
import {chromium} from "playwright";
import {corePages} from "../src/config/page-content.mjs";
import {industryRoutes} from "../src/core/industry-config.mjs";
import {priorityContent} from "../src/config/priority-content.mjs";
const routes=JSON.parse(await readFile("src/config/routes.json","utf8"));
const mime={".html":"text/html; charset=utf-8",".css":"text/css; charset=utf-8",".mjs":"text/javascript; charset=utf-8",".txt":"text/plain; charset=utf-8",".docx":"application/vnd.openxmlformats-officedocument.wordprocessingml.document",".xlsx":"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",".pdf":"application/pdf"};
function start(dir,port){
 const root=resolve(dir),server=createServer(async(req,res)=>{try{
 const p=new URL(req.url,"http://localhost").pathname,path=resolve(root,"."+p+(p.endsWith("/")?"index.html":""));if(!path.startsWith(root+"/"))throw Error("path");
 const bytes=await readFile(path),file=extname(path),attachment=[".docx",".xlsx",".pdf"].includes(file)?{"Content-Disposition":'attachment; filename="'+path.split("/").at(-1)+'"'}:{};res.writeHead(200,{...attachment,"Content-Type":mime[extname(path)]||"application/octet-stream","Content-Security-Policy":"default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'","X-Robots-Tag":"noindex, nofollow","Referrer-Policy":"no-referrer"});res.end(bytes);
 }catch{const bytes=await readFile(resolve(root,"404.html")).catch(()=>Buffer.from("Page not found"));res.writeHead(404,{"Content-Type":"text/html; charset=utf-8","X-Robots-Tag":"noindex, nofollow","Referrer-Policy":"no-referrer"});res.end(bytes)}});
 return new Promise((resolve,reject)=>{server.once("error",reject);server.listen(port,()=>resolve(server))});
}
const servers=[];let browser;
try{
 servers.push(await start("dist/public-preview",4173));servers.push(await start("dist/private-preview",4174));
 browser=await chromium.launch({headless:true});
 const context=await browser.newContext({viewport:{width:390,height:844}});
 const page=await context.newPage();const errors=[],external=[],bad=[];
 page.on("pageerror",e=>errors.push(String(e)));page.on("response",r=>{if(r.status()>=400&&!r.url().endsWith("/favicon.ico"))bad.push(r.status()+" "+r.url())});page.on("request",r=>{if(!["http://localhost:4173","http://localhost:4174"].some(o=>r.url().startsWith(o+"/"))&&!r.url().startsWith("blob:"))external.push(r.url())});
 await mkdir("artifacts/browser",{recursive:true});
 for(const origin of ["http://localhost:4173","http://localhost:4174"]){const response=await context.request.get(origin+"/not-a-document-tool-qa/");assert.equal(response.status(),404);assert.match(response.headers()["x-robots-tag"],/noindex/);assert.match(await response.text(),/page not found/i);}

 const viewports=[320,360,390,1440];
 async function checkWidths(label,kind){
  for(const width of viewports){
   await page.setViewportSize({width,height:width===1440?1000:844});
   const state=await page.evaluate(kind=>{
    const main=document.querySelector("main"),header=document.querySelector("header"),m=main.getBoundingClientRect(),h=header.getBoundingClientRect();
    const visible=el=>el.getClientRects().length>0&&getComputedStyle(el).visibility!=="hidden";
    const bad=Array.from(document.querySelectorAll("a,button,input,select,textarea")).filter(visible).filter(el=>{if(el.classList.contains("skip-link"))return false;const r=el.getBoundingClientRect();return r.width>0&&(r.left<-1||r.right>innerWidth+1)}).map(el=>el.id||el.textContent.trim().slice(0,35)||el.tagName);
    return {scroll:document.documentElement.scrollWidth,view:innerWidth,main:m.width,header:h.width,bad,mainId:main.id,nav:!!document.querySelector(kind==="public"?".main-nav":".workspace-menu")};
   },kind);
   assert.ok(state.scroll<=width+1,label+" "+width+"px horizontal overflow "+JSON.stringify(state));
   assert.deepEqual(state.bad,[],label+" "+width+"px control clipping");
   assert.ok(state.main<=1241&&state.header<=width+1,label+" container size");
   assert.equal(state.mainId,"main-content");assert.ok(state.nav,label+" missing navigation");
  }
  await page.setViewportSize({width:390,height:844});
 }
 async function checkPublicMenu(){const menu=page.locator(".mobile-nav > summary");await menu.focus();await page.keyboard.press("Enter");assert.equal(await page.locator(".mobile-nav").getAttribute("open"),"");assert.equal(await page.locator(".mobile-nav nav a").count(),7);assert.ok(await page.locator(".mobile-nav nav a").first().isVisible());assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);await page.keyboard.press("Enter");}
 await page.goto("http://localhost:4173/");assert.equal(await page.locator(".tool").count(),81);assert.equal(await page.locator(".directory-nav a").count(),6);for(const a of await page.locator(".directory-nav a").all()){const href=await a.getAttribute("href");assert.equal(await page.locator(href).count(),1)}await checkWidths("public home","public");await checkPublicMenu();assert.equal(await page.locator(".quick-grid").evaluate(e=>getComputedStyle(e).gridTemplateColumns.split(" ").length),2);await page.screenshot({path:"artifacts/browser/public-home-mobile.png",fullPage:true});
 for(const r of routes){
  await page.goto("http://localhost:4173"+r.path);assert.equal(await page.locator("h1").count(),1);await checkWidths("public "+r.path,"public");await checkPublicMenu();assert.equal(await page.locator('[itemtype="https://schema.org/BreadcrumbList"] [itemprop="itemListElement"]').count(),3);assert.equal(await page.locator(".crumb [aria-current=page]").count(),1);
  if(priorityContent[r.path]){const ids=["blank-word","receipt-example",...(pdfPaths.includes(r.path)?["blank-pdf"]:[]),...(xlsxPaths.includes(r.path)?["blank-excel"]:[])];for(const id of ids)assert.equal(await page.locator("#"+id).count(),1,r.path+" "+id);for(const id of r.path==="/invoice-templates/"?["by-format","by-industry"]:ids){assert.equal(await page.locator('.receipt-actions a[href="#'+id+'"]').count(),1,r.path+" "+id);assert.equal(await page.locator("#"+id).count(),1,r.path+" "+id)}assert.ok(await page.locator(".receipt-actions").isVisible());}
  if([...receiptPaths,...coreDocumentPaths,...focusedIndustryPaths].includes(r.path)){for(const id of ["blank-word","blank-pdf","receipt-example"]){assert.equal(await page.locator('.receipt-actions a[href="#'+id+'"]').count(),1);assert.equal(await page.locator("#"+id).count(),1)}await page.setViewportSize({width:360,height:800});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,"core document public 360px overflow");await page.screenshot({path:"artifacts/browser/"+r.path.split("/")[1]+"-360.png",fullPage:true});await page.setViewportSize({width:390,height:844})}
  if(r.path==="/invoice-templates/"){
   assert.equal(await page.locator(".directory-formats article").count(),5);assert.equal(await page.locator(".industry-directory details").count(),5);
   for(const d of await page.locator(".industry-directory details").all())await d.locator("summary").click();
   assert.equal(await page.locator(".industry-directory a[download]").count(),42);
   await checkWidths("expanded template directory","public");
   assert.ok(await page.locator(".industry-directory a[download]").first().isVisible());
  }
  const specialistTotals={"/invoice/rental/":"USD 1200.00","/invoice/web-development/":"USD 900.00","/estimate/cleaning/":"USD 200.00"};if(specialistTotals[r.path]){assert.equal(await page.locator(".specialist-example").count(),1);assert.ok((await page.locator(".specialist-example").textContent()).includes(specialistTotals[r.path]));}
  const files=[];
  if(priorityContent[r.path]){
   assert.equal(await page.locator(".questions details").count(),priorityContent[r.path].faq.length);
   assert.match(await page.locator(".priority").textContent(),/FICTIONAL EXAMPLE/);files.push(["blank-template.docx","word"]);
  }
  if(taskContent[r.path]){
   assert.equal(await page.locator(".questions details").count(),taskContent[r.path].faq.length);
   assert.match(await page.locator(".priority").textContent(),/ILLUSTRATIVE EXAMPLE/);
   if(r.path==="/invoice-templates/word/")for(const t of templates)files.push(["invoice-"+t.id+".docx","word"]);
   if(["/invoice-templates/excel/","/invoice-templates/google-sheets/"].includes(r.path))files.push(["invoice-template.xlsx","formula"]);
   if(r.path==="/invoice-tracker/")files.push(["invoice-tracker-template.xlsx","formula"]);
  }
  if(pdfPaths.includes(r.path))for(const paper of ["letter","a4"])files.push(["blank-"+paper+".pdf","printable","structured-"+r.path.split("/").filter(Boolean).join("-")+"-"+paper+".pdf"]);
  if(xlsxPaths.includes(r.path))files.push(["blank-template.xlsx","manual"]);
  if(r.path==="/invoice-templates/pdf/")for(const paper of ["letter","a4"])for(const kind of ["fillable","printable","example"])files.push([kind+"-"+paper+".pdf",kind,"public-"+kind+"-"+paper+".pdf"]);
  if(r.id==="P84")for(const mode of ["blank","sample"])for(const ext of ["pdf","docx","xlsx"])files.push([mode+"-bol."+ext,ext==="xlsx"?"formula":ext]);
  for(const [filename,type,artifact] of files){
   const href=r.path+filename,download='a[download][href="'+href+'"]';
   // This sample has a hero shortcut and the original link in the sample-size section.
   // All other download URLs still have exactly one link on their tool page.
   const scopes=href==="/invoice-templates/pdf/example-letter.pdf"?[".hero .receipt-actions","#pdf-examples"]:[""];
   assert.equal(await page.locator(download).count(),scopes.length,"Unexpected download link count: "+href);
   for(const [i,scope] of scopes.entries()){
    const selector=(scope?scope+" ":"")+download,location=scope?" via "+scope:"",label=href+location;
    assert.equal(await page.locator(selector).count(),1,"Expected exactly one download link: "+label);
    // Each link is clicked in a fresh browser context for download permissions.
    const dc=await browser.newContext({viewport:{width:390,height:844},acceptDownloads:true});
    try{
     const dp=await dc.newPage();dp.on("pageerror",e=>errors.push(String(e)));dp.on("response",x=>{if(x.status()>=400&&!x.url().endsWith("/favicon.ico"))bad.push(x.status()+" "+x.url())});
     dp.on("request",x=>{if(!x.url().startsWith("http://localhost:4173/")&&!x.url().startsWith("blob:"))external.push(x.url())});
     await dp.goto("http://localhost:4173"+r.path);
     const link=dp.locator(selector);await link.scrollIntoViewIfNeeded();
     console.log("Clicking public download: "+label);
     const [dl]=await Promise.all([dp.waitForEvent("download",{timeout:15000}),link.click()]);assert.equal(dl.suggestedFilename(),filename,label);assert.equal(await dl.failure(),null,label);
     const bytes=await readFile(await dl.path()),disk=await readFile("dist/public-preview"+href);assert.deepEqual(bytes,disk,label);
     if(filename.endsWith(".pdf")){assert.equal(bytes.subarray(0,8).toString(),"%PDF-1.4");assert.equal(bytes.includes(Buffer.from("/AcroForm")),type==="fillable")}
     else {assert.equal(bytes.readUInt32LE(0),0x04034b50);if(type==="formula")assert.ok(bytes.includes(Buffer.from("<f>")))}
     if(artifact&&i===0)await dl.saveAs("artifacts/browser/"+artifact);
     console.log("Verified actual download: "+label);
    }finally{await dc.close()}
   }
  }
  const link=page.getByRole("link",{name:"Open private tool",exact:true});assert.equal(await link.getAttribute("href"),"http://localhost:4174"+r.path);
  await link.click();await page.waitForURL("http://localhost:4174"+r.path);await page.waitForLoadState("load");
  const industry=industryRoutes.find(x=>x.path===r.path),core=corePages[r.path];
  if(industry){await page.waitForFunction(p=>document.querySelector("#indPath")?.value===p,r.path);assert.ok(await page.locator("#indFields input").count()>0)}
  else if(core?.[1]==="index.html")assert.equal(await page.locator("#kind").inputValue(),core[2]);
  else if(core?.[1]==="operations.html")assert.equal(await page.locator("#opKind").inputValue(),core[2]);
  else if(core?.[1]==="settlements.html")assert.equal(await page.locator("#stKind").inputValue(),core[2]);
  else if(core?.[1]==="tracker.html")await page.locator("#list").waitFor();
  else if(r.path.includes("calculator"))await page.locator("#calcResults dd").first().waitFor();
  else if(r.path.startsWith("/invoice-templates"))assert.equal(await page.locator("[data-template]").count(),12);
  await checkWidths("private "+r.path,"private");
  if(industry||core?.[1]==="operations.html"||core?.[1]==="settlements.html"){assert.equal(await page.locator(".preview-empty").count(),1);assert.ok(await page.locator(".preview-empty h2").isVisible());}
  if(core?.[1]==="index.html"){await page.setViewportSize({width:320,height:844});assert.equal(await page.locator(".workspace-shortcuts").isVisible(),false);assert.ok(await page.locator("header.top").evaluate(e=>e.getBoundingClientRect().height)<=85);await page.setViewportSize({width:390,height:844});}
  const menu=page.locator(".workspace-menu > summary");await menu.focus();await page.keyboard.press("Enter");assert.equal(await page.locator(".workspace-menu").getAttribute("open"),"");assert.equal(await page.locator(".workspace-menu nav a").count(),7);assert.equal(await page.locator(".workspace-menu nav a").first().isVisible(),true);await page.keyboard.press("Enter");
  if(["/invoice-generator/","/invoice/auto-repair/","/rent-receipt/","/purchase-order/","/invoice-tracker/","/invoice-templates/","/invoice-calculator/"].includes(r.path)){
   const name=r.path.split("/").filter(Boolean).join("-");await page.setViewportSize({width:320,height:844});await page.screenshot({path:"artifacts/browser/ui-"+name+"-320.png",fullPage:true});await page.setViewportSize({width:1440,height:1000});await page.screenshot({path:"artifacts/browser/ui-"+name+"-1440.png",fullPage:true});await page.setViewportSize({width:390,height:844});
  }
  if(r.path==="/invoice/handyman/"){
   // Synthetic unsaved R31: an independently agreed call-out fee is not an automatic minimum.
   await page.setViewportSize({width:320,height:844});
   const hint=page.locator("#indHandymanCalloutHint"),lines=page.locator("#indLines .industry-line");
   assert.equal(await hint.count(),1);
   assert.equal(await hint.isVisible(),true);
   assert.match(await hint.textContent(),/adds the full amount.*does not apply a minimum charge/);
   assert.match(await hint.textContent(),/only the difference below that minimum is extra/);
   const line=(index,key)=>lines.nth(index).locator('[data-key="'+key+'"]');
   const expectTotal=async total=>assert.equal(await page.locator("#indPaper .op-total").textContent(),"Total: USD "+total);
   for(const [id,value] of [["indNumber","QA-R31"],["indBusiness","Synthetic repairs"],["indCustomer","Synthetic customer"],["indDate","2026-12-15"],["indTarget","2026-12-31"]])await page.locator("#"+id).fill(value);
   await line(0,"quantity").fill("2");
   await line(0,"price").fill("55");
   await page.locator("#indAdd").click();
   await line(1,"category").selectOption("materials");
   await line(1,"price").fill("40");
   await expectTotal("150.00");
   await line(0,"quantity").fill("1");
   await line(0,"price").fill("20");
   await expectTotal("60.00");
   await page.locator("#indAdd").click();
   assert.deepEqual(await line(2,"category").locator("option").allTextContents(),["Labor (hour)","Materials (unit)","Call-out fee (visit)","Waste removal (load)"]);
   assert.equal(await line(2,"category").getAttribute("aria-describedby"),await hint.getAttribute("id"));
   await line(2,"category").selectOption("callout");
   await line(2,"price").fill("100");
   await expectTotal("160.00");
   // This fixed synthetic input does not assign any tax or imply a separate minimum category.
   await line(2,"description").fill("Agreed minimum difference");
   await line(2,"price").fill("40");
   await expectTotal("100.00");
   assert.equal(await page.locator("#indError").textContent(),"");
   assert.equal(await page.locator("#indWord").isEnabled(),true);
   assert.equal(await page.locator("#indExcel").isEnabled(),true);
   await checkWidths("handyman filled workbench","private");
  }
  if(r.path==="/invoice/event-planner/"){
   for(const [id,value] of [["indNumber","QA-R78"],["indBusiness","Synthetic events"],["indCustomer","Synthetic client"],["indDate","2025-11-15"],["indTarget","2025-12-15"]])await page.locator("#"+id).fill(value);
   const rows=page.locator("#indLines .industry-line");
   await rows.first().locator('[data-key="price"]').fill("400");
   await page.locator("#indAdd").click();
   await rows.nth(1).locator('[data-key="category"]').selectOption("vendor");
   await rows.nth(1).locator('[data-key="price"]').fill("100");
   await page.locator("#indLibrary > summary").click();
   await page.locator("#indSave").click();
   await page.locator("#indDepositPanel > summary").click();
   await page.locator("#indDepositAmount").fill("150");
   await page.locator("#indDepositDate").fill("2025-11-14");
   await page.locator("#indDepositReference").fill("SYNTHETIC-DEP");
   await page.locator("#indDepositConfirmed").check();
   page.once("dialog",dialog=>dialog.accept());
   await page.locator("#indDepositSave").click();
   await page.locator("#indPaper").getByText(/Outstanding after deposit.*350[.]00/).waitFor();
   const paper=await page.locator("#indPaper").innerText();
   assert.match(paper,/Total: USD 500[.]00/);
   assert.doesNotMatch(paper,/No payment recorded/);
   assert.ok(await page.locator("#indDepositSave").isDisabled());
  }
  if(r.id==="P84"){
   const field=(key,root=page)=>root.locator('[data-key="'+key+'"]');
   for(const [k,v] of Object.entries({number:"TEST-84",shipper:"Sample mill",consignee:"Sample dock",carrier:"Fictional road",date:"2026-12-01"}))await field(k).fill(v);
   await field("freight").selectOption("Prepaid");
   for(const [i,count,weight] of [[0,"4","50"],[1,"3","30"]]){
    if(i)await page.locator("#add").press("Enter");
    const row=page.locator("#cargo .line").nth(i);
    await field("description",row).fill("Synthetic boxes "+i);
    await field("count",row).fill(count);
    await field("weight",row).fill(weight);
   }
   assert.match(await page.locator("#preview").innerText(),/Box × 7 .*290 lb/);
   await page.locator("#confirm").check();
   for(const ext of ["pdf","docx","xlsx"]){
    const [download]=await Promise.all([page.waitForEvent("download"),page.locator('[data-out="'+ext+'"]').click()]);
    const bytes=await readFile(await download.path());
    assert.ok(bytes.includes(Buffer.from("290"))&&bytes.includes(Buffer.from("TEST-84")));
   }
   await page.locator("#save").click();
   await page.waitForFunction(()=>document.querySelector("#history").options.length===1);
   await field("number").fill("TEST-85");
   assert.equal(await page.locator("#confirm").isChecked(),false);
   await page.locator("#save").click();
   await page.waitForFunction(()=>document.querySelector("#history").options.length===2);
   await page.locator("#library > summary").click();
   const [backup]=await Promise.all([page.waitForEvent("download"),page.locator("#backup").click()]);
   await page.locator("#history").selectOption({index:1});
   await page.locator("#open").click();
   await page.waitForFunction(()=>document.querySelector("#ref").textContent==="TEST-84");
   await page.locator("#upload").setInputFiles(await backup.path());
   await page.waitForFunction(()=>document.querySelector("#history").options.length===4);
   assert.equal(await field("number").inputValue(),"TEST-85");
  }
  console.log("Entry route passed: "+r.path);
 }
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);assert.deepEqual(bad,[]);
 await page.setViewportSize({width:1440,height:1000});await page.goto("http://localhost:4173/");await page.screenshot({path:"artifacts/browser/public-home-desktop.png",fullPage:true});
 await page.goto("http://localhost:4173/invoice/auto-repair/");await page.screenshot({path:"artifacts/browser/public-auto-repair.png",fullPage:true});
 await context.close();console.log("All 81 public/private route pairs passed browser entry, four viewport and workspace navigation checks.");
}finally{if(browser)await browser.close();for(const s of servers)await new Promise(r=>s.close(r))}

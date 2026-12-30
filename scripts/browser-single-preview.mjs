import {checkBillingReview} from "./check-billing-review.mjs";
import {checkReports} from "./check-reports.mjs";
import {checkBillingPortability} from "./check-billing-portability.mjs";
import {checkQuickReplacement} from "./check-quick-replacement.mjs";
import {checkDocumentLibrary} from "./check-document-library.mjs";
import {checkFreightFullRestore} from './check-freight-full-restore.mjs';
import {checkIndustryManualSaveProtection} from "./check-industry-manual-save-protection.mjs";
import {checkManualSaveProtection} from "./check-manual-save-protection.mjs";
import {checkWorkspaceBackupSafety} from "./check-workspace-backup-safety.mjs";
import {checkHistoryRestoreFocus} from "./check-history-restore-focus.mjs";
import {checkIndustryProgressConflict} from "./check-industry-progress-conflict.mjs";
import assert from "node:assert/strict";
import {checkProposedNoteNavigation} from "./check-proposed-note-navigation.mjs";
import {createHash} from "node:crypto";
import {invoiceStyles} from "../src/core/invoice-styles.mjs";
import {createServer} from "node:http";
import {readFile,mkdir} from "node:fs/promises";
import {extname,resolve} from "node:path";
import {chromium} from "playwright";
const root=resolve("dist/site");
import {routes as allRoutes} from "./evidence-routes.mjs";
const routes=allRoutes.slice(0,80);
const expandedSearch=JSON.parse(await readFile("scripts/expanded-search-cases.json","utf8"));
const searchCases=[
 ...Object.entries(expandedSearch).flatMap(([path,queries])=>queries.map(query=>[query,path])),
 ...allRoutes.map(r=>[r.primaryIntent,r.path]),
 ["receipt maker","/receipt-generator/"],["quotation maker","/quote-generator/"],
 ["hourly invoice template","/invoice/hourly/"],["mechanic invoice","/invoice/auto-repair/"],
 ["subcontractor invoice","/invoice/contractor/"],["attorney billing template","/invoice/law-firm/"],
 ["short form bill of lading","/bill-of-lading-generator/"],
 ["invoice tracker excel template","/invoice-tracker/"]
];
const headers=Object.fromEntries((await readFile(root+"/_headers","utf8")).trim().split("\n").slice(1).map(s=>{
 const i=s.indexOf(":");return [s.slice(0,i).trim(),s.slice(i+1).trim()];
}));
const type={".html":"text/html; charset=utf-8",".css":"text/css",".png":"image/png",".webp":"image/webp",".woff":"font/woff",".mjs":"text/javascript",".docx":"application/vnd.openxmlformats-officedocument.wordprocessingml.document",".xlsx":"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",".pdf":"application/pdf"};
const server=createServer(async(req,res)=>{
 try{
  const p=new URL(req.url,"http://local").pathname.replace(/\/$/,"/index.html"),f=resolve(root,"."+p);
  assert.ok(f.startsWith(root+"/"));
  const bytes=await readFile(f);res.writeHead(200,{...headers,"Content-Type":type[extname(f)]||"application/octet-stream"}).end(bytes);
 }catch{if(!res.headersSent)res.writeHead(404,{...headers,"Content-Type":"text/html"});res.end()}
});
await new Promise(r=>server.listen(0,"127.0.0.1",r));
const base="http://127.0.0.1:"+server.address().port;
async function gotoReady(page,url){
 const response=await page.goto(url);
 // Private actions/assertions refer to the actual pre-existing editor, not the inert shell.
 if(response?.ok()&&new URL(url).pathname.startsWith("/workspace/")&&await page.locator('script[src="/workspace/r51-bridge-start.mjs"]').count())
  await page.locator('html[data-r51-bridge-mode="legacy"] main:not([hidden]):not([inert])').waitFor({state:"visible"});
 return response;
}
let browser;
try{
 browser=await chromium.launch(process.env.BDS_CHROMIUM_PATH?{executablePath:process.env.BDS_CHROMIUM_PATH}:{});
 await checkBillingPortability(browser,base);
 await checkBillingReview(browser,base);
 await checkReports(browser,base);
 const ctx=await browser.newContext({viewport:{width:390,height:844},reducedMotion:"reduce"}),p=await ctx.newPage();
 const bad=[],errors=[],external=[],post=[],leaked=[];
 p.on("pageerror",e=>errors.push(e.message));
 p.on("response",r=>{if(r.status()>=400&&!r.url().endsWith("/favicon.ico"))bad.push(r.url())});
 p.on("request",r=>{
  const u=r.url();if(!u.startsWith(base+"/")&&!u.startsWith("blob:"))external.push(u);
  if(r.method()!=="GET"||r.postData())post.push(u);
  if(/SYNTHQA|Synthetic/i.test(u))leaked.push(u);
 });
 // Localized and freight pages have distinct layouts outside the original directory.
 for(const {path} of allRoutes.slice(80)){
  for(const prefix of ["","/workspace"]){
   const url=base+prefix+path;
   const response=await gotoReady(p,url);
   assert.equal(response.status(),200,url);
   assert.equal(response.headers()["x-robots-tag"],"noindex, nofollow",url);
   if(!prefix&&path==="/bill-of-lading-generator/"){
    const preview=p.locator(".bol-document-preview");
    await preview.scrollIntoViewIfNeeded();
    await preview.evaluate(img=>img.decode());
   }
   for(const width of [320,390,1440]){
    await p.setViewportSize({width,height:844});
    await p.evaluate(()=>document.fonts.ready.then(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done())))));
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),url+" overflow at "+width);
   }
  }
 }
 await p.setViewportSize({width:390,height:844});
 const warm={
  tint:"rgb(242, 239, 231)",ink:"rgb(29, 28, 26)",muted:"rgb(92, 88, 82)",brand:"rgb(157, 8, 12)"
 };
 async function checkScreenColors(where,selector,field,value){
  // Media state/disabled bindings can be updated before Chromium's next style pass.
  const colors=await p.locator(selector).evaluateAll(async(elements,what)=>{
   await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
   return elements.filter(x=>x.isConnected).map(x=>getComputedStyle(x)[what]);
  },field);
  for(const got of colors)assert.equal(got,value,where+" "+selector+" "+field);
  return colors.length;
 }
 let samplesChecked=0,placeholdersChecked=0;
 await gotoReady(p,base+"/");
 await mkdir("artifacts/browser",{recursive:true});
 for(const width of [320,390,768,1440,2048]){
  await p.setViewportSize({width,height:900});
  await p.locator("#stationery-directory-title").waitFor();
  await p.evaluate(()=>document.fonts.ready);
  await p.locator(".stationery-hero-image").evaluate(img=>img.decode());
  assert.equal(await p.locator(".stationery-home main #tool-directory .tool").count(),86);
  assert.equal(await p.locator(".stationery-home main #tool-directory .directory-nav a").count(),7);
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,"home overflow "+width);
  assert.ok(await p.locator("#tool-directory").evaluate(e=>e.getBoundingClientRect().left>=20),"directory gutter");
  assert.equal(await p.locator("#tool-directory .tool").first().evaluate(e=>getComputedStyle(e).borderRadius),"0px");
  if(width===390||width===1440)await p.locator("#tool-directory").screenshot({path:"artifacts/browser/stationery-directory-"+width+".png"});
 }
 // Directory enhancement must not hide the static links when JS fails.
 const staticDirectory=await browser.newContext({javaScriptEnabled:false,viewport:{width:320,height:844}});
 try{
  const plain=await staticDirectory.newPage();
  await plain.goto(base+"/");
  const links=plain.locator("#tool-directory a.tool:visible");
  assert.deepEqual((await links.evaluateAll(nodes=>nodes.map(n=>n.getAttribute("href")))).sort(),allRoutes.map(r=>r.path).sort());
  await plain.locator('a.tool[href="/es/generador-de-recibos/"]').click();
  assert.equal(plain.url(),base+"/es/generador-de-recibos/");
 }finally{await staticDirectory.close()}
 const query=p.getByRole("searchbox",{name:"Find a document maker"});
 // Compare results to download links in the assembled site, independent of card metadata.
 const downloadPages=await Promise.all(allRoutes.map(async ({path})=>{
  const html=await readFile(root+path+"index.html","utf8");
  return {path,links:Array.from(html.matchAll(/<a\b[^>]*\bdownload\b[^>]*href="([^"]+)"/g),m=>m[1])};
 }));
 for(const width of [320,390,1440]){
  await p.setViewportSize({width,height:844});
  const matches=p.locator("#tool-directory .directory-group .tool:visible");
  assert.deepEqual((await matches.evaluateAll(nodes=>nodes.map(n=>n.getAttribute("href")))).sort(),allRoutes.map(r=>r.path).sort());
  for(const [term,ids] of [
   ["roofing Word",["P44","P59","P66"]],["roofing quotes docx",["P66"]],
   ["auto repair PDF",["P19"]],["auto repair DOCX",["P19","P50"]],
   ["BOL PDF",["P84"]],["BOL Excel",["P84"]],["BOL docx",["P84"]],
   ["roofing quotes",["P66"]],["roofing estimates",["P59"]],["AUTO REPAIR INVOICES",["P19"]],["BOL",["P84"]],["Spanish invoice",["P81","P82"]],["factura",["P81","P82"]],["recibo",["P83"]],["espanol",["P81","P82","P83"]],["español",["P81","P82","P83"]]]){
   await query.fill(term);
   assert.deepEqual(await matches.evaluateAll(nodes=>nodes.map(n=>n.getAttribute("href"))),allRoutes.filter(r=>ids.includes(r.id)).map(r=>r.path),term);
   assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  }
  for(const [term,ext] of [["Word","docx"],["DOCX","docx"],["PDF","pdf"],["Excel","xlsx"],["XLSX","xlsx"]]){
   const expected=downloadPages.filter(p=>p.links.some(h=>h.endsWith("."+ext))).map(p=>p.path).sort();
   assert.ok(expected.length,term);
   await query.fill(term);
   assert.deepEqual((await matches.evaluateAll(nodes=>nodes.map(n=>n.getAttribute("href")))).sort(),expected,term);
  }
  for(const term of ["invoice","receipt","quote","estimate","template","factura","recibo"]){
   await query.fill(term);
   const singular=await matches.evaluateAll(nodes=>nodes.map(n=>n.getAttribute("href")));
   assert.ok(singular.length>0,term);
   await query.fill(term+"s");
   assert.deepEqual(await matches.evaluateAll(nodes=>nodes.map(n=>n.getAttribute("href"))),singular,term+"s");
  }
  if(width===390)for(const [term,path] of searchCases){
   await query.fill(term);
   assert.deepEqual(await matches.evaluateAll(nodes=>nodes.map(n=>n.getAttribute("href"))),[path],term);
  }
  await query.fill("auto repair");
  assert.equal(await p.locator("#tool-directory .directory-group .tool:visible").count(),2);
  assert.equal(await p.getByRole("status").filter({hasText:"2 matching tools"}).count(),1);
  await query.fill("no-such-document-xyz");
  assert.equal(await p.locator("#tool-directory .directory-group .tool:visible").count(),0);
  await p.getByRole("button",{name:"Clear",exact:true}).click();
  assert.equal(await p.locator("#tool-directory .directory-group .tool:visible").count(),86);
  assert.equal(await query.evaluate(e=>document.activeElement===e),true);
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 }
 for(const path of ["/about/","/privacy/","/terms/","/help/","/contact/"]){
  const response=await gotoReady(p,base+path);assert.equal(response.status(),200);
  assert.match(response.headers()["x-robots-tag"],/noindex/);
  assert.equal(await p.locator("main h1").count(),1);
  assert.equal(await p.getByRole("navigation",{name:"Site information"}).getByRole("link").count(),5);
 }
 await gotoReady(p,base+"/");
 await p.setViewportSize({width:390,height:844});
 await p.locator("#stationery-kind").selectOption("/workspace/quote-generator/");
 assert.equal(await p.locator("#stationery-create").getAttribute("href"),"/workspace/quote-generator/");
 await p.getByRole("link",{name:"Open workspace",exact:true}).click();assert.equal(p.url(),base+"/workspace/");
 const rootMenu=p.locator(".workspace-menu > summary");await rootMenu.click();
 await p.getByRole("link",{name:"Public tool directory",exact:true}).click();assert.equal(p.url(),base+"/");
 // Sample every visual family at real width boundaries. The full route
 // inventory is independently checked below, not inferred from a sample.
 for(const width of [320,390,768,1440]){
  await p.setViewportSize({width,height:900});
  for(const [name,path] of [
   ["invoice-guide","/invoice-generator/"],["industry-guide","/invoice/hvac/"],
   ["calculator-guide","/invoice-calculator/"],["receipt-guide","/sales-receipt/"],
   ["template-library","/invoice-templates/"],["invoice-editor","/workspace/invoice-generator/"],
   ["industry-editor","/workspace/invoice/hvac/"],["calculator-editor","/workspace/invoice-calculator/"],
   ["receipt-editor","/workspace/sales-receipt/"],["style-picker","/workspace/invoice-templates/"],
   ["tracker","/workspace/tracker.html"],["purchase-order","/workspace/purchase-order/"]
  ]){
   await gotoReady(p,base+path);await p.evaluate(()=>document.fonts.ready);
   const ui=await p.evaluate(()=>{
    const heading=document.querySelector("main h1"),mark=document.querySelector(".stationery-brand>span"),nav=document.querySelector(".stationery-shell .stationery-button");
    return {h1:heading&&getComputedStyle(heading).fontFamily,mark:mark&&getComputedStyle(mark).color,nav:nav&&getComputedStyle(nav).backgroundColor,h1s:document.querySelectorAll("main h1").length,overflow:document.documentElement.scrollWidth>innerWidth}
   });
   assert.match(ui.h1,/BDS Display/i,name+" "+width+" heading font");
   assert.equal(ui.mark,"rgb(157, 8, 12)",name+" "+width+" mark");
   assert.equal(ui.nav,ui.mark,name+" "+width+" action color");
   assert.equal(ui.h1s,1,name+" "+width+" heading count");
   assert.equal(ui.overflow,false,name+" "+width+" overflow");
   if(name.endsWith("-guide")){
    assert.equal(await p.locator(".hero").evaluate(e=>getComputedStyle(e).backgroundColor),"rgba(0, 0, 0, 0)",name+" "+width+" ruled hero");
    assert.equal(await p.locator(".hero a.primary").first().evaluate(e=>getComputedStyle(e).backgroundColor),"rgb(157, 8, 12)",name+" "+width+" tool CTA");
   }
   await p.screenshot({path:"artifacts/browser/stationer-"+name+"-"+width+".png"});
  }
 }
 await p.setViewportSize({width:390,height:844});
 await gotoReady(p,base+"/invoice-generator/");
 const more=p.getByText("More tools",{exact:true});
 await more.press("Enter");
 assert.equal(await p.getByRole("navigation",{name:"Document tool links"}).getByRole("link",{name:"Receipts",exact:true}).getAttribute("href"),"/receipt-generator/");
 await more.press("Enter");
 assert.equal(await p.getByRole("navigation",{name:"Document tool links",includeHidden:true}).isVisible(),false);
 console.log("Stationer 12 families x 4 sizes; image/font/primary action/navigation checks passed.");
 for(const {path} of routes){
  const publicResponse=await gotoReady(p,base+path);
  assert.equal(publicResponse.status(),200,path);
  assert.equal(await p.locator(".stationery-shell .stationery-brand:visible").count(),1,path);
  assert.equal(await p.locator('link[href="/a7s-ui/brand/stationer-tools.css"]').count(),1,path);
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,path+" mobile overflow");
  assert.equal(publicResponse.headers()["x-robots-tag"],"noindex, nofollow",path);
  assert.match(publicResponse.headers()["content-security-policy"],/connect-src 'none'/);
  if(path==="/invoice-templates/"){
   assert.deepEqual(await p.locator("script").evaluateAll(s=>s.map(x=>x.getAttribute("src"))),["/a7s-ui/library-island.mjs"]);
   const trail=p.getByRole("navigation",{name:"Breadcrumb",exact:true});
   await trail.waitFor();
   assert.equal(await trail.locator("ol").getAttribute("itemtype"),"https://schema.org/BreadcrumbList");
   assert.deepEqual(await trail.getByRole("listitem").evaluateAll(items=>items.map(item=>[
    item.getAttribute("itemtype"),item.querySelector('[itemprop="name"]').textContent,
    item.querySelector('meta[itemprop="position"]').content,item.getAttribute("aria-current")
   ])),[
    ["https://schema.org/ListItem","All tools","1",null],
    ["https://schema.org/ListItem","Templates","2","page"]
   ]);
   const allTools=trail.getByRole("link",{name:"All tools",exact:true});
   assert.equal(await allTools.getAttribute("href"),"/");
   assert.equal(await allTools.getAttribute("itemprop"),"item");
   await allTools.press("Enter");assert.equal(p.url(),base+"/");
   await gotoReady(p,base+path);
   const checkIndex=JSON.parse(await readFile("ui-a7s/src/bds/library-index.json","utf8"));
   {
    // Read actual download URLs, independently of the React matcher and display labels.
    const tests=[
     ["docx","Word (DOCX)",f=>f.endsWith(".docx")],
     ["xlsx","Excel (XLSX)",f=>f.endsWith(".xlsx")],
     ["pdf","PDF",f=>f.endsWith(".pdf")],
     ["google-docs","Google Docs import",f=>f.startsWith("/invoice-templates/google-docs/")&&f.endsWith(".docx")],
     ["google-sheets","Google Sheets import",f=>f.startsWith("/invoice-templates/google-sheets/")&&f.endsWith(".xlsx")]
    ];
    const checkIndustryDirectory=async tab=>{
     const expected=allRoutes.filter(r=>r.path.startsWith("/invoice/")).map(r=>r.path).sort();
     assert.equal(expected.length,42);
     const rows=tab.locator("#by-industry .directory-list > div");
     const actual=await rows.evaluateAll(items=>items.map(row=>{
      const path=row.querySelector("a:not([download])")?.getAttribute("href");
      const download=row.querySelector("a[download]")?.getAttribute("href");
      return {path,download};
     }));
     assert.deepEqual(actual.map(x=>x.path).sort(),expected);
     for(const item of actual)assert.equal(item.download,item.path+"blank-template.docx");
    };
    await checkIndustryDirectory(p);
    const search=p.getByRole("searchbox",{name:"Search templates"});
    const industry=p.getByRole("combobox",{name:"Industry"}),format=p.getByRole("combobox",{name:"File format"});
    const kind=p.getByRole("combobox",{name:"Type"}),reset=p.getByRole("button",{name:"Clear",exact:true});
    const status=p.locator(".bds-file-filter [role=status]");
    const titles=()=>p.locator(".bds-file-list button strong").allTextContents();
    const links=()=>p.locator(".bds-file-actions [download]").evaluateAll(a=>a.map(x=>x.getAttribute("href")));
    for(const [term,path] of searchCases){
     await search.fill(term);
     const expected=checkIndex.filter(item=>item.example===path).map(item=>item.title);
     assert.deepEqual(await titles(),expected,term);
     if(!expected.length)assert.equal(await p.locator(".bds-file-empty a").getAttribute("href"),path,term);
    }
    await reset.click();
    await search.focus();
    for(const item of checkIndex)for(const file of item.downloads){
     assert.match(file.href,/\.(docx|xlsx|pdf)$/);
     assert.ok((await readFile(root+file.href)).length>0,file.href);
    }
    for(const width of [320,390,1440]){
     await p.setViewportSize({width,height:844});
     await search.press("Tab");assert.equal(await p.evaluate(()=>document.activeElement.textContent),"Clear");
     await p.keyboard.press("Tab");assert.equal(await p.evaluate(()=>document.activeElement.id),"library-kind");
     await p.keyboard.press("Tab");assert.equal(await p.evaluate(()=>document.activeElement.id),"library-format");
     await p.keyboard.press("Tab");assert.equal(await p.evaluate(()=>document.activeElement.id),"library-industry");
     for(const [value,label,accept] of tests){
      await format.selectOption({label});
      const expected=checkIndex.filter(d=>d.downloads.some(f=>accept(f.href)));
      assert.ok(expected.length,value+" fixture");
      assert.deepEqual(await titles(),expected.map(d=>d.title),width+" "+value);
      assert.equal(await status.textContent(),expected.length+" template"+(expected.length!==1?"s":""),value);
      assert.ok(accept((await links())[0]),value+" matched file first");
      if(value.startsWith("google-"))assert.match(await p.locator(".bds-file-actions [download]").first().textContent(),/import$/);
     }
     await format.selectOption("docx");await industry.selectOption({label:"Auto Repair"});await kind.selectOption("invoice");
     assert.deepEqual(await titles(),["Auto Repair Invoice"]);
     assert.deepEqual(await links(),["/invoice/auto-repair/blank-template.docx","/invoice/auto-repair/blank-a4.pdf","/invoice/auto-repair/blank-letter.pdf"]);
     await format.selectOption("pdf");
     assert.deepEqual(await links(),["/invoice/auto-repair/blank-a4.pdf","/invoice/auto-repair/blank-letter.pdf","/invoice/auto-repair/blank-template.docx"]);
     await kind.selectOption("estimate");assert.deepEqual(await titles(),[]);
     assert.match(await p.locator(".bds-file-empty").textContent(),/Clear the filters/);
     assert.deepEqual(await links(),[]);
     await kind.selectOption("all");await industry.selectOption({label:"HVAC"});await format.selectOption("docx");await search.fill("HVAC word");
     assert.deepEqual(await titles(),checkIndex.filter(d=>d.id==="invoice-hvac"||d.id==="estimate-hvac").map(d=>d.title));
     await reset.press("Enter");
     assert.deepEqual(await Promise.all([kind.inputValue(),industry.inputValue(),format.inputValue(),search.inputValue()]),["all","all","all",""]);
     await p.waitForFunction(()=>document.activeElement.id==="library-search");
     assert.equal((await titles()).length,6);
     for(const [a,b] of [["Word","DOCX"],["Excel","XLSX"]]){
      await search.fill(a);const names=await titles();assert.ok(names.length>0);
      await search.fill(b);assert.deepEqual(await titles(),names,b+" alias");
     }
     assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,width+" format controls overflow");
     await reset.press("Enter");
    }
    for(const [value,,accept] of tests){
     await format.selectOption(value);
     const download=p.locator(".bds-file-actions [download]").first(),url=await download.getAttribute("href");
     const [file]=await Promise.all([p.waitForEvent("download"),download.click()]);
     assert.equal(await file.failure(),null,value);assert.ok(accept(url),value);
     assert.deepEqual(await readFile(await file.path()),await readFile(root+url),value);
    }
    await reset.press("Enter");
    const fallback=await browser.newContext({javaScriptEnabled:false,viewport:{width:320,height:844}});
    try{
     const page=await fallback.newPage(),response=await gotoReady(page,base+path);
     assert.equal(response.headers()["x-robots-tag"],"noindex, nofollow");
     assert.match(response.headers()["content-security-policy"],/connect-src 'none'/);
     await page.getByRole("navigation",{name:"Full directory"}).getByRole("link",{name:/By format/}).press("Enter");
     assert.equal(new URL(page.url()).hash,"#by-format");
     assert.equal(await page.getByRole("link",{name:"Download formula XLSX",exact:true}).getAttribute("href"),"/invoice-templates/excel/invoice-template.xlsx");
     await page.getByRole("navigation",{name:"Full directory"}).getByRole("link",{name:/By industry/}).press("Enter");
     assert.equal(new URL(page.url()).hash,"#by-industry");
     await checkIndustryDirectory(page);
     const autoRepair=page.locator('#by-industry a[href="/invoice/auto-repair/"]');
     assert.equal(await autoRepair.count(),1);
     assert.match(await autoRepair.textContent(),/auto repair invoice/i);
     assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    }finally{await fallback.close()}
    console.log("Template format and industry facets at 320/390/1440; all five real format choices, assets and aliases; all formats actually download; native directory without JavaScript.");
   }
   for(const width of [320,390]){
    await p.setViewportSize({width,height:844});
    const search=p.getByRole("searchbox",{name:"Search templates"});
    await p.getByRole("button",{name:`Browse all ${checkIndex.length} templates`}).click();
    assert.equal(await p.locator(".bds-file-list li").count(),checkIndex.length);
    await search.fill("HVac");
    await p.waitForFunction(()=>document.querySelectorAll(".bds-file-list li").length===2);
    for(const kind of ["invoice","estimate"]){
     await p.locator("#library-kind").selectOption(kind);
     await p.waitForFunction(()=>document.querySelectorAll(".bds-file-list li").length===1);
     await p.getByRole("button",{name:new RegExp("HVAC "+kind)}).press("Enter");
     await p.getByRole("heading",{name:"HVAC "+kind,exact:true}).waitFor();
     await p.waitForFunction(()=>document.activeElement.classList.contains("bds-file-stage"));
     assert.match(await p.locator(".bds-compact-sample").textContent(),/FICTIONAL EXAMPLE.*USD 424\.00/);
     assert.equal(await p.getByRole("link",{name:`Create HVAC ${kind} online`}).getAttribute("href"),`/workspace/${kind}/hvac/`);
     assert.equal(await p.getByRole("link",{name:`Preview HVAC ${kind} example`}).getAttribute("href"),`/${kind}/hvac/`);
     const downloads=await p.locator(".bds-file-actions [download]").evaluateAll(a=>a.map(x=>x.getAttribute("href")).sort());
     assert.deepEqual(downloads,[`/${kind}/hvac/blank-a4.pdf`,`/${kind}/hvac/blank-letter.pdf`,`/${kind}/hvac/blank-template.docx`]);
     assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
     await p.getByRole("button",{name:/Back to list/}).press("Enter");
     await p.waitForFunction(()=>document.activeElement.id==="library-search");
    }
    await p.locator("#library-kind").selectOption("receipt");
    await p.waitForFunction(()=>document.querySelectorAll(".bds-file-list li").length===0);
    await p.getByRole("button",{name:"Clear",exact:true}).click();
    await p.waitForFunction(()=>document.querySelectorAll(".bds-file-list li").length===6);
    assert.equal(await search.inputValue(),"");
   }
   await p.getByRole("button",{name:/Plumbing Estimate/}).press("Enter");
   const [word]=await Promise.all([p.waitForEvent("download"),p.getByRole("link",{name:"Download blank Plumbing Estimate as Word"}).click()]);
   assert.equal(await word.failure(),null);
   assert.deepEqual(await readFile(await word.path()),await readFile(root+"/estimate/plumbing/blank-template.docx"));
   await p.getByRole("button",{name:/Back to list/}).click();
  }else assert.equal(await p.locator("script").count(),0,path);
  assert.equal(await p.locator("body").evaluate(b=>getComputedStyle(b).backgroundColor),"rgb(249, 242, 233)",path);
  samplesChecked+=await checkScreenColors(path,".sample th","backgroundColor",warm.tint);
  await checkScreenColors(path,".sample th","color",warm.ink);
  const link=p.getByRole("link",{name:"Open in workspace",exact:true});
  const expected="/workspace"+path;
  assert.equal(await link.getAttribute("href"),expected,path);
  const response=await gotoReady(p,base+expected);
  assert.equal(response.status(),200,expected);
  assert.equal(await p.locator(".stationery-shell .stationery-brand:visible").count(),1,expected);
  assert.equal(await p.locator('link[href="/a7s-ui/brand/stationer-tools.css"]').count(),1,expected);
  assert.equal(response.headers()["x-robots-tag"],"noindex, nofollow",expected);
  assert.equal(await p.locator("body").evaluate(b=>getComputedStyle(b).backgroundColor),"rgb(249, 242, 233)",expected);
  if(["/invoice-generator/","/estimate-generator/","/quote-generator/"].includes(path))assert.equal(await p.locator("#kind").inputValue(),path.slice(1).split("-")[0],expected+" initial document kind");
  await p.locator("nav[aria-label='Workspace tools']").waitFor({state:"attached"});
  assert.equal(await p.locator('nav[aria-label="Workspace tools"] a').first().getAttribute("href"),"/",expected);
  assert.equal(await p.locator('nav[aria-label="Workspace tools"] a').filter({hasText:/^Back to this tool$/}).getAttribute("href"),path,expected);
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,expected+" mobile overflow");
  for(const source of await p.locator("script[src]").evaluateAll(els=>els.map(x=>x.src)))assert.ok(source.startsWith(base+"/workspace/"),source);
  placeholdersChecked+=await checkScreenColors(expected,".preview-empty","backgroundColor",warm.tint);
  await checkScreenColors(expected,".preview-empty p","color",warm.muted);
  await checkScreenColors(expected,".op-preview th","backgroundColor",warm.tint);
  await checkScreenColors(expected,"button.primary:disabled","backgroundColor","rgb(238, 232, 224)");
  await checkScreenColors(expected,"#copyResult:not(:disabled),body[data-format=word] #download-docx,body[data-format=pdf] #download-pdf,body[data-format=excel] #download-xlsx","backgroundColor",warm.brand);

 }
 assert.ok(samplesChecked>30&&placeholdersChecked>30,"shared palette coverage fell unexpectedly");
 console.log("Computed screen palette matched for "+samplesChecked+" public table cells and "+placeholdersChecked+" workspace placeholders.");
 await p.setViewportSize({width:1440,height:900});
 await gotoReady(p,base+"/workspace/invoice-generator/");
 await p.locator("#main-content:not([inert])").waitFor();
 assert.equal(await checkScreenColors("invoice workbench","#paper th","backgroundColor","rgb(242, 239, 231)")>0,true);
 await p.emulateMedia({media:"print"});
 assert.equal(await p.locator(".stationery-shell").isVisible(),false,"screen masthead must not print");
 await p.waitForFunction(()=>matchMedia("print").matches&&!matchMedia("screen").matches&&getComputedStyle(document.querySelector("#paper th")).backgroundColor==="rgb(32, 52, 73)",null,{timeout:5000});
 assert.equal(await checkScreenColors("invoice print","#paper th","backgroundColor","rgb(32, 52, 73)")>0,true);
 await p.emulateMedia({media:"screen"});
 await p.setViewportSize({width:320,height:540});
 for(const kind of ["purchase-order","delivery-note"]){
  await gotoReady(p,base+"/workspace/"+kind+"/");
  const library=p.locator("#opLibrary > summary"),save=p.locator("#opSave");
  const initialOption=await p.locator("#opSaved option").elementHandle();
  await library.focus();await p.keyboard.press("Enter");
  // Opening the disclosure queues an async IndexedDB list refresh; the save button starts enabled.
  await p.waitForFunction(option=>!option.isConnected&&document.querySelector("#opLibrary").open&&!document.querySelector("#opSave").disabled,initialOption);
  await initialOption.dispose();
  await save.evaluate(el=>scrollBy(0,el.getBoundingClientRect().top-innerHeight+85));
  await save.focus();assert.equal(await save.evaluate(el=>el===document.activeElement),true,kind+" save keyboard focus");
  await p.keyboard.press("Enter");
  await p.waitForFunction(()=>document.querySelector("#opLibraryStatus").textContent.startsWith("Required for this draft:"));
  assert.deepEqual(await p.locator("#opLibraryStatus").evaluate(el=>{
   const area=el.getBoundingClientRect();return {focus:el===document.activeElement,visible:area.top>=0&&area.bottom<=innerHeight};
  }),{focus:true,visible:true},kind+" validation feedback");
  assert.equal(await p.evaluate(()=>import("/workspace/operation-store.mjs").then(m=>m.listOperations()).then(rows=>rows.length)),0);
 }
 // An unsaved standalone dispatch review must not apply to edited shipment details.
 await gotoReady(p,base+"/workspace/delivery-note/");
 {
  const form=id=>p.locator("#"+id),rows=p.locator("#opLines .op-row"),
   exports=["opWord","opExcel","opPrint"],enabled=()=>Promise.all(exports.map(id=>form(id).isEnabled()));
  assert.equal(await form("opKind").inputValue(),"delivery");
  for(const [id,value] of [["opNumber","SYNTHQA-REVIEW-DISPATCH"],["opFrom","Synthetic shipper"],["opTo","Synthetic recipient"],["opReference","SYNTHQA-ORDER"],["opAddress","Synthetic dock"]])await form(id).fill(value);
  const first=rows.first(),field=(row,key)=>row.locator('[data-key="'+key+'"]');
  for(const [key,value] of [["description","Test crates"],["ordered","10"],["prior","1"],["delivered","6"]])await field(first,key).fill(value);
  assert.deepEqual(await enabled(),[false,false,false]);
  await form("opConfirmed").check();
  assert.deepEqual(await p.locator("#opPaper tbody td").allTextContents(),["Test crates","10","1","6","3"]);
  assert.deepEqual(await enabled(),[true,true,true]);
  await field(first,"delivered").fill("7");
  assert.equal(await form("opConfirmed").isChecked(),false,"edited quantities require a fresh standalone dispatch review");
  assert.deepEqual(await enabled(),[false,false,false]);
  assert.match(await form("opError").innerText(),/Confirm actual dispatch/);
  await form("opConfirmed").check();
  assert.deepEqual(await p.locator("#opPaper tbody td").allTextContents(),["Test crates","10","1","7","2"]);
  await form("opNotes").fill("Synthetic packing note");
  assert.equal(await form("opConfirmed").isChecked(),true,"notes do not change the reviewed shipment");
  await form("opAdd").press("Enter");
  assert.equal(await form("opConfirmed").isChecked(),false);
  const last=rows.last();
  await field(last,"description").fill("Extra crate");
  await field(last,"delivered").fill("1");
  await form("opConfirmed").check();
  assert.deepEqual(await enabled(),[true,true,true]);
  await last.getByRole("button",{name:"Remove item",exact:true}).press("Enter");
  assert.equal(await form("opConfirmed").isChecked(),false);
  assert.deepEqual(await enabled(),[false,false,false]);
  await form("opConfirmed").check();
  await form("opReference").fill("SYNTHQA-OTHER-ORDER");
  assert.equal(await form("opConfirmed").isChecked(),false);
  assert.deepEqual(await enabled(),[false,false,false]);
  assert.equal(await form("opRecord").textContent(),"No saved operation open");
  console.log("Standalone delivery note: changing quantities, shipment identity, or rows clears transient confirmation; no dispatch is recorded.");
 }
 for(const [path,rootId,addId,defaultDescription] of [
  ["/workspace/purchase-order/","opLines","opAdd",""],
  ["/workspace/delivery-note/","opLines","opAdd",""],
  ["/workspace/invoice/hvac/","indLines","indAdd","Diagnostic visit"]
 ]){
  await gotoReady(p,base+path);
  const rows=p.locator("#"+rootId),descriptions=rows.locator('[data-key="description"]');
  assert.equal(await descriptions.first().inputValue(),defaultDescription,path);
  await descriptions.first().fill("First QA item");
  for(const value of ["Middle QA item","Last QA item"]){
   await p.locator("#"+addId).press("Enter");
   await descriptions.last().fill(value);
  }
  for(const [index,value] of [[1,"Last QA item"],[1,"First QA item"],[0,defaultDescription]]){
   await rows.locator("button").nth(index).press("Enter");
   assert.deepEqual(await p.evaluate(()=>{
    const field=document.activeElement,area=field.getBoundingClientRect();
    return {key:field.dataset.key,value:field.value,visible:area.top>=0&&area.bottom<=innerHeight};
   }),{key:"description",value,visible:true},path+" keyboard line deletion focus");
  }
  await p.keyboard.insertText("Additional QA text");
  assert.equal((await descriptions.first().inputValue()).includes("Additional QA text"),true,path+" keyboard can continue typing");
 }
 // A derived painting quantity must never overwrite the user's manual amount.
 await p.setViewportSize({width:360,height:800});
 await gotoReady(p,base+"/workspace/estimate/painting/");
 {
  const rows=p.locator("#indLines .industry-line"),first=rows.first();
  const field=(row,key)=>row.locator('[data-key="'+key+'"]');
  const area=p.locator("#indFields [data-key=area]"),qty=field(first,"quantity"),source=field(first,"source");
  const total=p.locator("#indPaper .op-total");
  for(const [selector,value] of [["#indNumber","SYNTHQA-PAINT"],["#indBusiness","Synthetic Painter"],["#indCustomer","Synthetic Gallery"],["#indScope","Two coats and light prep"],["#indFields [data-key=coats]","2"]])await p.locator(selector).fill(value);
  await area.fill("480");
  await qty.fill("7");
  await field(first,"price").fill("2.10");
  await source.selectOption("profile");
  assert.equal(await qty.isEditable(),false);
  assert.equal(await source.locator("option:checked").innerText(),"Area: 480 sq ft");
  assert.equal(await field(first,"price").getAttribute("aria-describedby"),"indPaintingRateBasis");
  assert.equal(await total.innerText(),"Total: USD 1008.00");
  await area.fill("400");
  assert.equal(await total.innerText(),"Total: USD 840.00");
  await source.selectOption("manual");
  assert.equal(await qty.inputValue(),"7");
  assert.equal(await qty.isEditable(),true);
  assert.equal(await total.innerText(),"Total: USD 14.70");
  await area.fill("480");
  await source.selectOption("profile");
  await p.locator("#indAdd").click();
  const last=rows.last();
  for(const category of ["labor","materials"]){
   await field(last,"category").selectOption(category);
   assert.deepEqual(await field(last,"source").locator("option").evaluateAll(opts=>opts.map(o=>o.value)),["manual"]);
  }
  await field(last,"category").selectOption("prep");
  await field(last,"source").selectOption("profile");
  await field(last,"price").fill("0.40");
  assert.equal(await field(last,"price").getAttribute("aria-describedby"),null);
  assert.equal(await total.innerText(),"Total: USD 1200.00");
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 }
 // Keyboard users start the newly appended charge at Charge type, not past the row.
 await p.setViewportSize({width:320,height:800});
 await gotoReady(p,base+"/workspace/estimate/pressure-washing/");
 assert.equal(await p.locator("#indPath").inputValue(),"/estimate/pressure-washing/");
 {
  const add=p.locator("#indAdd"),rows=p.locator("#indLines .industry-line");
  const field=(row,key)=>row.locator('[data-key="'+key+'"]'),paper=p.locator("#indPaper .op-total");
  for(const [selector,value] of [["#indNumber","SYNTHQA-WASH-CHARGE"],["#indBusiness","Synthetic Wash Business"],["#indCustomer","Synthetic Customer"],["#indFields [data-key=area]","800"],["#indScope","Wash and agreed spot treatment"]])await p.locator(selector).fill(value);
  const first=rows.first();
  await field(first,"source").selectOption("profile");
  await field(first,"price").fill("0.35");
  assert.equal(await paper.innerText(),"Total: USD 280.00");
  for(const [activation,count] of [["Enter",2],["Space",3]]){
   await add.press(activation);
   assert.equal(await rows.count(),count);
   const row=rows.last(),category=field(row,"category");
   assert.equal(await category.evaluate(el=>{
    const rect=el.getBoundingClientRect();
    return el===document.activeElement&&el.matches(":focus-visible")&&rect.top>=0&&rect.bottom<=innerHeight;
   }),true,activation+" enters the new charge row");
   await p.keyboard.press("Tab");
   assert.equal(await field(row,"description").evaluate(el=>el===document.activeElement),true);
   if(count===2){
    await category.selectOption("extra");
    await field(row,"description").fill("Agreed spot treatment");
    await field(row,"price").fill("45");
   }else{
    await row.getByRole("button",{name:"Remove",exact:true}).press("Enter");
    assert.equal(await rows.count(),2);
   }
   assert.equal(await paper.innerText(),"Total: USD 325.00");
  }
  await add.click();
  assert.equal(await rows.count(),3);
  assert.equal(await field(rows.last(),"category").evaluate(el=>el===document.activeElement),false,"pointer focus unchanged");
  assert.equal(await field(first,"price").inputValue(),"0.35");
  assert.equal(await field(rows.nth(1),"description").inputValue(),"Agreed spot treatment");
  assert.equal(await p.locator("#indRecord").textContent(),"No saved industry document open");
  console.log("Industry charge keyboard: Enter/Space reach the new charge type, Tab reaches description; pressure washing remains USD 325.00.");
 }
 // Exercise an actual two-page industry invoice at the calculation-summary break.
 await p.setViewportSize({width:390,height:844});
 await gotoReady(p,base+"/workspace/invoice/tree-service/");
 {
  const paper=p.locator("#indPaper"),rows=p.locator("#indLines .industry-line");
  for(const [selector,value] of [["#indNumber","Tree Number"],["#indBusiness","Synthetic service"],["#indCustomer","Synthetic parcel owner"],["#indDate","2026-12-10"],["#indTarget","2026-12-31"],["#indScope","Synthetic print proof, no live data"],["#indFields [data-key=trees]","3"]])await p.locator(selector).fill(value);
  for(let index=1;index<=16;index++){
   if(index>1)await p.locator("#indAdd").click();
   const field=key=>rows.last().locator('[data-key="'+key+'"]');
   await field("description").fill("Tree Line "+String(index).padStart(2,"0"));
   await field("price").fill(index===1?"120":"15");
   if(index===1){await field("source").selectOption("profile");await field("taxRate").fill("0.0");}
  }
  assert.equal(await paper.locator("tbody tr").count(),16);
  assert.equal(await paper.locator(".op-total").innerText(),"Total: USD 585.00");
  assert.equal(await p.locator("#indRecord").textContent(),"No saved industry document open");
  assert.equal(await p.locator("#indPrint").isEnabled(),true);
  await p.emulateMedia({media:"print"});
  assert.equal(await p.locator("#indEditor").isVisible(),false);
  await p.waitForFunction(()=>matchMedia("print").matches);
  const keep=await paper.locator("table ~ p").evaluateAll(paragraphs=>paragraphs.slice(0,3).map(el=>getComputedStyle(el).breakAfter));
  assert.deepEqual(keep,["avoid-page","avoid-page","avoid-page"],"printed calculation summary must stay together");
  for(const format of ["Letter","A4"]){
   const filename="artifacts/browser/tree-service-itemized-"+format.toLowerCase()+".pdf";
   const bytes=await p.pdf({path:filename,format,preferCSSPageSize:false,printBackground:true,margin:{top:"15mm",right:"15mm",bottom:"15mm",left:"15mm"}});
   assert.equal(bytes.subarray(0,5).toString(),"%PDF-");
  }
  await p.emulateMedia({media:"screen"});
 }
 await p.setViewportSize({width:390,height:844});
 await gotoReady(p,base+"/invoice-templates/");
 const [publicFile]=await Promise.all([p.waitForEvent("download"),p.getByRole("link",{name:"Download Classic DOCX",exact:true}).click()]);
 assert.equal(publicFile.suggestedFilename(),"invoice-classic.docx");

 // Genuine filled exports: all registered invoice styles, not the static Word directory.
 const results={docx:new Set(),pdf:new Set()};
 // Separate context per four designs avoids Chromium’s ten-download anti-spam limit.
 for(let offset=0;offset<invoiceStyles.length;offset+=4){
 const styleContext=await browser.newContext({viewport:{width:390,height:844},acceptDownloads:true});
 const stylePage=await styleContext.newPage();
 try{
  await gotoReady(stylePage,base+"/workspace/invoice-templates/");
  await stylePage.locator('[data-template="letterhead"]').click();
  const startStyle=stylePage.getByRole("link",{name:"Create an invoice in this style"});
  assert.equal(await startStyle.getAttribute("href"),"/workspace/invoice-generator/?design=letterhead");
  await startStyle.click();
  await stylePage.locator("#main-content:not([inert])").waitFor();
  assert.equal(await stylePage.locator("#style").inputValue(),"letterhead");
  assert.equal(await stylePage.locator("#style option").count(),12);
  for(const [id,value] of [["business","Synthetic Release QA"],["customer","Renée García"],["number","SYNTHQA-STYLE"]])await stylePage.locator("#"+id).fill(value);
  await stylePage.locator('#items [data-key="description"]').first().fill("Actual invoice content");
  await stylePage.locator('#items [data-key="price"]').first().fill("93.50");
  for(const style of invoiceStyles.slice(offset,offset+4)){
   await stylePage.locator("#style").selectOption(style.id);
   assert.equal(await stylePage.locator("#paper").evaluate((node,id)=>node.classList.contains(id),style.id),true);
   assert.equal(await stylePage.locator("#totals dd").last().textContent(),"USD 93.50");
   for(const ext of ["docx","pdf"]){
    const [file]=await Promise.all([stylePage.waitForEvent("download",{timeout:12000}),stylePage.locator("#"+ext).click()]).catch(async error=>{throw Error(style.id+" "+ext+": "+await stylePage.locator("#status").textContent()+" / "+await stylePage.locator("#error").textContent(),{cause:error})});
    assert.equal(file.suggestedFilename(),"SYNTHQA-STYLE."+ext);
    const bytes=await readFile(await file.path());
    assert.equal(bytes.subarray(0,ext==="pdf"?5:2).toString(),ext==="pdf"?"%PDF-":"PK");
    assert.ok(bytes.includes("SYNTHQA-STYLE")&&bytes.includes("93.50"));
    results[ext].add(createHash("sha256").update(bytes).digest("hex"));
   }
  }
  if(offset+4>=invoiceStyles.length){
  await stylePage.locator("#documentPanel > summary").click();
  await stylePage.locator("#saveDocument").click();
  await stylePage.waitForFunction(()=>document.querySelector("#documentStatus").textContent==="Document saved on this device.");
  const stored=await stylePage.evaluate(()=>import("/workspace/document-store.mjs").then(x=>x.listDocuments()));
  assert.equal(stored.find(x=>x.document.number==="SYNTHQA-STYLE").document.style,"print-friendly");
  await gotoReady(stylePage,base+"/workspace/quote-generator/?design=letterhead");
  await stylePage.locator("#main-content:not([inert])").waitFor();
  assert.deepEqual(await stylePage.locator("#style option").evaluateAll(o=>o.map(e=>e.value)),["classic","modern","minimal"]);
  assert.equal(await stylePage.locator("#style").inputValue(),"classic");
  }
 }finally{await styleContext.close()}
 }
 assert.equal(results.docx.size,12);assert.equal(results.pdf.size,12);
 console.log("All twelve selected, previewed, and exported true filled DOCX/PDF; new style persisted and quote remains on the original three.");
 await gotoReady(p,base+"/invoice-generator/");
 await p.getByRole("link",{name:"Open in workspace",exact:true}).click();assert.equal(p.url(),base+"/workspace/invoice-generator/");
 await p.locator(".workspace-menu > summary").click();
 await p.getByRole("link",{name:"Back to this tool",exact:true}).click();assert.equal(p.url(),base+"/invoice-generator/");
 await p.getByRole("link",{name:"Open in workspace",exact:true}).click();p.on("dialog",d=>d.accept());
 await p.locator("#main-content:not([inert])").waitFor();
 assert.equal(await p.locator("#kind").inputValue(),"invoice");
 for(const [id,v] of [["business","Synthetic QA"],["customer","Synthetic Contact"],["number","SYNTHQA-1"]])await p.locator("#"+id).fill(v);
 await p.locator(".document-details > summary").click();
 const optionalDetails=[["businessAddress","1 Fictional Street"],["businessContact","qa@example.invalid"],["customerAddress","2 Fictional Avenue"],["customerContact","+1 555 0100"],["purchaseOrderNumber","00042"]];
 for(const [id,v] of optionalDetails)await p.locator("#"+id).fill(v);
 assert.match(await p.locator("#pvBusinessDetails").textContent(),/1 Fictional Street/);
 assert.match(await p.locator("#pvPurchaseOrder").textContent(),/00042/);
 await p.locator(".document-details > summary").click();
 await p.locator('[data-key="description"]').fill("Local test line");await p.locator('[data-key="price"]').fill("93.50");
 const quantity=p.locator('[data-key="quantity"]');
 await quantity.fill("-1");
 assert.match(await p.locator("#error").textContent(),/Line 1: quantity.*non-negative/);
 assert.equal(await p.locator("#pdf").isEnabled(),false);
 await quantity.fill("1");
 assert.equal(await p.locator("#error").textContent(),"");
 assert.equal(await p.locator("#totals dd").last().textContent(),"USD 93.50");
 for(const w of [320,390]){
  await p.setViewportSize({width:w,height:740});
  const kind=p.locator("#kind");await kind.focus();
  const href=p.url(),historyLength=await p.evaluate(()=>history.length);
  for(const [key,expected,heading,hint,due] of [
   ["End","quote","Create a quote","QUO-001","Valid until"],
   ["ArrowUp","estimate","Create an estimate","EST-001","Valid until"],
   ["Home","invoice","Create an invoice","INV-001","Due date"],
  ]){
   await kind.press(key);
   assert.equal(await kind.inputValue(),expected);
   assert.equal(await p.locator("#desk-kind-title").textContent(),heading);
   assert.equal(await p.locator("#desk-kind-crumb").textContent(),"WORKSPACE / "+expected.toUpperCase());
   assert.equal(await p.locator("#pvKind").textContent(),expected.toUpperCase());
   assert.equal(await p.locator("#dueLabel").textContent(),due);
   assert.deepEqual(await p.locator("[data-desk-kind][aria-current]").evaluateAll(links=>links.map(a=>[a.dataset.deskKind,a.getAttribute("aria-current")])),[[expected,expected==="invoice"?"page":"true"]]);
   assert.equal(await p.locator("#desk-return-tool").getAttribute("href"),"/"+expected+"-generator/");
   assert.equal(await p.locator("#number").getAttribute("placeholder"),hint);
   assert.equal(await p.locator("#number").inputValue(),"SYNTHQA-1");
   assert.equal(await p.locator("#totals dd").last().textContent(),"USD 93.50");
   assert.equal(p.url(),href);assert.equal(await p.evaluate(()=>history.length),historyLength);
   assert.equal(await p.evaluate(()=>document.activeElement.id),"kind");
  }
 }

 await p.setViewportSize({width:320,height:540});
 const lineDescriptions=p.locator('#items [data-key="description"]');
 for(const value of ["Temporary QA line","Next QA line"]){await p.locator("#add").press("Enter");await lineDescriptions.last().fill(value)}
 for(const [index,value] of [[1,"Next QA line"],[1,"Local test line"],[0,""]]){
  await p.locator('#items button[aria-label="Remove line item"]').nth(index).press("Enter");
  assert.deepEqual(await p.evaluate(()=>{
   const field=document.activeElement,area=field.getBoundingClientRect();
   return {key:field.dataset.key,value:field.value,visible:area.top>=0&&area.bottom<=innerHeight};
  }),{key:"description",value,visible:true},"keyboard line deletion focus");
 }
 await p.keyboard.insertText("Local test line");assert.equal(await lineDescriptions.first().inputValue(),"Local test line");
 await p.locator('[data-key="price"]').fill("93.50");
 await p.setViewportSize({width:390,height:844});
 assert.equal(await p.locator("#number").inputValue(),"SYNTHQA-1");
 assert.equal(await p.locator("#totals > div:last-child dd").textContent(),"USD 93.50");
 await p.locator("#save").click();await p.waitForFunction(()=>document.querySelector("#status").textContent.includes("Draft saved"));
 await p.reload();await p.locator("#main-content:not([inert])").waitFor();await p.locator("#restore").click();await p.waitForFunction(()=>document.querySelector("#status").textContent.includes("Draft restored"));
 assert.equal(await p.locator("#number").inputValue(),"SYNTHQA-1");
 assert.equal(await p.locator("#totals > div:last-child dd").textContent(),"USD 93.50");
 for(const [id,v] of optionalDetails)assert.equal(await p.locator("#"+id).inputValue(),v);
 await ctx.setOffline(true);
 for(const [id,ext] of [["docx","docx"],["xlsx","xlsx"],["xlsxFormula","xlsx"],["pdf","pdf"]]){
  const [d]=await Promise.all([p.waitForEvent("download"),p.locator("#"+id).click()]);
  assert.equal(d.suggestedFilename(),"SYNTHQA-1."+ext);
  const b=await readFile(await d.path());assert.equal(b.subarray(0,ext==="pdf"?5:2).toString(),ext==="pdf"?"%PDF-":"PK");
  assert.ok(b.includes(Buffer.from("1 Fictional Street")),"address missing from "+id);assert.ok(b.includes(Buffer.from("00042")),"PO number missing from "+id);
 }
 const [zipDownload]=await Promise.all([p.waitForEvent("download"),p.locator("#documentZip").click()]);
 assert.equal(zipDownload.suggestedFilename(),"SYNTHQA-1.zip");
 const zipBytes=await readFile(await zipDownload.path());
 assert.equal(zipBytes.subarray(0,2).toString(),"PK");
 for(const entry of ["document.docx","document.xlsx","document.pdf"])assert.ok(zipBytes.includes(Buffer.from(entry)),"ZIP missing "+entry);
 // Each export is the first export in a fresh context; an online PDF must not warm ZIP.
 for(const [format,control,magic] of [["pdf","#pdf","%PDF-"],["zip","#documentZip","PK"]]){
  const context=await browser.newContext({viewport:{width:390,height:844},acceptDownloads:true});
  try{
   const page=await context.newPage(),requests=[];
   page.on("request",request=>{if(/^https?:/.test(request.url()))requests.push(request.url())});
   await gotoReady(page,base+"/workspace/invoice-generator/");
   await page.locator("#main-content:not([inert])").waitFor();
   for(const [id,value] of [["business","Müller & Noël"],["customer","François – José"],["number","FIRST-OFFLINE"]])
    await page.locator("#"+id).fill(value);
   await page.locator('#items [data-key="description"]').first().fill("Fictional service €");
   await page.locator('#items [data-key="price"]').first().fill("93.50");
   const before=requests.length;
   await context.setOffline(true);
   const [download]=await Promise.all([page.waitForEvent("download"),page.locator(control).click()]);
   assert.equal(download.suggestedFilename(),"FIRST-OFFLINE."+format);
   const bytes=await readFile(await download.path());
   assert.equal(bytes.subarray(0,magic.length).toString(),magic);
   if(format==="zip")for(const name of ["document.docx","document.xlsx","document.pdf"])
    assert.ok(bytes.includes(Buffer.from(name)),"Offline ZIP missing "+name);
   assert.equal(requests.length,before,"First offline "+format+" attempted a request");
  }finally{await context.close()}
 }
 const draftContext=await browser.newContext({viewport:{width:390,height:844}});
 try{
  const [current,stale]=await Promise.all([draftContext.newPage(),draftContext.newPage()]);
  const draftPage="/workspace/invoice-generator/";
  for(const tab of [current,stale]){
   await gotoReady(tab,base+draftPage);
   await tab.locator("#main-content:not([inert])").waitFor();
   await tab.locator("#restore").click();
   await tab.waitForFunction(()=>document.querySelector("#status").textContent==="No saved draft.");
  }
  const setDraft=async(tab,number,price)=>{
   for(const [id,value] of [["business","Synthetic QA"],["customer","Synthetic customer"],["number",number]])await tab.locator("#"+id).fill(value);
   await tab.locator('#items [data-key="description"]').first().fill("Synthetic line");
   await tab.locator('#items [data-key="price"]').first().fill(price);
  };
  const draftValue=tab=>tab.evaluate(async()=>{
   const {tx}=await import("/workspace/document-store.mjs");
   return tx(["workspace"],"readonly",(t,req,done)=>req(t.objectStore("workspace").get("current"),done));
  });
  await setDraft(current,"SYNTHQA-NEWER","72.50");
  await current.locator("#save").click();
  await current.waitForFunction(()=>document.querySelector("#status").textContent==="Draft saved on this device.");
  const newest=await draftValue(current);
  assert.equal(newest.number,"SYNTHQA-NEWER");assert.equal(newest.lines[0].price,"72.50");
  await setDraft(stale,"SYNTHQA-OLDER-FORM","25.75");
  await stale.locator("#save").click();
  await stale.waitForFunction(()=>document.querySelector("#status").textContent.startsWith("Save failed: The saved quick draft changed"));
  assert.deepEqual(await draftValue(current),newest,"stale Save must not write");
  await stale.locator("#clear").click();
  await stale.waitForFunction(()=>document.querySelector("#status").textContent.startsWith("Delete failed: The saved quick draft changed"));
  assert.deepEqual(await draftValue(current),newest,"stale Delete must not write");
  assert.equal(await stale.locator("#number").inputValue(),"SYNTHQA-OLDER-FORM");
  assert.equal(await stale.locator("#totals dd").last().textContent(),"USD 25.75");
  stale.once("dialog",d=>d.accept());await stale.locator("#restore").click();
  await stale.waitForFunction(()=>document.querySelector("#status").textContent==="Draft restored.");
  assert.equal(await stale.locator("#number").inputValue(),"SYNTHQA-NEWER");
  stale.once("dialog",d=>d.accept());await stale.locator("#clear").click();
  await stale.waitForFunction(()=>document.querySelector("#status").textContent==="Saved draft deleted.");
  assert.equal(await draftValue(current),undefined,"explicit observed Delete still works");
 }finally{await draftContext.close()}

 await checkDocumentLibrary(browser,base);
 await checkHistoryRestoreFocus(browser,base);
 console.log("Invoice and HVAC history restore keep keyboard focus on cancel or accept at 320/390px; original revisions and ledger preserved.");
 await checkIndustryProgressConflict(browser,base);
 console.log("Stale progress billing confirmation directs the user to reopen the newer draft and leaves the workspace backup unchanged.");
 await checkProposedNoteNavigation(browser,base);
 console.log("Unsaved review note survives a canceled reload; reverting restores normal navigation and the issued invoice/ledger stay unchanged.");

 // A write error disables auto-save but must not let a refresh discard the draft silently.
 const interrupted=await browser.newContext({viewport:{width:390,height:740}});
 try{
  const tab=await interrupted.newPage();
  await gotoReady(tab,base+"/workspace/invoice-generator/");
  await tab.locator("#main-content:not([inert])").waitFor();
  await tab.locator("#documentPanel > summary").click();
  const saved="Saved before the simulated storage interruption",pending="Editor text not yet saved";
  const notes=tab.locator("#notes"),auto=tab.locator("#autoSave"),libraryStatus=tab.locator("#documentStatus");
  for(const [id,value] of [["business","Synthetic QA"],["customer","Synthetic contact"],["number","SYNTHQA-AUTO-FAIL"],["notes",saved]])await tab.locator("#"+id).fill(value);
  await tab.locator('#items [data-key="description"]').first().fill("Synthetic line");
  await tab.locator('#items [data-key="price"]').first().fill("87.25");
  await tab.locator("#saveDocument").click();
  await libraryStatus.getByText("Document saved on this device.",{exact:true}).waitFor();
  const id=await tab.locator("#savedDocument").inputValue();
  const read=()=>tab.evaluate(async id=>(await (await import("/workspace/document-store.mjs")).listDocuments()).find(r=>r.id===id),id);
  const before=await read();assert.equal(before.document.notes,saved);
  await auto.check();
  // Use one document-only, one-shot failure. No browser storage is actually filled.
  await tab.evaluate(id=>{
   const runtime=IDBObjectStore.prototype,put=runtime.put;
   runtime.put=function(value){
    if(this.name==="documents"&&value.id===id){runtime.put=put;throw new DOMException("Synthetic storage interruption","QuotaExceededError")}
    return put.apply(this,arguments);
   };
  },id);
  await notes.fill(pending);
  await tab.locator("#autoSaveStatus").getByText(/Automatic save stopped.*Synthetic storage interruption/).waitFor();
  assert.equal(await auto.isChecked(),false);
  assert.equal(await notes.inputValue(),pending);
  assert.deepEqual(await read(),before,"a failed automatic save leaves the previous version intact");
  const dialogs=[],onDialog=async d=>{dialogs.push(d.type());await d.dismiss()};
  tab.on("dialog",onDialog);
  try{await tab.reload({waitUntil:"domcontentloaded",timeout:5500})}
  catch(e){if(!dialogs.includes("beforeunload")||!/ERR_ABORTED|Timeout/.test(e.message))throw e}
  finally{tab.off("dialog",onDialog)}
  assert.deepEqual(dialogs,["beforeunload"],"refresh must warn after an automatic save fails");
  assert.equal(await notes.inputValue(),pending,"Canceling refresh keeps the unsaved editor text");
  await tab.locator("#saveDocument").click();
  await libraryStatus.getByText("Document saved on this device.",{exact:true}).waitFor();
  const after=await read();assert.equal(after.revision,before.revision+1);assert.equal(after.document.notes,pending);
  const blocked=await tab.evaluate(()=>{const event=new Event("beforeunload",{cancelable:true});window.dispatchEvent(event);return event.defaultPrevented});
  assert.equal(blocked,false,"successful manual save clears the refresh warning");
  assert.deepEqual(await tab.evaluate(()=>import("/workspace/tracker-store.mjs").then(m=>m.allInvoices())),[]);
  console.log("Failed auto-save refresh warning preserves unsaved edits; manual retry clears it.");
 }finally{await interrupted.close()}

 // Industry tools have their own drafts and auto-save implementation.
 const interruptedIndustry=await browser.newContext({viewport:{width:390,height:740}});
 try{
  const draft=await interruptedIndustry.newPage();
  const industryRoute=base+"/workspace/invoice/hvac/", serial=draft.locator('#indFields [data-key="serial"]'),notes=draft.locator("#indNotes");
  const notice=draft.locator("#indLibraryStatus"),auto=draft.locator("#indAutoSave");
  await draft.goto(industryRoute);await draft.locator("#indLibrary > summary").click();
  for(const [id,text] of [["indBusiness","Synthetic HVAC contractor"],["indCustomer","Synthetic customer"],["indNumber","SYNTHQA-HVAC-STORAGE"],["indNotes","Saved HVAC notes"]])await draft.locator("#"+id).fill(text);
  await serial.fill("SYNTHQA-SERIAL-BEFORE");
  await draft.locator('#indLines [data-key="price"]').first().fill("87.25");
  const save=async()=>{await draft.locator("#indSave").click();await notice.getByText("Industry document saved.",{exact:true}).waitFor()};
  await save();const id=await draft.locator("#indSaved").inputValue();assert.ok(id);
  const read=()=>draft.evaluate(async id=>(await (await import("/workspace/document-store.mjs")).listDocuments()).find(r=>r.id===id),id);
  const before=await read();assert.equal(before.industryInput.fields.serial,"SYNTHQA-SERIAL-BEFORE");
  await auto.check();
  // One native IndexedDB operation fails in this empty test profile; don't fill storage.
  await draft.evaluate(id=>{
   const store=IDBObjectStore.prototype,put=store.put;
   store.put=function(value){
    if(this.name==="documents"&&value.id===id){store.put=put;throw new DOMException("Synthetic HVAC write interruption","QuotaExceededError")}
    return put.apply(this,arguments);
   };
  },id);
  await serial.fill("SYNTHQA-SERIAL-AFTER");await notes.fill("Unsaved HVAC notes");
  await draft.locator("#indAutoStatus").getByText(/Automatic save stopped.*Synthetic HVAC write interruption/).waitFor();
  assert.equal(await auto.isChecked(),false);assert.deepEqual(await read(),before);
  const rejectedReload=[],onDialog=async d=>{rejectedReload.push(d.type());await d.dismiss()};
  draft.on("dialog",onDialog);
  try{await draft.reload({waitUntil:"domcontentloaded",timeout:5500})}
  catch(e){if(!rejectedReload.includes("beforeunload")||!/ERR_ABORTED|Timeout/.test(e.message))throw e}
  finally{draft.off("dialog",onDialog)}
  assert.deepEqual(rejectedReload,["beforeunload"],"industry refresh must warn after a failed automatic save");
  assert.equal(await serial.inputValue(),"SYNTHQA-SERIAL-AFTER");assert.equal(await notes.inputValue(),"Unsaved HVAC notes");
  await save();const after=await read();assert.equal(after.revision,before.revision+1);
  const permittedReload=[],catchWarning=async d=>{permittedReload.push(d.type());await d.accept()};
  draft.on("dialog",catchWarning);
  try{await draft.reload({waitUntil:"domcontentloaded"})}finally{draft.off("dialog",catchWarning)}
  assert.deepEqual(permittedReload,[],"successful retry clears the warning");
  await draft.locator("#indLibrary > summary").click();await draft.locator("#indSaved").selectOption(id);
  draft.once("dialog",d=>d.accept());await draft.locator("#indOpen").click();
  await notice.getByText("Industry document opened.",{exact:true}).waitFor();
  assert.equal(await serial.inputValue(),"SYNTHQA-SERIAL-AFTER");assert.equal(await notes.inputValue(),"Unsaved HVAC notes");
  assert.deepEqual(await read(),after);
  assert.deepEqual(await draft.evaluate(()=>import("/workspace/tracker-store.mjs").then(m=>m.allInvoices())),[]);
  console.log("HVAC draft retry survives refresh after automatic save interruption.");
 }finally{await interruptedIndustry.close()}

 // Canceling replacement or refreshing the library must not consume a queued save.
 const libraryDrafts=await browser.newContext({viewport:{width:390,height:740}});
 try{
  const tab=await libraryDrafts.newPage(),el=id=>tab.locator("#ind"+id),notes=el("Notes"),list=el("Saved"),notice=el("LibraryStatus"),auto=el("AutoSave"),autoNotice=el("AutoStatus");
  tab.on("pageerror",e=>errors.push(e.message));
  tab.on("request",r=>{
   const u=r.url();if(!u.startsWith(base+"/")&&!u.startsWith("blob:"))external.push(u);
   if(r.method()!=="GET"||r.postData())post.push(u);
   if(/SYNTHQA|Synthetic/i.test(u))leaked.push(u);
  });
  const disclosure=tab.locator("#indLibrary > summary"),ready=()=>tab.waitForFunction(()=>!document.querySelector("#indSave").disabled);
  const message=t=>notice.getByText(t,{exact:true}).waitFor();
  const documents=()=>tab.evaluate(()=>import("/workspace/document-store.mjs").then(m=>m.listDocuments()));
  const find=(rows,id)=>rows.find(r=>r.id===id);
  const choose=async(id,accept)=>{
   await list.selectOption(id);tab.once("dialog",d=>accept?d.accept():d.dismiss());await el("Open").click();await ready();
   if(accept)await message("Industry document opened.");
  };
  const save=async suffix=>{
   for(const [id,value] of [["Number","SYNTHQA-LIBRARY-"+suffix],["Business","Synthetic HVAC contractor"],["Customer","Synthetic customer"],["Notes","Saved "+suffix]])await el(id).fill(value);
   await tab.locator('#indLines [data-key="price"]').first().fill("71.25");
   await el("Save").click();await message("Industry document saved.");return list.inputValue();
  };
  const pending=()=>autoNotice.getByText(/automatic save pending/).waitFor({state:"attached"});
  const savedRevision=()=>autoNotice.getByText(/Automatically saved revision/).waitFor({timeout:7000});
  await gotoReady(tab,base+"/workspace/invoice/hvac/");await disclosure.click();await ready();
  const first=await save("A");tab.once("dialog",d=>d.accept());await el("New").click();const second=await save("B");
  assert.ok(first&&second&&first!==second);
  await choose(first,true);await auto.check();
  await notes.fill("Kept after canceling replacement");await pending();await choose(second,false);await savedRevision();
  assert.equal(find(await documents(),first).document.notes,"Kept after canceling replacement");
  await disclosure.click();
  await notes.fill("Kept after opening the document library");await pending();await disclosure.click();await savedRevision();
  const preserved=await documents();assert.equal(find(preserved,first).document.notes,"Kept after opening the document library");
  assert.equal(find(preserved,second).document.notes,"Saved B");
  await notes.fill("Discarded only after confirmed draft switch");await pending();await choose(second,true);
  assert.equal(await auto.isChecked(),false);assert.equal(await notes.inputValue(),"Saved B");
  await tab.reload({waitUntil:"domcontentloaded"});await disclosure.click();await ready();await choose(first,true);
  assert.equal(await notes.inputValue(),"Kept after opening the document library");
  for(const [button,ext] of [["Word","docx"],["Excel","xlsx"]]){
   const [file]=await Promise.all([tab.waitForEvent("download"),el(button).click()]);
   assert.equal(file.suggestedFilename(),"SYNTHQA-LIBRARY-A."+ext);
   const bytes=await readFile(await file.path());assert.equal(bytes.readUInt32LE(0),0x04034b50);
   assert.ok(bytes.includes("Kept after opening the document library")&&bytes.includes("71.25"));
   assert.equal(bytes.includes("Discarded only after confirmed draft switch"),false);
  }
  assert.deepEqual(await documents(),preserved);
  assert.deepEqual(await tab.evaluate(()=>import("/workspace/tracker-store.mjs").then(m=>m.allInvoices())),[]);
  console.log("Canceled switch and library refresh preserve pending writes; reload and DOCX/XLSX keep the correct HVAC draft and leave the ledger untouched.");
 }finally{await libraryDrafts.close()}
 await (await import("./check-shelf.mjs")).checkShelf(browser,base);
 await checkWorkspaceBackupSafety(browser,base);
 await checkFreightFullRestore(browser,base);
  await checkQuickReplacement(browser,base);
 await checkManualSaveProtection(browser,base);
 await checkIndustryManualSaveProtection(browser,base);
 assert.deepEqual({bad,errors,external,post,leaked},{bad:[],errors:[],external:[],post:[],leaked:[]});
 console.log("86 public + 86 workspace HTTP 200/noindex; public DOCX; synthetic USD 93.50 saved/reloaded, then offline DOCX/XLSX/PDF; no external requests.");
}finally{await browser?.close();server.close()}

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
 }catch{res.writeHead(404);res.end()}});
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
 await page.goto("http://localhost:4173/");assert.equal(await page.locator(".tool").count(),70);await page.screenshot({path:"artifacts/browser/public-home-mobile.png",fullPage:true});
 for(const r of routes){
  await page.goto("http://localhost:4173"+r.path);assert.equal(await page.locator("h1").count(),1);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,"public overflow "+r.path);
  if(priorityContent[r.path]){
   assert.equal(await page.locator(".questions details").count(),priorityContent[r.path].faq.length);
   const [download]=await Promise.all([page.waitForEvent("download"),page.getByRole("link",{name:"Download blank Word",exact:true}).click()]);
   assert.equal((await readFile(await download.path())).readUInt32LE(0),0x04034b50);
   assert.match(await page.locator(".priority").textContent(),/FICTIONAL EXAMPLE/);
  }
  if(taskContent[r.path]){
   assert.equal(await page.locator(".questions details").count(),taskContent[r.path].faq.length);
   assert.match(await page.locator(".priority").textContent(),/ILLUSTRATIVE EXAMPLE/);
   if(r.path==="/invoice-templates/word/"){for(const t of templates){const [dl]=await Promise.all([page.waitForEvent("download"),page.locator('a[download][href="'+r.path+"invoice-"+t.id+'.docx"]').click()]);assert.equal(dl.suggestedFilename(),"invoice-"+t.id+".docx");assert.equal((await readFile(await dl.path())).readUInt32LE(0),0x04034b50)}}
   if(["/invoice-templates/excel/","/invoice-templates/google-sheets/"].includes(r.path)){const [dl]=await Promise.all([page.waitForEvent("download"),page.getByRole("link",{name:"Download blank XLSX",exact:true}).click()]);assert.equal(dl.suggestedFilename(),"invoice-template.xlsx");const b=await readFile(await dl.path());assert.equal(b.readUInt32LE(0),0x04034b50);assert.ok(b.includes(Buffer.from("<f>")))}
  }
  if(pdfPaths.includes(r.path))for(const paper of ["letter","a4"]){
   const file="blank-"+paper+".pdf",link=page.locator('a[download][href="'+r.path+file+'"]');assert.equal(await link.count(),1);
   const [dl]=await Promise.all([page.waitForEvent("download"),link.click()]);assert.equal(dl.suggestedFilename(),file);assert.equal((await readFile(await dl.path())).subarray(0,8).toString(),"%PDF-1.4");await dl.saveAs("artifacts/browser/structured-"+r.path.split("/").filter(Boolean).join("-")+"-"+paper+".pdf");
  }
  if(xlsxPaths.includes(r.path)){
   const [dl]=await Promise.all([page.waitForEvent("download"),page.locator('a[download][href="'+r.path+'blank-template.xlsx"]').click()]);assert.equal((await readFile(await dl.path())).readUInt32LE(0),0x04034b50);
  }
  if(r.path==="/invoice-templates/pdf/"){
   for(const paper of ["letter","a4"])for(const kind of ["fillable","printable"]){
    const name="Download "+kind+" "+(paper==="letter"?"US Letter":"A4")+" PDF";
    const [dl]=await Promise.all([page.waitForEvent("download"),page.getByRole("link",{name,exact:false}).click()]);
    const bytes=await readFile(await dl.path());assert.equal(bytes.subarray(0,8).toString(),"%PDF-1.4");
    assert.equal(bytes.includes(Buffer.from("/AcroForm")),kind==="fillable");
    await dl.saveAs("artifacts/browser/public-"+kind+"-"+paper+".pdf");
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
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,"private overflow "+r.path);
  console.log("Entry route passed: "+r.path);
 }
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);assert.deepEqual(bad,[]);
 await page.setViewportSize({width:1440,height:1000});await page.goto("http://localhost:4173/");await page.screenshot({path:"artifacts/browser/public-home-desktop.png",fullPage:true});
 await page.goto("http://localhost:4173/invoice/auto-repair/");await page.screenshot({path:"artifacts/browser/public-auto-repair.png",fullPage:true});
 await context.close();console.log("All 70 public/private route pairs passed browser entry checks.");
}finally{if(browser)await browser.close();for(const s of servers)await new Promise(r=>s.close(r))}

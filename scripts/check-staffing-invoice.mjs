import assert from "node:assert/strict";
import {createServer} from "node:http";
import {execFileSync} from "node:child_process";
import {extname,join,resolve} from "node:path";
import {mkdir,readFile,stat} from "node:fs/promises";
const {chromium}=await import(process.env.BDS_PLAYWRIGHT_PATH||"playwright");
const root=resolve("dist/site"),route="/invoice/staffing-agency/",out=resolve(process.env.BDS_STAFFING_ARTIFACTS||"artifacts/browser/staffing");
const mime={".html":"text/html; charset=utf-8",".css":"text/css",".mjs":"text/javascript",".pdf":"application/pdf",".docx":"application/vnd.openxmlformats-officedocument.wordprocessingml.document",".xlsx":"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",".webp":"image/webp"};
const config=await readFile(join(root,"_headers"),"utf8");
const publishedHeaders=Object.fromEntries(config.split("\n").filter(x=>x.startsWith("  ")&&x.includes(":")).map(line=>{const i=line.indexOf(":");return [line.slice(0,i).trim(),line.slice(i+1).trim()]}));
assert.equal(publishedHeaders["X-Robots-Tag"],"noindex, nofollow");
assert.match(publishedHeaders["Content-Security-Policy"],/connect-src 'none'/);
await mkdir(out,{recursive:true});
const s=createServer(async(req,res)=>{try{
 const p=new URL(req.url,"http://localhost").pathname,f=resolve(root,"."+p+(p.endsWith("/")?"index.html":""));
 assert.ok(f.startsWith(root+"/"));const data=await readFile(f);res.writeHead(200,{"Content-Type":mime[extname(f)]||"application/octet-stream",...publishedHeaders});res.end(data);
}catch{res.writeHead(404);res.end()}});
await new Promise((r,j)=>s.once("error",j).listen(0,"127.0.0.1",r));
const origin="http://127.0.0.1:"+s.address().port;
const opts=process.env.BDS_CHROMIUM_PATH?{executablePath:process.env.BDS_CHROMIUM_PATH}:{};
let browser;
try{
 browser=await chromium.launch({headless:true,...opts});
 const context=await browser.newContext({acceptDownloads:true,viewport:{width:390,height:844}});
 await context.addInitScript(()=>{window.__staffingPrintInvocations=0;window.print=()=>{window.__staffingPrintInvocations++}});
 const page=await context.newPage(),outside=[],pageErrors=[],network=[];
 page.on("request",req=>{const u=req.url();if(u.startsWith("http")&&!u.startsWith(origin+"/"))outside.push(u);if(u.startsWith("http"))network.push(u)});
 page.on("pageerror",e=>pageErrors.push(e.message));
 const response=await page.goto(origin+route);
 assert.equal(response.status(),200);assert.equal(response.headers()["x-robots-tag"],"noindex, nofollow");
 assert.equal((await page.locator("h1").innerText()).trim(),"Staffing Agency Invoice Generator");
 for(const width of [320,390,1440]){
  await page.setViewportSize({width,height:844});
  const size=await page.evaluate(()=>[document.documentElement.scrollWidth,window.innerWidth]);assert.ok(size[0]<=size[1]+1,"public overflow at "+width+" "+size);
 }
 assert.match(await page.locator("#staffing-example").locator("..").innerText(),/USD 500\.00/);
 for(const [file,scheme] of [["blank-template.docx","word/document.xml"],["blank-template.xlsx","xl/worksheets/sheet1.xml"],["blank-letter.pdf","pdf"],["blank-a4.pdf","pdf"]]){
  const target=resolve(out,file);const a=page.locator('a[download][href="'+route+file+'"]');
  const [d]=await Promise.all([page.waitForEvent("download"),a.click()]);await d.saveAs(target);assert.ok((await stat(target)).size>1000);
  const text=scheme==="pdf"?execFileSync("pdftotext",[target,"-"],{encoding:"utf8"}):execFileSync("unzip",["-p",target,scheme],{encoding:"utf8"});
  assert.match(text,/Billing period start/);assert.match(text,/purchase order/i);assert.match(text,/Worker code/i);assert.doesNotMatch(text,/DEMO-STA|EX-PO-402|W-01/);
 }
 await page.getByRole("link",{name:"Open in workspace"}).click();
 await page.waitForURL(origin+"/workspace"+route);
 assert.equal((await page.locator("h1").innerText()).trim(),"Staffing agency invoice");
 assert.equal(await page.locator("#indPath").inputValue(),route);
 await page.locator('[data-key="assignment"]').fill("QA-A1");
 await page.locator('[data-key="start"]').fill("2026-06-01");
 await page.locator('[data-key="end"]').fill("2026-06-07");
 await page.locator('[data-key="purchaseOrder"]').fill("QA-PO405");
 await page.locator('[data-key="approval"]').fill("QA-TS91");
 for(const [id,value] of Object.entries({indNumber:"QA-STA-001",indBusiness:"Example Agency",indCustomer:"Example Client",indDate:"2026-06-08",indTarget:"2026-07-08"}))await page.locator("#"+id).fill(value);
 const setLine=async(index,category,description,qty,price,workerCode)=>{
  const row=page.locator(".industry-line").nth(index);
  await row.locator('[data-key="category"]').selectOption(category);
  for(const [key,v] of Object.entries({description,price}))await row.locator('[data-key="'+key+'"]').fill(v);
  if(workerCode){
   await row.locator('[data-key="quantity"]').fill(qty);
   await row.locator('[data-key="workerCode"]').fill(workerCode);
  }else{
   assert.equal(await row.locator('[data-key="quantity"]').inputValue(),"1");
   assert.equal(await row.locator('[data-key="quantity"]').getAttribute("readonly"),"");
   assert.equal(await row.locator('[data-key="workerCode"]').isVisible(),false);
  }
 };
 await setLine(0,"approved-hours","Warehouse coverage","8","25.00","W-01");
 await page.locator("#indAdd").click();
 await setLine(1,"approved-hours","Warehouse coverage","8","25.00","W-02");
 await page.locator("#indAdd").click();
 await setLine(2,"agency-service-fee","Agreed agency service fee","1","100.00");
 assert.equal((await page.locator("#indPaper .op-total").innerText()).trim(),"Total: USD 500.00");
 const itemRows=await page.locator("#indPaper tbody tr").all();
 assert.equal(itemRows.length,3);
 assert.deepEqual(await itemRows[0].locator("td").allInnerTexts(),["Warehouse coverage","W-01","8","hour","25.00","0","200.00"]);
 assert.deepEqual(await itemRows[1].locator("td").allInnerTexts(),["Warehouse coverage","W-02","8","hour","25.00","0","200.00"]);
 assert.deepEqual(await itemRows[2].locator("td").allInnerTexts(),["Agreed agency service fee","","1","fee","100.00","0","100.00"]);
 for(const width of [320,390,1440]){
  await page.setViewportSize({width,height:844});
  const size=await page.evaluate(()=>[document.documentElement.scrollWidth,window.innerWidth]);assert.ok(size[0]<=size[1]+1,"workspace overflow at "+width+" "+size);
 }
 await page.locator('[data-key="end"]').fill("2026-05-31");
 assert.match(await page.locator("#indError").innerText(),/End date cannot precede/);
 assert.equal(await page.locator("#indWord").isDisabled(),true);
 await page.locator('[data-key="end"]').fill("2026-06-07");
 network.length=0;
 await context.setOffline(true);
 for(const [id,ext,content] of [["indWord","docx","word/document.xml"],["indExcel","xlsx","xl/worksheets/sheet1.xml"]]){
  const [d]=await Promise.all([page.waitForEvent("download"),page.locator("#"+id).click()]);
  assert.equal(d.suggestedFilename(),"QA-STA-001."+ext);
  const file=join(out,d.suggestedFilename());await d.saveAs(file);
  const xml=execFileSync("unzip",["-p",file,content],{encoding:"utf8"});
  for(const token of ["QA-STA-001","QA-A1","QA-PO405","QA-TS91","2026-06-01","2026-06-07","Worker code","W-01","W-02","Agreed agency service fee","200.00","100.00","500.00"])assert.ok(xml.includes(token),ext+" missing "+token);
 }
 await page.locator("#indPrint").click();
 assert.equal(await page.evaluate(()=>window.__staffingPrintInvocations),1);
 const pdf=join(out,"QA-STA-001.pdf");await page.pdf({path:pdf,format:"A4",printBackground:true});
 const extracted=execFileSync("pdftotext",["-layout",pdf,"-"],{encoding:"utf8"});
 for(const token of ["QA-STA-001","QA-PO405","QA-TS91","Agreed agency","service fee","500.00"])assert.ok(extracted.includes(token),"PDF missing "+token);
 for(const worker of ["W-01","W-02"])assert.match(extracted,new RegExp(worker+"\\s+8\\s+hour\\s+25\\.00\\s+0\\s+200\\.00"));
 assert.match(extracted,/1\s+fee\s+100\.00\s+0\s+100\.00/);
 assert.match(execFileSync("pdfinfo",[pdf],{encoding:"utf8"}),/Pages:\s+1\b/);
 assert.deepEqual(outside,[]);assert.deepEqual(network,[]);assert.deepEqual(pageErrors,[]);
 console.log(JSON.stringify({public:200,workspace:200,widths:[320,390,1440],blankDownloads:4,offlineNetworkRequests:0,localDocx:true,localXlsx:true,chromiumPrintPdf:"one A4 page",fixture:"R71",calculatedTotal:"USD 500.00",crossBrowser:false,officeApp:false,production:false}));
 await context.close();
}finally{if(browser)await browser.close();s.close();}

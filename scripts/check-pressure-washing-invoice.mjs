import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {join} from "node:path";

export async function checkPressureWashingInvoice(browser,base,{artifactDir,pdfPath}={}){
 const context=await browser.newContext({viewport:{width:320,height:740},acceptDownloads:true}),page=await context.newPage();
 const requests=[],external=[],errors=[],route="/invoice/pressure-washing/",number="QA-PW-79";
 const id=k=>page.locator("#"+k),field=k=>page.locator('#indFields [data-key="'+k+'"]');
 const row=(i,key)=>page.locator("#indLines .industry-line").nth(i).locator('[data-key="'+key+'"]');
 page.on("pageerror",e=>errors.push(e.message));
 page.on("request",r=>{const u=new URL(r.url());if(u.protocol.startsWith("http")){requests.push(u.href);if(u.origin!==base)external.push(u.href);}});
 await context.addInitScript(()=>{window.__pressurePrintCalls=0;window.print=()=>{window.__pressurePrintCalls++;}});
 const download=async (button,name)=>{
  const [d]=await Promise.all([page.waitForEvent("download"),button.click()]);assert.equal(await d.failure(),null);
  if(artifactDir&&name)await d.saveAs(join(artifactDir,name));
  return readFile(await d.path());
 };
 const verifyZip=(bytes,tokens)=>{assert.equal(bytes.subarray(0,2).toString(),"PK");for(const token of tokens)assert.ok(bytes.includes(Buffer.from(token)),token);};
 const fits=async area=>{
  for(const width of [320,390,1440]){
   await page.setViewportSize({width,height:760});
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),area+" horizontal overflow at "+width);
  }
  await page.setViewportSize({width:320,height:740});
 };
 const ledger=()=>page.evaluate(()=>import("/workspace/tracker-store.mjs").then(m=>m.allInvoices()));
 try{
  const pub=await page.goto(base+route);assert.equal(pub.status(),200);
  assert.equal(await page.locator('meta[name="robots"]').getAttribute("content"),"noindex,nofollow");
  await fits("public");
  assert.match(await page.locator("#wash-closeout-example").textContent(),/USD 200\.00/);
  assert.equal(await page.locator('a[href="/estimate/pressure-washing/"]').count(),1);
  for(const f of ["blank-template.docx","blank-template.xlsx","blank-letter.pdf","blank-a4.pdf","example-completed-wash.docx","example-completed-wash.xlsx"]){
   const d=await download(page.locator('a[download][href="'+route+f+'"]'));
   if(f.endsWith(".pdf"))assert.equal(d.subarray(0,5).toString(),"%PDF-");
   else if(f.startsWith("blank")){verifyZip(d,["Finished surface or zone","Completed billable area"]);assert.equal(d.includes(Buffer.from("200.00")),false);}
   else verifyZip(d,["Front concrete bay","EST-W18","Side walkway not serviced","200.00"]);
  }
  await page.getByRole("link",{name:"Open pressure washing invoice generator",exact:true}).click();
  assert.equal(new URL(page.url()).pathname,"/workspace"+route);
  assert.equal(await page.locator('meta[name="robots"]').getAttribute("content"),"noindex,nofollow");
  await page.waitForFunction(route=>document.querySelector("#indPath")?.value===route,route);
  for(const [k,v] of Object.entries({indNumber:number,indBusiness:"Synthetic Exterior Crew",indCustomer:"Synthetic Manager",indDate:"2026-12-07",indTarget:"2026-12-21"}))await id(k).fill(v);
  assert.match(await id("indError").textContent(),/name the finished surface/i);
  await field("surface").fill("Front concrete bay");
  await field("completedOn").fill("2026-12-06");
  await field("completedArea").fill("500");
  await field("approvalRef").fill("EST-QA79");
  await field("excludedZone").fill("Side walkway not serviced");
  await row(0,"quantity").fill("499.999999");
  assert.match(await id("indError").textContent(),/add up to the completed/i);
  await row(0,"description").fill("Front concrete bay");
  await row(0,"price").fill("0.30");
  await row(0,"source").selectOption("profile");
  assert.equal(await id("indPaper").locator(".op-total").textContent(),"Total: USD 150.00");
  await id("indAdd").click();await row(1,"quantity").fill("500");await row(1,"price").fill("0.30");
  assert.match(await id("indError").textContent(),/add up to the completed/i);
  assert.equal(await id("indExcel").isEnabled(),false);
  await row(1,"category").selectOption("equipment");
  await row(1,"description").fill("Agreed setup fee");
  await row(1,"price").fill("50");
  await row(1,"quantity").fill("2");
  assert.match(await id("indError").textContent(),/as one job charge/i);
  await row(1,"quantity").fill("1");
  assert.equal(await id("indPaper").locator(".op-total").textContent(),"Total: USD 200.00");
  assert.deepEqual(await id("indPaper").locator("tbody tr").nth(0).locator("td").allTextContents(),["Completed surface cleaning: Front concrete bay","500","sq ft","0.30","0","150.00"]);
  await fits("editor");assert.deepEqual(await ledger(),[]);
  requests.length=0;await context.setOffline(true);
  const tokens=["EST-QA79","Front concrete bay","Side walkway not serviced","2026-12-06","Completed billable area","sq ft","Agreed equipment fee","USD 200.00","No payment recorded"];
  const word=await download(id("indWord"),number+".docx"),excel=await download(id("indExcel"),number+".xlsx");
  for(const buf of [word,excel])verifyZip(buf,tokens);
  let pdf=0;
  if(pdfPath){
   await id("indPrint").click();
   assert.equal(await page.evaluate(()=>window.__pressurePrintCalls),1);
   const doc=await page.pdf({path:pdfPath,format:"Letter",printBackground:true});
   assert.equal(doc.subarray(0,5).toString(),"%PDF-");pdf=doc.length;
  }
  assert.deepEqual(requests,[]);await context.setOffline(false);
  await page.locator("#indLibrary > summary").click();await id("indSave").click();
  await page.waitForFunction(()=>document.querySelector("#indLibraryStatus").textContent.includes("Industry document saved"));
  const saved=await id("indSaved").inputValue();assert.ok(saved);
  await page.reload();await page.waitForFunction(route=>document.querySelector("#indPath")?.value===route,route);
  await page.locator("#indLibrary > summary").click();await id("indSaved").selectOption(saved);
  page.once("dialog",async dialog=>{assert.match(dialog.message(),/Replace current editor contents/);await dialog.accept();});
  await id("indOpen").click();
  await page.waitForFunction(()=>document.querySelector("#indLibraryStatus").textContent.includes("Industry document opened"));
  assert.equal(await field("completedArea").inputValue(),"500");
  assert.equal(await field("approvalRef").inputValue(),"EST-QA79");
  assert.equal(await row(0,"source").inputValue(),"profile");
  assert.equal(await id("indPaper").locator(".op-total").textContent(),"Total: USD 200.00");
  assert.deepEqual(await ledger(),[]);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
  return {id:"R79",widths:[320,390,1440],amount:"USD 200.00",completedArea:"500 sq ft",areaAmount:"150.00",equipment:"50.00",sameAreaCannotBillTwice:true,separateJobFee:true,oldEstimateOnlyReference:true,sixRealPublicDownloads:true,reopenedDraft:true,ledgerEntries:0,offlineRequests:0,docx:word.length,xlsx:excel.length,pdf};
 }finally{await context.close();}
}

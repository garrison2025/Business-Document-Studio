import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";

export async function checkPropertyManagementInvoice(browser,base,{pdfPath}={}){
 const context=await browser.newContext({viewport:{width:360,height:740},acceptDownloads:true}),page=await context.newPage();
 const errors=[],outside=[],network=[];
 await context.addInitScript(()=>{window.__propertyPrintInvocations=0;window.print=()=>{window.__propertyPrintInvocations++}});
 page.on("pageerror",error=>errors.push(error.message));
 page.on("request",request=>{const u=new URL(request.url());if(u.origin!==base&&!["data:","blob:"].includes(u.protocol))outside.push(u.href);if(u.protocol.startsWith("http"))network.push(u.href);});
 const control=id=>page.locator("#"+id), path="/invoice/property-management/";
 const download=async element=>{
  const [download]=await Promise.all([page.waitForEvent("download"),element.click()]);
  assert.equal(await download.failure(),null);
  return readFile(await download.path());
 };
 const expectZip=(data,strings)=>{
  assert.equal(data.subarray(0,2).toString(),"PK");
  for(const word of strings)assert.ok(data.includes(Buffer.from(word)),word+" missing from exported package");
 };
 try{
  const root=await page.goto(base+path);assert.equal(root.status(),200);
  assert.equal(await page.locator('meta[name=robots]').getAttribute("content"),"noindex,nofollow");
  assert.match(await page.locator("#owner-billing-example").textContent(),/USD 490\.00/);
  assert.equal(await page.locator("form input,form textarea").count(),0);
  const links=Object.fromEntries(await Promise.all(["blank-template.docx","blank-template.xlsx","blank-a4.pdf","blank-letter.pdf","example-owner-invoice.docx","example-owner-invoice.xlsx"].map(async f=>[f,await page.locator('a[download][href$="'+f+'"]').getAttribute("href")])));
  // Local browser follows the six visible links to actual nonempty files.
  for(const f of Object.keys(links)){
   assert.equal(links[f],path+f);
   const data=await download(page.locator('a[download][href="'+links[f]+'"]'));
   if(f.endsWith(".pdf"))assert.equal(data.subarray(0,5).toString(),"%PDF-");
   else expectZip(data,f.startsWith("example")?["PM-017","Expense reimbursement:","490.00"]:["Property ID or alias","Billing period start"]);
  }
  await page.getByRole("link",{name:"Open in workspace",exact:true}).first().click();
  assert.equal(new URL(page.url()).pathname,"/workspace"+path);
  assert.equal(await page.locator('meta[name=robots]').getAttribute("content"),"noindex,nofollow");
  await page.waitForFunction(path=>document.querySelector("#indPath")?.value===path,path);
  assert.equal(await control("indPath").inputValue(),path);
  const set=(selector,value)=>page.locator(selector).fill(value);
  for(const [id,value] of Object.entries({indNumber:"QA-P72",indBusiness:"Synthetic property manager",indCustomer:"Synthetic owner",indDate:"2026-12-05",indTarget:"2026-12-20"}))
   await set("#"+id,value);
  assert.match(await control("indError").textContent(),/property ID or alias/i);
  for(const id of ["indWord","indExcel","indPrint"])assert.equal(await control(id).isEnabled(),false);
  const setField=(key,value)=>set('#indFields input[data-key="'+key+'"]',value);
  await setField("propertyRef","QA-PROP-17");await setField("start","2026-11-01");
  assert.match(await control("indError").textContent(),/billing period dates/i);
  await setField("end","2026-11-30");await setField("approvalRef","QA-OWNER-APR-6");
  const rows=page.locator("#indLines .industry-line");
  const lineSpecs=[["management","Monthly owner service agreement","300"],["maintenance","Repair order QA-WO-10","150"],["reimbursement","Lockset receipt QA-EX-10","40"]];
  for(const [i,[category,description,price]] of lineSpecs.entries()){
   if(i)await control("indAdd").click();
   const row=rows.nth(i);
   await row.locator('select[data-key="category"]').selectOption(category);
   await row.locator('input[data-key="description"]').fill(description);
   await row.locator('input[data-key="price"]').fill(price);
   await row.locator('input[data-key="taxRate"]').fill("0");
  }
  assert.deepEqual(await rows.first().locator('select[data-key="category"] option').evaluateAll(opts=>opts.map(o=>o.value)),["management","maintenance","vendor","reimbursement"]);
  const firstPrice=rows.first().locator('input[data-key="price"]');
  await firstPrice.fill("-1");
  assert.notEqual((await control("indError").textContent()).trim(),"");
  for(const id of ["indWord","indExcel","indPrint"])assert.equal(await control(id).isEnabled(),false);
  await firstPrice.fill("300");
  const samples=["QA-PROP-17","2026-11-01","2026-11-30","Management fee:","Maintenance service:","Expense reimbursement:","USD 490.00"];
  const paper=await control("indPaper").textContent();
  for(const part of [...samples,"No payment recorded"])assert.ok(paper.includes(part),part+" missing from preview");
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),"owner editor must fit 360px");
  const sizes={};network.length=0;await context.setOffline(true);
  for(const [id,format] of [["indWord","docx"],["indExcel","xlsx"]]){
   const data=await download(control(id));expectZip(data,[...samples,"No payment recorded"]); sizes[format]=data.length;
  }
  if(pdfPath){
   await control("indPrint").click();
   assert.equal(await page.evaluate(()=>window.__propertyPrintInvocations),1);
   await page.emulateMedia({media:"print"});
   assert.equal(await control("indEditor").isVisible(),false);
   const pdf=await page.pdf({path:pdfPath,format:"Letter",printBackground:true});
   assert.equal(pdf.subarray(0,5).toString(),"%PDF-");sizes.pdf=pdf.length;
  }
  assert.deepEqual(errors,[]);assert.deepEqual(outside,[]);assert.deepEqual(network,[]);
  return {id:"R72",width:360,amount:"USD 490.00",realDownloadedFormats:6,sizes,splitChargeLabels:true,
   rejectsMissingPropertyAndPeriod:true,fullyLocal:true,paid:false};
 }finally{await context.close();}
}

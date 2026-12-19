import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";

export async function checkBookkeeperInvoice(browser,base,{pdfPath,outputDir}={}){
 const context=await browser.newContext({viewport:{width:360,height:740},acceptDownloads:true}),page=await context.newPage();
 const errors=[],outside=[],requests=[],path="/invoice/bookkeeper/";
 page.on("pageerror",error=>errors.push(error.message));
 page.on("request",request=>{const u=new URL(request.url());if(u.protocol==="http:"||u.protocol==="https:")requests.push(u.href);if(u.origin!==base&&!["data:","blob:"].includes(u.protocol))outside.push(u.href);});
 const control=id=>page.locator("#"+id);
 const downloads=async locator=>{
  const [file]=await Promise.all([page.waitForEvent("download"),locator.click()]);
  assert.equal(await file.failure(),null);
  return readFile(await file.path());
 };
 const zipHas=(bytes,need)=>{
  assert.equal(bytes.subarray(0,2).toString(),"PK");
  for(const v of need)assert.ok(bytes.includes(Buffer.from(v)),v+" missing from actual export");
 };
 try{
  const pub=await page.goto(base+path);assert.equal(pub.status(),200);
  assert.equal(await page.locator('meta[name="robots"]').getAttribute("content"),"noindex,nofollow");
  assert.equal(await page.locator("form input,form textarea").count(),0);
  assert.match(await page.locator("#monthly-close-example").textContent(),/USD 370\.00/);
  for(const file of ["blank-template.docx","blank-template.xlsx","blank-a4.pdf","blank-letter.pdf","example-monthly-close.docx","example-monthly-close.xlsx"]){
   const d=await downloads(page.locator('a[download][href="'+path+file+'"]'));
   if(file.endsWith(".pdf"))assert.equal(d.subarray(0,5).toString(),"%PDF-");
   else if(file.startsWith("example"))zipHas(d,["Service period start","Monthly bookkeeping package:","Approved extra hours:","370.00","BK-A12"]);
   else{zipHas(d,["Service period start","Service period end"]);assert.ok(!d.includes(Buffer.from("370.00")));}
  }
  await page.getByRole("link",{name:"Open bookkeeping invoice generator"}).click();
  assert.equal(new URL(page.url()).pathname,"/workspace"+path);
  assert.equal(await page.locator('meta[name="robots"]').getAttribute("content"),"noindex,nofollow");
  await page.waitForFunction(path=>document.querySelector("#indPath")?.value===path,path);
  assert.equal(await control("indPath").inputValue(),path);
  for(const [id,value] of Object.entries({indNumber:"QA-P73",indBusiness:"Synthetic Bookkeeper",indCustomer:"Synthetic Client",indDate:"2026-12-03",indTarget:"2026-12-18"}))
   await control(id).fill(value);
  assert.match(await control("indError").textContent(),/both bookkeeping service period dates/i);
  for(const button of ["indWord","indExcel","indPrint"])assert.equal(await control(button).isEnabled(),false);
  const field=key=>page.locator('#indFields input[data-key="'+key+'"]');
  await field("start").fill("2026-11-01");await field("end").fill("2026-10-31");
  assert.match(await control("indError").textContent(),/precede start date/i);
  await field("end").fill("2026-11-30");await field("engagement").fill("QA-AGREEMENT-14");
  const rows=page.locator("#indLines .industry-line");
  const book=[["monthly-package","November reconciliation and close checklist","1","250"],["extra-hours","September backlog, approval QA-BK-A12","3","40"]];
  for(const [i,[category,desc,qty,price]] of book.entries()){
   if(i)await control("indAdd").click();
   const row=rows.nth(i);
   await row.locator('select[data-key="category"]').selectOption(category);
   for(const [key,val] of [["description",desc],["quantity",qty],["price",price],["taxRate","0"]]){
    await row.locator('input[data-key="'+key+'"]').fill(val);
   }
  }
  const need=["2026-11-01","2026-11-30","Monthly bookkeeping package:","Approved extra hours:","QA-BK-A12","USD 370.00","No payment recorded"];
  const paper=await control("indPaper").textContent();
  for(const x of need)assert.ok(paper.includes(x),x+" missing from preview");
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),"bookkeeping editor must fit 360px");
  const sizes={},requestsBefore=requests.length;
  await context.setOffline(true);
  for(const [id,fmt] of [["indWord","docx"],["indExcel","xlsx"]]){
   const data=await downloads(control(id));zipHas(data,need);sizes[fmt]=data.length;
   if(outputDir)await writeFile(outputDir+"/R73-bookkeeping."+fmt,data);
  }
  if(pdfPath){
   await page.emulateMedia({media:"print"});assert.equal(await control("indEditor").isVisible(),false);
   const pdf=await page.pdf({path:pdfPath,format:"Letter",printBackground:true});
   assert.equal(pdf.subarray(0,5).toString(),"%PDF-");sizes.pdf=pdf.length;
  }
  assert.equal(requests.length,requestsBefore,"first offline bookkeeping Office exports attempt no request");
  assert.deepEqual(errors,[]);assert.deepEqual(outside,[]);
  return {id:"R73",width:360,amount:"USD 370.00",fixed:"250.00",extraHours:3,extraAmount:"120.00",
   periodRetained:true,blankAndExampleDownloads:6,sizes,noActualPayment:true,firstOfficeExportsOffline:true};
 }finally{await context.close();}
}

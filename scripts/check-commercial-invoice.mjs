import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {join} from "node:path";

export async function checkCommercialInvoice(browser,base,{artifactDir,pdfPath}={}){
 const context=await browser.newContext({viewport:{width:360,height:800},acceptDownloads:true}),page=await context.newPage();
 const http=[],outside=[],errors=[];
 page.on("pageerror",error=>errors.push(error.message));
 page.on("request",request=>{const u=new URL(request.url());if(u.protocol.startsWith("http"))http.push(u.href);if(u.origin!==base&&!["data:","blob:"].includes(u.protocol))outside.push(u.href);});
 page.on("dialog",d=>d.accept());
 await context.addInitScript(()=>{window.__commercialPrintCalls=0;window.print=()=>{window.__commercialPrintCalls++}});
 const route="/invoice/commercial-invoice/",number="QA-CI-75",id=x=>page.locator("#"+x);
 const field=key=>page.locator('#indFields [data-key="'+key+'"]');
 const line=(index,key)=>page.locator("#indLines .industry-line").nth(index).locator('[data-key="'+key+'"]');
 const inspectOffice=(bin,strings)=>{
  assert.equal(bin.subarray(0,2).toString(),"PK");
  for(const s of strings)assert.ok(bin.includes(Buffer.from(s)),s+" missing from document");
 };
 const getfile=async (click,filename)=>{
  const [download]=await Promise.all([page.waitForEvent("download"),click.click()]);
  assert.equal(await download.failure(),null);if(artifactDir)await download.saveAs(join(artifactDir,filename));
  return readFile(await download.path());
 };
 try{
  const response=await page.goto(base+route);assert.equal(response.status(),200);
  assert.match(response.headers()["x-robots-tag"],/noindex/i);
  assert.equal(await page.locator('meta[name="robots"]').getAttribute("content"),"noindex,nofollow");
  assert.match(await id("commercial-handoff").textContent(),/USD 225\.00/);
  for(const width of [320,390,1440]){
   await page.setViewportSize({width,height:850});
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),"public overflow at "+width);
  }
  const pubfiles=["blank-template.docx","blank-template.xlsx","blank-a4.pdf","blank-letter.pdf","example-commercial-invoice.docx","example-commercial-invoice.xlsx"];
  for(const n of pubfiles){
   const data=await getfile(page.locator('a[download][href="'+route+n+'"]').first(),n);
   if(n.endsWith(".pdf"))assert.equal(data.subarray(0,5).toString(),"%PDF-");
   else if(n.startsWith("example"))inspectOffice(data,["Example Origin","0000.00","225.00"]);
   else{inspectOffice(data,["Country of origin","HS code","Total net weight"]);assert.equal(data.includes(Buffer.from("Example Origin")),false);}
  }
  await page.getByRole("link",{name:"Open in workspace",exact:true}).click();
  assert.equal(new URL(page.url()).pathname,"/workspace"+route);
  await page.waitForFunction(route=>document.querySelector("#indPath")?.value===route,route);
  assert.equal(await page.locator('meta[name="robots"]').getAttribute("content"),"noindex,nofollow");
  for(const [key,value] of Object.entries({indNumber:number,indBusiness:"Synthetic seller",indCustomer:"Synthetic buyer",indDate:"2026-12-05",indTarget:"2026-12-18"}))await id(key).fill(value);
  const fields={shipmentRef:"PACK-QA75",destination:"Synthetic receiving dock",incoterms:"FCA Port Test, Incoterms 2020",packageCount:"2",netKg:"8.50",grossKg:"10.00"};
  for(const [key,value] of Object.entries(fields))await field(key).fill(value);
  await field("grossKg").fill("8.49");assert.match(await id("indError").textContent(),/Gross weight cannot be below/);
  assert.equal(await id("indWord").isEnabled(),false);await field("grossKg").fill(fields.grossKg);
  const goods={description:"Packing trays",origin:"Synthetic Origin",hsCode:"0012.34",quantity:"10",price:"20.00"};
  for(const [key,value] of Object.entries(goods))await line(0,key).fill(value);
  await id("indAdd").click();
  await line(1,"origin").fill("Must not reach freight");
  await line(1,"hsCode").fill("9999.99");
  await line(1,"category").selectOption("freight");
  assert.equal(await line(1,"origin").isVisible(),false);
  assert.equal(await line(1,"hsCode").isVisible(),false);
  await line(1,"description").fill("Freight QA-75");
  await line(1,"price").fill("25.00");
  let paper=id("indPaper"),rows=paper.locator("tbody tr");
  assert.equal(await paper.locator(".op-total").textContent(),"Total: USD 225.00");
  assert.deepEqual(await rows.nth(0).locator("td").allInnerTexts(),["Packing trays","Synthetic Origin","0012.34","10","20.00","200.00","0"]);
  assert.deepEqual(await rows.nth(1).locator("td").allInnerTexts(),["Freight QA-75","","","1","25.00","25.00","0"]);
  for(const width of [320,390,1440]){
   await page.setViewportSize({width,height:850});
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),"workspace overflow at "+width);
  }
  const tokens=["PACK-QA75","FCA Port Test, Incoterms 2020","8.50","10.00","Synthetic Origin","0012.34","Packing trays","Freight QA-75","200.00","25.00","225.00","No customs filing"];
  http.length=0;await context.setOffline(true);
  const word=await getfile(id("indWord"),number+".docx"),excel=await getfile(id("indExcel"),number+".xlsx");
  for(const d of [word,excel]){inspectOffice(d,tokens);assert.equal(d.includes(Buffer.from("9999.99")),false);}
  let pdf=0;
  if(pdfPath){
   await id("indPrint").click();assert.equal(await page.evaluate(()=>window.__commercialPrintCalls),1);
   const b=await page.pdf({path:pdfPath,format:"Letter",printBackground:true});assert.equal(b.subarray(0,5).toString(),"%PDF-");pdf=b.length;
  }
  assert.deepEqual(http,[]);
  await context.setOffline(false);
  await page.locator("#indLibrary > summary").click();await id("indSave").click();
  await page.waitForFunction(()=>document.querySelector("#indLibraryStatus").textContent.includes("Industry document saved"));
  const documentID=await id("indSaved").inputValue();assert.ok(documentID);
  await page.reload();await page.waitForFunction(route=>document.querySelector("#indPath")?.value===route,route);
  await page.locator("#indLibrary > summary").click();await id("indSaved").selectOption(documentID);await id("indOpen").click();
  await page.waitForFunction(()=>document.querySelector("#indLibraryStatus").textContent.includes("Industry document opened"));
  assert.equal(await line(0,"hsCode").inputValue(),goods.hsCode);assert.equal(await line(0,"origin").inputValue(),goods.origin);
  assert.equal(await line(1,"hsCode").inputValue(),"");
  assert.equal(await field("incoterms").inputValue(),fields.incoterms);
  assert.equal(await field("netKg").inputValue(),fields.netKg);
  assert.equal(await id("indPaper").locator(".op-total").textContent(),"Total: USD 225.00");
  assert.deepEqual(await page.evaluate(()=>import("/workspace/tracker-store.mjs").then(m=>m.allInvoices())),[]);
  assert.deepEqual(outside,[]);assert.deepEqual(errors,[]);
  return {id:"R75",localFiles:6,widths:[320,390,1440],amount:"USD 225.00",docx:word.length,xlsx:excel.length,pdf,keepsLeadingZero:true,rawIncoterms:true,freightNoOriginOrHS:true,savedAndRestored:true,offlineRequests:0,customsFiling:false};
 }finally{await context.close();}
}

import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";

export async function checkLawFirmInvoice(browser,base,{pdfPath,docxPath,xlsxPath}={}){
 const context=await browser.newContext({viewport:{width:360,height:760},acceptDownloads:true}),page=await context.newPage();
 const requests=[],unexpected=[],errors=[];
 page.on("pageerror",error=>errors.push(error.message));
 page.on("request",request=>{const u=new URL(request.url());if(u.protocol.startsWith("http"))requests.push(u.href);if(u.origin!==base&&!["data:","blob:"].includes(u.protocol))unexpected.push(u.href);});
 page.on("dialog",d=>d.accept());
 await context.addInitScript(()=>{window.__lawPrintInvocations=0;window.print=()=>{window.__lawPrintInvocations++}});
 const route="/invoice/law-firm/",id=x=>page.locator("#"+x),matter="QA-MAT-74",number="QA-LF-74",ledger=()=>page.evaluate(()=>import("/workspace/tracker-store.mjs").then(m=>m.allInvoices()));
 const contents=async (node,file)=>{
  const [d]=await Promise.all([page.waitForEvent("download"),node.click()]);
  assert.equal(await d.failure(),null);if(file)await d.saveAs(file);
  return await readFile(await d.path());
 };
 const mustHave=(binary,tokens)=>{
  assert.equal(binary.subarray(0,2).toString(),"PK");
  for(const x of tokens)assert.ok(binary.includes(Buffer.from(x)),x+" missing from real export");
 };
 try{
  const response=await page.goto(base+route);
  assert.equal(response.status(),200);assert.match(response.headers()["x-robots-tag"],/noindex/i);
  assert.equal(await page.locator('meta[name="robots"]').getAttribute("content"),"noindex,nofollow");
  assert.equal(await page.getByRole("heading",{name:"Law Firm Invoice Template"}).count(),1);
  assert.match(await id("law-firm-reconciliation").textContent(),/USD 430\.00/);
  for(const width of [320,390,1440]){
   await page.setViewportSize({width,height:800});
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),"public overflow at "+width);
  }
  for(const f of ["blank-template.docx","blank-template.xlsx","blank-a4.pdf","blank-letter.pdf","example-matter-invoice.docx","example-matter-invoice.xlsx"]){
   const b=await contents(page.locator('a[download][href="'+route+f+'"]'));
   if(f.endsWith(".pdf"))assert.equal(b.subarray(0,5).toString(),"%PDF-");
   else if(f.startsWith("example"))mustHave(b,["MAT-014","T-07","EX-09","400.00","30.00","430.00"]);
   else{mustHave(b,["Matter code","Firm"]);assert.equal(b.includes(Buffer.from("MAT-014")),false);}
  }
  await page.getByRole("link",{name:"Open in workspace",exact:true}).click();
  assert.equal(new URL(page.url()).pathname,"/workspace"+route);
  await page.waitForFunction(route=>document.querySelector("#indPath")?.value===route,route);
  assert.equal(await page.locator('meta[name="robots"]').getAttribute("content"),"noindex,nofollow");
  for(const [key,value] of Object.entries({indNumber:number,indBusiness:"Synthetic Firm",indCustomer:"Synthetic Client Alias",indDate:"2026-12-04",indTarget:"2026-12-18"}))await id(key).fill(value);
  assert.match(await id("indError").textContent(),/short matter code/);
  assert.equal(await id("indWord").isEnabled(),false);
  const field=key=>page.locator('#indFields [data-key="'+key+'"]');
  await field("matterRef").fill(matter);
  await field("start").fill("2026-11-16");
  assert.match(await id("indError").textContent(),/both service-period dates/);
  await field("end").fill("2026-11-30");
  await field("approvalRef").fill("QA-APP74");
  const line=(index,field)=>page.locator("#indLines .industry-line").nth(index).locator('[data-key="'+field+'"]');
  assert.deepEqual(await line(0,"category").locator("option").evaluateAll(opts=>opts.map(o=>o.value)),["billable-time","earned-flat-fee","firm-paid-expense"]);
  await line(0,"description").fill("Completed review (T-74)");
  await line(0,"quantity").fill("2.5");await line(0,"price").fill("160.00");
  await id("indAdd").click();
  await line(1,"category").selectOption("firm-paid-expense");
  await line(1,"description").fill("Copy fee receipt EX-74");await line(1,"price").fill("30.00");
  await line(1,"quantity").fill("2");
  assert.match(await id("indError").textContent(),/per charge line/);assert.equal(await id("indExcel").isEnabled(),false);
  await line(1,"quantity").fill("1");
  const paper=id("indPaper");
  assert.equal(await paper.locator(".op-total").textContent(),"Total: USD 430.00");
  const chargeRows=paper.locator("tbody tr");
  assert.deepEqual(await chargeRows.nth(0).locator("td").allInnerTexts(),["Billable time: Completed review (T-74)","2.5","hour","160.00","0","400.00"]);
  assert.deepEqual(await chargeRows.nth(1).locator("td").allInnerTexts(),["Firm-paid expense: Copy fee receipt EX-74","1","expense","30.00","0","30.00"]);
  assert.match(await paper.textContent(),/No payment recorded/);
  for(const width of [320,390,1440]){
   await page.setViewportSize({width,height:800});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),"workspace overflow at "+width);
  }
  assert.deepEqual(await ledger(),[]);
  requests.length=0;
  await context.setOffline(true);
  const tokens=[matter,"QA-APP74","2026-11-16","2026-11-30","Billable time","Firm-paid expense","T-74","EX-74","400.00","30.00","430.00","No payment recorded"];
  const docx=await contents(id("indWord"),docxPath),xlsx=await contents(id("indExcel"),xlsxPath);
  mustHave(docx,tokens);mustHave(xlsx,tokens);
  let pdf=0;
  if(pdfPath){
   await id("indPrint").click();assert.equal(await page.evaluate(()=>window.__lawPrintInvocations),1);
   const bytes=await page.pdf({path:pdfPath,format:"Letter",printBackground:true});
   assert.equal(bytes.subarray(0,5).toString(),"%PDF-");pdf=bytes.length;
  }
  assert.deepEqual(requests,[]);
  await context.setOffline(false);
  await page.locator("#indLibrary > summary").click();await id("indSave").click();
  await page.waitForFunction(()=>document.querySelector("#indLibraryStatus").textContent.includes("Industry document saved"));
  assert.equal(await id("indDepositPanel").isVisible(),false);assert.deepEqual(await ledger(),[]);
  await id("indIssue").click();await page.waitForFunction(()=>document.querySelector("#indLibraryStatus").textContent.includes("Industry invoice issued"));
  const issued=await ledger();assert.equal(issued.length,1);assert.equal(issued[0].number,number);assert.equal(issued[0].total,"430.00");assert.deepEqual(issued[0].events,[]);
  await page.goto(base+"/workspace/invoice-tracker/");await id("search").fill(number);
  await page.getByRole("button",{name:"View ledger"}).click();
  assert.match(await id("detailBalance").textContent(),/430.00/);
  await id("eventKind").selectOption("payment");await id("amount").fill("100.00");await id("reference").fill("QA-RECEIVED-74");
  await id("record").click();await page.waitForFunction(()=>document.querySelector("#trackerError").textContent.includes("Confirm the actual transaction first"));
  assert.deepEqual((await ledger())[0].events,[]);
  await id("confirmed").check();await id("record").click();
  await page.waitForFunction(()=>document.querySelector("#detailBalance").textContent.includes("330.00"));
  const after=await ledger();
  assert.equal(after.length,1);assert.equal(after[0].total,"430.00");assert.equal(after[0].events.length,1);assert.equal(after[0].events[0].amount,"100.00");assert.equal(after[0].events[0].reference,"QA-RECEIVED-74");
  assert.equal(await id("confirmed").isChecked(),false);
  assert.deepEqual(await ledger(),after);assert.deepEqual(unexpected,[]);assert.deepEqual(errors,[]);
  return {scenario:"R74",publicFiles:6,widths:[320,390,1440],matter,preTax:"USD 430.00",docx:docx.length,xlsx:xlsx.length,pdf,recordedOnlyAfterIssue:"synthetic USD 100.00",outstanding:"USD 330.00",offlineRequests:0,trustInput:false};
 }finally{await context.close();}
}

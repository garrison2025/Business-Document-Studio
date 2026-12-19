import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {join} from "node:path";

export async function checkVeterinaryInvoice(browser,base,{artifactDir,pdfPath}={}){
 const context=await browser.newContext({viewport:{width:390,height:820},acceptDownloads:true}),page=await context.newPage();
 const errors=[],outside=[],http=[];
 page.on("pageerror",e=>errors.push(e.message));
 page.on("request",r=>{const u=new URL(r.url());if(u.protocol.startsWith("http"))http.push(u.href);if(u.origin!==base&&!["data:","blob:"].includes(u.protocol))outside.push(u.href);});
 page.on("dialog",d=>d.accept());
 await context.addInitScript(()=>{window.__vetPrintCalls=0;window.print=()=>{window.__vetPrintCalls++}});
 const route="/invoice/veterinarian/",number="QA-VET-76",alias="PET-QA-076";
 const id=x=>page.locator("#"+x),field=k=>page.locator('#indFields [data-key="'+k+'"]');
 const line=(n,k)=>page.locator("#indLines .industry-line").nth(n).locator('[data-key="'+k+'"]');
 const ledger=()=>page.evaluate(()=>import("/workspace/tracker-store.mjs").then(m=>m.allInvoices()));
 async function bytes(node,name){
  const [d]=await Promise.all([page.waitForEvent("download"),node.click()]);
  assert.equal(await d.failure(),null);if(artifactDir)await d.saveAs(join(artifactDir,name));return readFile(await d.path());
 }
 function mustHaveZIP(b,parts){
  assert.equal(b.subarray(0,2).toString(),"PK");
  for(const s of parts)assert.ok(b.includes(Buffer.from(s)),s+" missing from real export");
 }
 try{
  const response=await page.goto(base+route);assert.equal(response.status(),200);
  assert.match(response.headers()["x-robots-tag"],/noindex/i);
  assert.match(await id("vet-checkout-example").textContent(),/USD 140\.00/);
  const fit=async name=>{for(const w of [320,390,1440]){
   await page.setViewportSize({width:w,height:820});
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),name+" overflows at "+w);
  }};
  await fit("public page");
  const filenames=["blank-template.docx","blank-template.xlsx","blank-letter.pdf","blank-a4.pdf","example-vet-invoice.docx","example-vet-invoice.xlsx"];
  for(const f of filenames){
   const data=await bytes(page.locator('a[download][href="'+route+f+'"]'),f);
   if(f.endsWith(".pdf"))assert.equal(data.subarray(0,5).toString(),"%PDF-");
   else if(f.startsWith("example"))mustHaveZIP(data,["PET-016","2026-12-05","80.00","60.00","140.00","Category","Product","Service"]);
   else{mustHaveZIP(data,["Pet code","Category"]);assert.equal(data.includes(Buffer.from("PET-016")),false);}
  }
  await page.getByRole("link",{name:"Open in workspace",exact:true}).click();
  await page.waitForFunction(p=>document.querySelector("#indPath")?.value===p,route);
  assert.equal(new URL(page.url()).pathname,"/workspace"+route);
  assert.equal(await page.locator('meta[name="robots"]').getAttribute("content"),"noindex,nofollow");
  assert.equal(await page.getByRole("textbox",{name:/policy number|insurance claim|diagnosis/i}).count(),0);
  assert.deepEqual(await line(0,"category").locator("option").evaluateAll(options=>options.map(o=>o.value)),["service","product"]);
  for(const [k,v] of Object.entries({indNumber:number,indBusiness:"Synthetic Clinic",indCustomer:"Synthetic Pet Account",indDate:"2026-12-06",indTarget:"2026-12-16"}))await id(k).fill(v);
  assert.match(await id("indError").textContent(),/pet code/);
  await field("petRef").fill(alias);assert.match(await id("indError").textContent(),/visit or checkout date/i);
  await field("visitDate").fill("2026-12-07");assert.match(await id("indError").textContent(),/cannot follow/);
  assert.equal(await id("indWord").isEnabled(),false);await field("visitDate").fill("2026-12-05");
  await field("visitRef").fill("QA-CHECKOUT-76");
  await line(0,"description").fill("Completed visit QA-76");await line(0,"price").fill("80.00");
  await id("indAdd").click();await line(1,"category").selectOption("product");
  await line(1,"description").fill("Take-home grooming brushes");await line(1,"quantity").fill("2");await line(1,"price").fill("30.00");
  const data=id("indPaper"),rows=data.locator("tbody tr");
  assert.deepEqual(await rows.nth(0).locator("td").allInnerTexts(),["Completed visit QA-76","Service","1","80.00","0","80.00"]);
  assert.deepEqual(await rows.nth(1).locator("td").allInnerTexts(),["Take-home grooming brushes","Product","2","30.00","0","60.00"]);
  assert.equal(await data.locator(".op-total").textContent(),"Total: USD 140.00");
  assert.match(await data.textContent(),/No payment recorded/);
  await fit("workspace");
  http.length=0;await context.setOffline(true);
  const tokens=[alias,"2026-12-05","QA-CHECKOUT-76","80.00","60.00","140.00","Category","Product","Service","No payment recorded","insurance form"];
  const word=await bytes(id("indWord"),number+".docx"),excel=await bytes(id("indExcel"),number+".xlsx");
  mustHaveZIP(word,tokens);mustHaveZIP(excel,tokens);
  let pdf=0;
  if(pdfPath){
   await id("indPrint").click();assert.equal(await page.evaluate(()=>window.__vetPrintCalls),1);
   const b=await page.pdf({path:pdfPath,format:"Letter",printBackground:true});assert.equal(b.subarray(0,5).toString(),"%PDF-");pdf=b.length;
  }
  assert.deepEqual(http,[]);await context.setOffline(false);
  assert.deepEqual(await ledger(),[]);
  await page.locator("#indLibrary > summary").click();await id("indSave").click();
  await page.waitForFunction(()=>document.querySelector("#indLibraryStatus").textContent.includes("Industry document saved"));
  assert.deepEqual(await ledger(),[]);assert.equal(await id("indDepositPanel").isVisible(),false);
  const current=await id("indSaved").inputValue();
  await page.reload();await page.waitForFunction(p=>document.querySelector("#indPath")?.value===p,route);
  await page.locator("#indLibrary > summary").click();await id("indSaved").selectOption(current);await id("indOpen").click();
  await page.waitForFunction(()=>document.querySelector("#indLibraryStatus").textContent.includes("Industry document opened"));
  assert.equal(await field("petRef").inputValue(),alias);assert.equal(await line(1,"category").inputValue(),"product");assert.deepEqual(await ledger(),[]);
  await id("indIssue").click();await page.waitForFunction(()=>document.querySelector("#indLibraryStatus").textContent.includes("Industry invoice issued"));
  const issued=(await ledger())[0];
  assert.equal(issued.number,number);assert.equal(issued.total,"140.00");assert.deepEqual(issued.events,[]);
  await page.goto(base+"/workspace/invoice-tracker/");await id("search").fill(number);await page.getByRole("button",{name:"View ledger"}).click();
  assert.match(await id("detailBalance").textContent(),/USD 140\.00/);
  await id("eventKind").selectOption("payment");await id("amount").fill("40.00");await id("reference").fill("QA-VERIFY-76");
  await id("record").click();await page.waitForFunction(()=>document.querySelector("#trackerError").textContent.includes("Confirm the actual transaction first"));
  assert.deepEqual((await ledger())[0].events,[]);
  await id("confirmed").check();await id("record").click();
  await page.waitForFunction(()=>document.querySelector("#detailBalance").textContent.includes("USD 100.00"));
  const after=(await ledger())[0];assert.equal(after.total,"140.00");assert.equal(after.events.length,1);assert.equal(after.events[0].amount,"40.00");
  assert.equal(after.events[0].reference,"QA-VERIFY-76");assert.equal(await id("confirmed").isChecked(),false);
  assert.deepEqual(outside,[]);assert.deepEqual(errors,[]);
  return {id:"R76",localFiles:filenames.length,widths:[320,390,1440],preTax:"USD 140.00",docx:word.length,xlsx:excel.length,pdf,offlineRequests:0,recordedOnlyAfterIssue:"synthetic USD 40.00",outstanding:"USD 100.00",draftCreatedLedger:false,insurerClaim:false};
 }finally{await context.close();}
}

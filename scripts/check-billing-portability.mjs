import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {devices} from "playwright";

export async function checkBillingPortability(browser,base){
 const contexts=[];
 const errors=[];
 async function open(){
  const c=await browser.newContext({...devices["iPhone 13"],acceptDownloads:true});
  contexts.push(c);
  const p=await c.newPage();
  p.on("pageerror",e=>errors.push(e.message));
  p.on("dialog",d=>d.accept());
  p.setDefaultTimeout(12000);
  await p.goto(base+"/workspace/invoice-generator/");
  await p.waitForSelector("#main-content:not([inert])");
  return p;
 }
 async function download(p,selector){
  const [file]=await Promise.all([p.waitForEvent("download"),p.click(selector)]);
  return readFile(await file.path());
 }
 try{
  const p=await open();
  for(const [id,v] of Object.entries({business:"Test company",customer:"Fictional client",number:"SYN-31",issueDate:"2025-01-31",dueDate:"2025-02-15"}))await p.fill("#"+id,v);
  await p.fill('[data-key="description"]',"Consultation");
  await p.fill('[data-key="price"]',"80");
  await p.click("#documentPanel > summary");
  await p.click("#saveDocument");
  await p.waitForFunction(()=>document.querySelector("#documentStatus").textContent.includes("Document saved"));
  await p.click("#repeatCount");await p.click("#plan");
  await p.locator("#plans button").first().click();
  await p.waitForFunction(()=>document.querySelector("#issueDate").value==="2025-02-28");
  await p.click("#health");
  const backup=await download(p,"#backupNow");
  const data=JSON.parse(backup);
  assert.equal(data.payload.schedules[0].period,2);
  const q=await open();
  await q.click("#documentPanel > summary");
  await q.waitForSelector("#importDocumentBackup:enabled");
  await q.setInputFiles("#documentBackupFile",{name:"migration.json",mimeType:"application/json",buffer:backup});
  await q.waitForFunction(()=>document.querySelector("#plans").textContent.includes("2025-03-31")).catch(async e=>{console.error(await q.textContent("#backupImportStatus"),await q.textContent("#health"));throw e});
  await q.reload();
  await q.waitForFunction(()=>document.querySelector("#plans").textContent.includes("2025-03-31")).catch(async e=>{console.error(await q.textContent("#backupImportStatus"),await q.textContent("#health"));throw e});
  assert.equal(await q.locator("#plans p").count(),1);
  await q.locator("#plans button").first().click();
  await q.waitForFunction(()=>document.querySelector("#issueDate").value==="2025-03-31");
  assert.equal(await q.inputValue("#dueDate"),"2025-04-15");
  for(const page of [p,q])assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  await q.goto(base+"/workspace/invoice-tracker/");
  await q.click("#csvTools summary");
  const csv="Invoice number,Business,Customer,Currency,Total,Issue date,Due date\nA01,Test,Client,USD,40,2025-01-01,2025-02-01\nA02,Test,Client,USD,70,2025-02-01,2025-03-01";
  await q.setInputFiles("#trackerCsvInput",{name:"invoice.csv",mimeType:"text/csv",buffer:Buffer.from(csv)});
  await q.click("#trackerCsvPreview");
  await q.fill("#batchDescription","Recurring service");
  const archive=await download(q,"#batchCreate");
  for(const n of ["001","002"])assert.ok(archive.includes(Buffer.from("invoice-"+n+".pdf")));
  assert.equal(await q.locator(".invoice-row").count(),0);
  await q.click("#trackerCsvCommit");
  await q.waitForSelector(".invoice-row");
  await q.fill("#search","A01");
  assert.match(await q.innerText("#summary"),/USD 40\.00/);
  await q.click('a[href="#clients"]');
  await q.selectOption("#account",JSON.stringify(["Test","Client","USD"]));
  await q.fill("#fromDay","2025-01-01");
  await q.dispatchEvent("#fromDay","change");
  assert.match(await q.innerText("#statementView"),/110\.00/);
  assert.equal((await download(q,"#statementPdf")).subarray(0,4).toString(),"%PDF");
  assert.ok((await download(q,"#statementExcel")).includes(Buffer.from("xl/worksheets/sheet1.xml")));
  assert.ok(await q.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  assert.deepEqual(errors,[]);
  console.log("Passed recurring backup, next period, bulk PDF, ledger filtering and statement exports");
 }finally{for(const c of contexts)await c.close()}
}

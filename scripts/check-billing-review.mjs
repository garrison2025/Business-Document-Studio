import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";

export async function checkBillingReview(browser,base){
 const p=await browser.newPage({viewport:{width:390,height:844},acceptDownloads:true});
 p.setDefaultTimeout(10000);
 try{
  const open=async()=>{
   await p.goto(base+"/workspace/invoice-generator/");
   await p.waitForSelector("#main-content:not([inert])");
  };
  await open();
  for(const [key,value] of Object.entries({business:"North Studio",customer:"North Client",number:"QA-002",issueDate:"2025-01-01",dueDate:"2025-02-01"}))await p.fill("#"+key,value);
  await p.fill('[data-key="description"]',"Consultation");
  await p.fill('[data-key="price"]',"80");
  for(const note of ["Each item inspected.","Please reach out with questions."]){
   await p.fill("#notes",note);
   assert.match(await p.textContent("#issues"),/payment instructions/);
  }
  await p.fill("#notes","Please pay by ACH.");
  assert.doesNotMatch(await p.textContent("#issues"),/payment instructions/);
  await p.fill('[data-key="price"]',"0");
  let dialog="",downloads=0;
  p.on("download",()=>downloads++);
  p.once("dialog",async d=>{dialog=d.message();await d.dismiss()});
  await p.click("#pdf");
  assert.match(dialog,/zero/);
  assert.equal(downloads,0);
  await p.fill('[data-key="price"]',"80");
  await p.click("#documentPanel > summary");
  await p.click("#saveDocument");
  await p.waitForFunction(()=>document.querySelector("#documentStatus").textContent.includes("Document saved"));
  await p.click("#health");
  const [backup]=await Promise.all([p.waitForEvent("download"),p.click("#backupNow")]);
  const buffer=await readFile(await backup.path());
  const status=()=>p.evaluate(()=>localStorage.getItem("bds:backup-status"));
  assert.equal(await status(),null);
  await p.setInputFiles("#verifyBackup",{name:"wrong.json",mimeType:"application/json",buffer:Buffer.from("{}")});
  await p.waitForFunction(()=>document.querySelector("#verification").textContent.includes("does not match"));
  assert.equal(await status(),null);
  await p.setInputFiles("#verifyBackup",{name:"saved.json",mimeType:"application/json",buffer});
  await p.waitForFunction(()=>document.querySelector("#verification").textContent.includes("Verified against"));
  assert.equal(JSON.parse(await status()).verified,true);
  await open();
  await p.waitForFunction(()=>document.querySelector("#health").textContent.includes("Last verified"));
  assert.doesNotMatch(await p.textContent("#health"),/Never/);
  for(const [key,value] of Object.entries({business:"North Studio",customer:"North Client",number:"QA-002",issueDate:"2025-01-01",dueDate:"2025-02-01"}))await p.fill("#"+key,value);
  await p.fill('[data-key="description"]',"Consultation");
  await p.fill('[data-key="price"]',"80");
  dialog="";
  p.once("dialog",async d=>{dialog=d.message();await d.dismiss()});
  await p.click("#pdf");
  assert.match(dialog,/already used/);
  assert.equal(downloads,1);
  await p.goto(base+"/workspace/invoice-tracker/");
  p.on("dialog",d=>d.accept());
  await p.click("#csvTools summary");
  const csv="Invoice number,Business,Customer,Currency,Total,Issue date,Due date\nA01,Test,Alice,USD,40,2025-01-01,2025-02-01\nA02,Test,Bob,USD,70,2025-02-01,2025-03-01";
  await p.setInputFiles("#trackerCsvInput",{name:"invoice.csv",mimeType:"text/csv",buffer:Buffer.from(csv)});
  await p.click("#trackerCsvPreview");
  await p.click("#trackerCsvCommit");
  await p.waitForSelector(".invoice-row");
  await p.fill("#search","Alice");
  await p.locator(".invoice-row button").first().click();
  await p.fill("#amount","10");
  await p.check("#confirmed");
  await p.fill("#search","Bob");
  assert.equal(await p.isVisible("#detail"),false);
  assert.equal(await p.inputValue("#amount"),"");
  assert.equal(await p.isChecked("#confirmed"),false);
  await p.locator(".invoice-row button").first().click();
  assert.match(await p.innerText("#detailTitle"),/Bob/);
  assert.match(await p.inputValue("#mailText"),/Bob/);
  assert.doesNotMatch(await p.inputValue("#mailText"),/Alice/);
  console.log("Billing checks, backup verification and filtered ledger isolation passed.");
 }finally{await p.close()}
}

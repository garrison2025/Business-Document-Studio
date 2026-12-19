import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {join} from "node:path";

export async function checkEventPlannerInvoice(browser,base,{artifactDir,pdfPath}={}){
 const route="/invoice/event-planner/",number="QA-EVENT-78",asOf="2026-12-19";
 const context=await browser.newContext({viewport:{width:390,height:820},acceptDownloads:true}),page=await context.newPage();
 const live=[],outside=[],failures=[],dialogText=[];
 let rejectDuplicate=true;
 async function observe(p){p.on("pageerror",x=>failures.push(x.message));p.on("request",r=>{
  const u=new URL(r.url());if(u.protocol.startsWith("http"))live.push(u.href);
  if(u.origin!==base&&!["data:","blob:"].includes(u.protocol))outside.push(u.href);
 });p.on("dialog",d=>{dialogText.push(d.message());return /Possible duplicate payment/.test(d.message())&&rejectDuplicate?d.dismiss():d.accept()});}
 await observe(page);
 await context.addInitScript(()=>{window.__eventPrint=0;window.print=()=>{window.__eventPrint++}});
 const id=(key,p=page)=>p.locator("#"+key),field=k=>page.locator('#indFields [data-key="'+k+'"]');
 const line=(n,k)=>page.locator("#indLines .industry-line").nth(n).locator('[data-key="'+k+'"]');
 const ledger=p=>p.evaluate(()=>import("/workspace/tracker-store.mjs").then(m=>m.allInvoices()));
 const wait=(p,key,text)=>p.waitForFunction(([key,s])=>document.querySelector("#"+key)?.textContent.includes(s),[key,text]);
 const openEditor=async p=>{
  await p.waitForFunction(q=>document.querySelector("#indPath")?.value===q,route);
  await p.locator("#indLibrary > summary").click();
 };
 const openExisting=async (p,current)=>{
  await id("indSaved",p).selectOption(current);await id("indOpen",p).click();
  await wait(p,"indLibraryStatus","Industry document opened");
 };
 async function bytes(node,name){
  const [d]=await Promise.all([page.waitForEvent("download"),node.click()]);
  assert.equal(await d.failure(),null);if(artifactDir)await d.saveAs(join(artifactDir,name));return readFile(await d.path());
 }
 function zip(b,...tokens){
  assert.equal(b.subarray(0,2).toString(),"PK");
  for(const token of tokens)assert.ok(b.includes(Buffer.from(token)),token+" absent in actual local export");
 }
 async function fit(name){for(const w of [320,390,1440]){
  await page.setViewportSize({width:w,height:820});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),name+" horizontal overflow at "+w);
 }}
 try{
  const response=await page.goto(base+route);assert.equal(response.status(),200);
  assert.match(response.headers()["x-robots-tag"],/noindex/);
  assert.match(await id("event-deposit-example").textContent(),/USD 500\.00.*USD 150\.00.*USD 350\.00/);
  await fit("public page");
  const files=["blank-template.docx","blank-template.xlsx","blank-letter.pdf","blank-a4.pdf","example-event-invoice.docx","example-event-invoice.xlsx"];
  for(const f of files){
   const data=await bytes(page.locator('a[download][href="'+route+f+'"]'),f);
   if(f.endsWith(".pdf"))assert.equal(data.subarray(0,5).toString(),"%PDF-");
   else if(f.startsWith("example"))zip(data,"EVT-078","VEN-078","400.00","100.00","500.00","150.00","350.00","Fictional");
   else{zip(data,"Event date","Billing stage","Category");assert.equal(data.includes(Buffer.from("SAMPLE-DEP-078")),false);}
  }
  await page.getByRole("link",{name:"Open in workspace",exact:true}).click();
  await openEditor(page);assert.equal(new URL(page.url()).pathname,"/workspace"+route);
  assert.equal(await page.locator('meta[name="robots"]').getAttribute("content"),"noindex,nofollow");
  assert.deepEqual(await line(0,"category").locator("option").evaluateAll(a=>a.map(o=>o.value)),["planning","vendor","on-site","change"]);
  for(const [k,v] of Object.entries({indNumber:number,indBusiness:"Synthetic Planning Studio",indCustomer:"Synthetic Client",indDate:"2026-12-06",indTarget:"2026-12-21"}))await id(k).fill(v);
  assert.match(await id("indError").textContent(),/event name/);
  await field("eventName").fill("QA-PHASE-078");assert.match(await id("indError").textContent(),/event date/);
  await field("eventDate").fill("2026-12-20");assert.match(await id("indError").textContent(),/billing stage/);
  await field("billingStage").fill("Planning milestone");await field("eventVenue").fill("Sample Hall");
  await line(0,"description").fill("Run sheet and vendor coordination");await line(0,"price").fill("400.00");
  await id("indAdd").click();await line(1,"category").selectOption("vendor");await line(1,"description").fill("Equipment receipt QA-VEN-78");await line(1,"price").fill("100.00");
  assert.match(await id("indPaper").textContent(),/Total: USD 500\.00/);assert.doesNotMatch(await id("indPaper").textContent(),/Balance after deposit/);
  assert.equal(await id("indQuotePanel").isVisible(),false);
  await id("indSave").click();await wait(page,"indLibraryStatus","Industry document saved");
  assert.deepEqual(await ledger(page),[]);
  const key=await id("indSaved").inputValue();
  await page.locator("#indDepositPanel > summary").click();
  for(const [k,v] of Object.entries({indDepositDate:"2026-12-06",indDepositAmount:"150",indDepositReference:"QA-DEP-78"}))await id(k).fill(v);
  await id("indDepositSave").click();await wait(page,"indLibraryStatus","confirm actual payment");
  assert.deepEqual(await ledger(page),[]);
  await id("indDepositConfirmed").check();await id("indDepositSave").click();await wait(page,"indLibraryStatus","Confirmed deposit recorded.");
  const details=await id("indDepositInfo").textContent();assert.match(details,/USD 150\.00/);assert.match(details,/awaiting invoice issuance/);
  assert.equal(await id("indDepositSave").isEnabled(),false);
  assert.match(await id("indPaper").textContent(),/Total: USD 500\.00.*Confirmed deposit: USD 150\.00.*Balance after deposit: USD 350\.00/);
  assert.deepEqual(await ledger(page),[]);await fit("workspace");

  live.length=0;await context.setOffline(true);
  const tokens=["QA-PHASE-078","2026-12-20","Planning milestone","QA-VEN-78","Vendor cost","400.00","100.00","500.00","150.00","350.00","QA-DEP-78","not yet linked"];
  const word=await bytes(id("indWord"),number+".docx"),sheet=await bytes(id("indExcel"),number+".xlsx");
  zip(word,...tokens);zip(sheet,...tokens);let printBytes=0;
  if(pdfPath){await id("indPrint").click();assert.equal(await page.evaluate(()=>window.__eventPrint),1);const p=await page.pdf({path:pdfPath,format:"Letter",printBackground:true});assert.equal(p.subarray(0,5).toString(),"%PDF-");printBytes=p.length;}
  assert.deepEqual(live,[]);await context.setOffline(false);
  const readBackup=p=>p.evaluate(d=>import("/workspace/document-store.mjs").then(m=>m.exportDocumentBackup(d)),asOf);
  const draft=JSON.parse(await readBackup(page));assert.equal(draft.documents.length,1);assert.equal(draft.invoices.length,0);
  const advance=draft.documents[0].advancePayment;assert.equal(advance.amount,"150.00");
  await page.reload();await openEditor(page);await openExisting(page,key);
  assert.match(await id("indPaper").textContent(),/Balance after deposit: USD 350\.00/);
  const second=await context.newPage();await observe(second);
  await second.goto(base+"/workspace"+route);await openEditor(second);await openExisting(second,key);
  assert.equal(await id("indIssue",second).isEnabled(),true);
  await id("indIssue").click();await wait(page,"indLibraryStatus","Industry invoice issued");
  await id("indIssue",second).click();await wait(second,"indLibraryStatus","Reopen the current document");
  const snapshot=await readBackup(page),issued=JSON.parse(snapshot),i=issued.invoices[0];
  assert.equal(issued.documents.length,1);assert.equal(issued.invoices.length,1);assert.equal(i.total,"500.00");
  assert.equal(i.events.length,1);assert.equal(i.events[0].id,advance.id);assert.equal(i.events[0].advanceDocumentId,advance.documentId);
  assert.equal(i.events[0].amount,"150.00");assert.equal(issued.documents[0].quoteLifecycle,undefined);
  assert.deepEqual(issued.operations,[]);
  await page.goto(base+"/workspace/invoice-tracker/");await id("search").fill(number);await page.getByRole("button",{name:"View ledger"}).click();
  await wait(page,"detailBalance","USD 350.00");
  await id("eventKind").selectOption("payment");
  await id("eventDate").fill("2026-12-06");await id("amount").fill("150");await id("reference").fill("QA-DEP-78");await id("method").fill("Bank transfer");
  await id("confirmed").check();await id("record").click();await wait(page,"trackerStatus","Possible duplicate canceled");
  assert.equal((await ledger(page))[0].events.length,1);
  assert.equal(dialogText.filter(s=>/Possible duplicate payment/.test(s)).length,1);
  // A separately confirmed actual second payment remains possible after acknowledging #88's warning.
  rejectDuplicate=false;await id("confirmed").check();await id("record").click();await wait(page,"detailBalance","USD 200.00");
  const separate=(await ledger(page))[0];assert.equal(separate.events.length,2);
  assert.equal(separate.events.filter(x=>x.advanceDocumentId===advance.documentId).length,1);
  assert.notEqual(separate.events[1].id,advance.id);

  const clean=await browser.newContext();
  try{
   const restore=await clean.newPage();await observe(restore);await restore.goto(base+"/workspace"+route);
   const results=await restore.evaluate(async({raw,date})=>{
    const m=await import("/workspace/document-store.mjs"),r=await m.previewDocumentImport(raw,date);
    await m.importDocumentBackup(r,date);
    let rejected=false;try{await m.previewDocumentImport(raw,date)}catch(e){rejected=/conflicts/.test(e.message)}
    return {rejected,backup:JSON.parse(await m.exportDocumentBackup(date))};
   },{raw:snapshot,date:asOf});
   assert.equal(results.rejected,true);
   assert.equal(results.backup.invoices.length,1);
   assert.equal(results.backup.invoices[0].events.length,1);
   assert.equal(results.backup.invoices[0].events[0].id,advance.id);
   await restore.goto(base+"/workspace/invoice-tracker/");await id("search",restore).fill(number);
   await restore.getByRole("button",{name:"View ledger"}).click();await wait(restore,"detailBalance","USD 350.00");
  }finally{await clean.close();}
  assert.deepEqual(outside,[]);assert.deepEqual(failures,[]);
  return {id:"R78",publicFiles:files.length,widths:[320,390,1440],gross:"USD 500.00",deposit:"USD 150.00",outstanding:"USD 350.00",docx:word.length,xlsx:sheet.length,letterPdf:printBytes,offlineRequests:0,singleTransaction:true,staleIssueRejected:true,backupRestoreAndRepeatedImportGuard:true,manualCancelAndIndependentSecondPayment:true};
 }finally{await context.close()}
}

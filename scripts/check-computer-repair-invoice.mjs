import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {join} from "node:path";

export async function checkComputerRepairInvoice(browser,base,{artifactDir,pdfPath}={}){
 const context=await browser.newContext({viewport:{width:320,height:740},acceptDownloads:true}),page=await context.newPage();
 const requests=[],external=[],errors=[],route="/invoice/computer-repair/",number="QA-CR-77";
 const id=k=>page.locator("#"+k),field=k=>page.locator('#indFields [data-key="'+k+'"]');
 const row=(i,key)=>page.locator("#indLines .industry-line").nth(i).locator('[data-key="'+key+'"]');
 page.on("pageerror",e=>errors.push(e.message));
 page.on("request",r=>{const u=new URL(r.url());if(u.protocol.startsWith("http")){requests.push(u.href);if(u.origin!==base)external.push(u.href);}});
 await context.addInitScript(()=>{window.__computerRepairPrintCalls=0;window.print=()=>{window.__computerRepairPrintCalls++;}});
 const download=async (button,name)=>{
  const [d]=await Promise.all([page.waitForEvent("download"),button.click()]);assert.equal(await d.failure(),null);
  if(artifactDir&&name)await d.saveAs(join(artifactDir,name));
  return readFile(await d.path());
 };
 const verifyZip=(bytes,tokens)=>{assert.equal(bytes.subarray(0,2).toString(),"PK");for(const token of tokens)assert.ok(bytes.includes(Buffer.from(token)),token);};
 const small=async site=>{
  for(const width of [320,390,1440]){
   await page.setViewportSize({width,height:760});
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),site+" horizontal overflow at "+width);
  }
  await page.setViewportSize({width:320,height:740});
 };
 const ledger=()=>page.evaluate(()=>import("/workspace/tracker-store.mjs").then(m=>m.allInvoices()));
 try{
  const pub=await page.goto(base+route);assert.equal(pub.status(),200);
  assert.equal(await page.locator('meta[name="robots"]').getAttribute("content"),"noindex,nofollow");
  await small("public");
  assert.match(await page.locator("#repair-pickup-example").textContent(),/USD 195\.00/);
  for(const f of ["blank-template.docx","blank-template.xlsx","blank-letter.pdf","blank-a4.pdf","example-completed-repair.docx","example-completed-repair.xlsx"]){
   const d=await download(page.locator('a[download][href="'+route+f+'"]'));
   if(f.endsWith(".pdf"))assert.equal(d.subarray(0,5).toString(),"%PDF-");
   else verifyZip(d,f.startsWith("blank")?["Device alias","Work completed"]:["NOTEBOOK-B07","RO-014","fitted harness","195.00"]);
  }
  await page.getByRole("link",{name:"Open computer repair invoice generator",exact:true}).click();
  assert.equal(new URL(page.url()).pathname,"/workspace"+route);
  assert.equal(await page.locator('meta[name="robots"]').getAttribute("content"),"noindex,nofollow");
  await page.waitForFunction(route=>document.querySelector("#indPath")?.value===route,route);
  for(const [k,v] of Object.entries({indNumber:number,indBusiness:"Synthetic Bench Service",indCustomer:"Synthetic Customer",indDate:"2026-12-07",indTarget:"2026-12-18"}))await id(k).fill(v);
  assert.match(await id("indError").textContent(),/short device alias/i);
  await field("deviceAlias").fill("LAB-077");
  assert.match(await id("indError").textContent(),/work completed/i);
  await field("repairRef").fill("TICKET-R77");
  await field("repairSummary").fill("Fitted the approved harness; charging stayed steady at handoff.");
  const note="Confirmed example coverage: fitted harness and labor, 30 days from pickup.";
  await field("warrantyNote").fill(note);
  assert.match(await id("indError").textContent(),/confirm the agreed/i);
  for(const k of ["indWord","indExcel","indPrint"])assert.equal(await id(k).isEnabled(),false);
  await field("warrantyConfirmed").selectOption("confirmed");
  await field("warrantyNote").fill(note+" Revised.");
  assert.equal(await field("warrantyConfirmed").inputValue(),"");
  assert.match(await id("indError").textContent(),/confirm the agreed/i);
  await field("warrantyNote").fill(note);
  await field("warrantyConfirmed").selectOption("confirmed");
  const items=[["diagnostic","Charging symptom check","1","40"],["part","Approved input harness","1","65"],["labor","Fit and verify under load","2","45"]];
  for(const [i,[category,desc,qty,price]] of items.entries()){
   if(i)await id("indAdd").click();
   await row(i,"category").selectOption(category);
   for(const [k,v] of [["description",desc],["quantity",qty],["price",price],["taxRate","0"]])await row(i,k).fill(v);
  }
  assert.equal(await id("indError").textContent(),"","ordinary edits and field blur must not clear confirmed wording");
  assert.deepEqual(await id("indPaper").locator(".op-total").allTextContents(),["Total: USD 195.00"]);
  assert.match(await id("indPaper").textContent(),/30 days from pickup/);
  assert.ok(!(await id("indPaper").textContent()).includes("Warranty wording confirmation"));
  await small("editor");
  assert.deepEqual(await ledger(),[]);
  requests.length=0;await context.setOffline(true);
  const tokens=["LAB-077","TICKET-R77","Fitted the approved harness","30 days from pickup","Diagnostic fee:","Replacement part:","Repair labor:","USD 195.00","No payment recorded"];
  const word=await download(id("indWord"),number+".docx"),excel=await download(id("indExcel"),number+".xlsx");
  for(const buf of [word,excel])verifyZip(buf,tokens);
  let pdf=0;
  if(pdfPath){
   await id("indPrint").click();
   assert.equal(await page.evaluate(()=>window.__computerRepairPrintCalls),1);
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
  assert.equal(await field("warrantyConfirmed").inputValue(),"confirmed");
  assert.equal(await field("warrantyNote").inputValue(),note);
  assert.equal(await field("deviceAlias").inputValue(),"LAB-077");
  assert.equal(await id("indPaper").locator(".op-total").textContent(),"Total: USD 195.00");
  assert.deepEqual(await ledger(),[]);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
  return {id:"R77",widths:[320,390,1440],amount:"USD 195.00",sixRealPublicDownloads:true,confirmedWarrantyOnly:true,contentEditClearsConfirmation:true,deviceAlias:true,reopenedDraft:true,ledgerEntries:0,offlineRequests:0,docx:word.length,xlsx:excel.length,pdf};
 }finally{await context.close();}
}

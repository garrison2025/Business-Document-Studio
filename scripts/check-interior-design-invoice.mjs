import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {join} from "node:path";

export async function checkInteriorDesignInvoice(browser,base,{artifactDir,pdfPath}={}){
 const route="/invoice/interior-design/",number="QA-ID-80",ctx=await browser.newContext({viewport:{width:360,height:760},acceptDownloads:true}),page=await ctx.newPage();
 const id=k=>page.locator("#"+k),field=k=>id("indFields").locator('[data-key="'+k+'"]');
 const control=(i,k)=>id("indLines").locator(".industry-line").nth(i).locator('[data-key="'+k+'"]');
 const requests=[],errors=[];
 page.on("request",r=>{if(/^https?:/.test(r.url()))requests.push([r.url(),r.method(),r.postData()]);});
 page.on("pageerror",e=>errors.push(e.message));
 await ctx.addInitScript(()=>{window.__p80Print=0;window.print=()=>{window.__p80Print++;};});
 const widths=[360,390,430];
 async function responsive(label){
  for(const width of widths){
   await page.setViewportSize({width,height:760});
   await page.evaluate(()=>document.fonts.ready);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),label+" overflow at "+width);
  }
 }
 async function file(button,name){
  const [download]=await Promise.all([page.waitForEvent("download"),button.click()]);
  assert.equal(await download.failure(),null);
  if(artifactDir&&name)await download.saveAs(join(artifactDir,name));
  return readFile(await download.path());
 }
 function verifyOffice(bytes,...tokens){assert.equal(bytes.subarray(0,2).toString(),"PK");for(const token of tokens)assert.ok(bytes.includes(Buffer.from(token)),token);}
 const documents=()=>page.evaluate(async()=>((await import("/workspace/document-store.mjs")).listDocuments()));
 const invoices=()=>page.evaluate(async()=>((await import("/workspace/tracker-store.mjs")).allInvoices()));
 try{
  const pub=await page.goto(base+route);
  assert.equal(pub.status(),200);
  assert.equal(await page.locator('meta[name="robots"]').getAttribute("content"),"noindex,nofollow");
  assert.match((await pub.allHeaders())["content-security-policy"],/connect-src 'none'/);
  assert.match(await page.locator("h1").textContent(),/Interior Design Invoice Template/);
  assert.match(await page.locator(".sample").textContent(),/USD 800\.00/);
  assert.match(await page.locator(".sample").textContent(),/not a deposit received/);
  await responsive("P80 public");
  for(const name of ["blank-template.docx","blank-template.xlsx","blank-letter.pdf","blank-a4.pdf","example-reading-room.docx","example-reading-room.xlsx"]){
   const bytes=await file(page.locator('a[download][href="'+route+name+'"]'),name);
   if(name.endsWith(".pdf"))assert.equal(bytes.subarray(0,5).toString(),"%PDF-");
   else if(name.startsWith("blank"))verifyOffice(bytes,"Room or space billed","Milestone billed / work delivered");
   else verifyOffice(bytes,"ORCHARD-04","Concept design","LOG-17","800.00");
  }
  await page.getByRole("link",{name:"Open interior design invoice generator",exact:true}).click();
  assert.equal(new URL(page.url()).pathname,"/workspace"+route);
  await page.waitForFunction(route=>document.querySelector("#indPath")?.value===route,route);
  assert.match(await page.locator("h1").textContent(),/Interior Design Invoice Generator/);
  assert.equal(await page.locator('meta[name="robots"]').getAttribute("content"),"noindex,nofollow");
  for(const [path,headline] of [["/invoice/auto-repair/","Industry documents"],[route,"Interior Design Invoice Generator"]]){
   page.once("dialog",d=>d.accept());await id("indPath").selectOption(path);
   assert.equal(await page.locator("h1").textContent(),headline);
   assert.equal(await page.title(),headline+" | Document Studio");
  }
  await page.locator('#indLibrary > summary').press("Enter");
  assert.equal(await id("indLibrary").evaluate(el=>el.open),true);
  for(const [k,v] of Object.entries({indNumber:number,indBusiness:"Example Orchard Room Studio",indCustomer:"Example Project Client",indDate:"2026-12-17",indTarget:"2026-12-31"}))await id(k).fill(v);
  const detail={designProject:"ORCHARD-QA",roomSpace:"Reading room",designPhase:"Concept design",billingMilestone:"Scheme B layout delivered on December 16"};
  for(const [k,v] of Object.entries(detail))await field(k).fill(v);
  for(const [i,[category,description,quantity,price]] of [
   ["stage-fee","Scheme B lighting and layout","1","500"],
   ["purchase-reimbursement","Studio-paid finish samples","1","120"],
   ["design-hours","Additional onsite light check","2","90"]
  ].entries()){
   if(i)await id("indAdd").click();
   await control(i,"category").selectOption(category);
   for(const [k,v] of Object.entries({description,quantity,price,taxRate:"0"}))await control(i,k).fill(v);
  }
  assert.match(await id("indError").textContent(),/receipt or purchase-log reference/);
  assert.equal(await id("indWord").isEnabled(),false);
  await field("purchaseEvidence").fill("Purchase log QA-17");
  assert.equal(await id("indError").textContent(),"");
  assert.equal(await id("indPaper").locator(".op-total").textContent(),"Total: USD 800.00");
  assert.match(await id("indPaper").textContent(),/not money received/);
  await responsive("P80 private");
  assert.deepEqual(await invoices(),[]);
  for(const r of requests)assert.ok(new URL(r[0]).origin===base&&r[1]==="GET"&&r[2]===null,r.join(" "));
  requests.length=0;
  await ctx.setOffline(true);
  const tokens=["ORCHARD-QA","Reading room","Concept design","Scheme B layout delivered","Purchase log QA-17","Design stage fee","Studio-paid purchase reimbursement","Additional design hours","800.00"];
  const word=await file(id("indWord"),number+".docx"),sheet=await file(id("indExcel"),number+".xlsx");
  for(const b of [word,sheet])verifyOffice(b,...tokens);
  assert.ok(sheet.includes(Buffer.from("xl/styles.xml")));
  assert.match(sheet.toString(),/<row r="\d+" ht="\d+" customHeight="1"><c r="A\d+" s="1" t="inlineStr"><is><t xml:space="preserve">Studio-paid purchase reimbursement: Studio-paid finish samples<\/t>/);
  await id("indPrint").click();
  assert.equal(await page.evaluate(()=>window.__p80Print),1);
  let pdf=0;
  if(pdfPath){const bytes=await page.pdf({path:pdfPath,format:"Letter",printBackground:true});assert.equal(bytes.subarray(0,5).toString(),"%PDF-");pdf=bytes.length;}
  assert.deepEqual(requests,[]);await ctx.setOffline(false);
  await id("indSave").press("Enter");
  await id("indLibraryStatus").getByText("Industry document saved.",{exact:true}).waitFor();
  const record=await id("indSaved").inputValue();assert.ok(record);
  assert.equal((await documents()).find(d=>d.id===record).industryInput.fields.purchaseEvidence,"Purchase log QA-17");
  await field("billingMilestone").fill("Revised handoff note; calculations did not change");
  await id("indSave").click();
  await id("indLibraryStatus").getByText("Industry document saved.",{exact:true}).waitFor();
  await id("indHistory").selectOption("0");
  page.once("dialog",d=>d.accept());
  await id("indRestore").press("Enter");
  await id("indLibraryStatus").getByText("Industry revision restored.",{exact:true}).waitFor();
  assert.equal(await field("billingMilestone").inputValue(),detail.billingMilestone);
  assert.equal(await id("indHistory").evaluate(e=>e===document.activeElement),true);
  const restored=(await documents()).find(d=>d.id===record);
  assert.equal(restored.revision,2);assert.equal(restored.status,"draft");
  assert.equal(restored.industryInput.fields.purchaseEvidence,"Purchase log QA-17");
  await page.reload();
  await page.locator('#indLibrary > summary').click();
  await id("indSaved").selectOption(record);
  page.once("dialog",d=>d.accept());
  await id("indOpen").click();
  await id("indLibraryStatus").getByText("Industry document opened.",{exact:true}).waitFor();
  assert.equal(await field("billingMilestone").inputValue(),detail.billingMilestone);
  assert.equal(await id("indPaper").locator(".op-total").textContent(),"Total: USD 800.00");
  assert.deepEqual(await invoices(),[]);assert.deepEqual(errors,[]);
  for(const r of requests)assert.ok(new URL(r[0]).origin===base&&r[1]==="GET"&&r[2]===null,r.join(" "));
  return {id:"R80",total:"USD 800.00",widths,publicDownloads:6,revision:restored.revision,ledgerEntries:0,offlineRequests:0,docx:word.length,xlsx:sheet.length,pdf};
 }finally{await ctx.close();}
}


import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";

export async function checkIndustryWorkOrders(browser,base){
 const context=await browser.newContext({viewport:{width:390,height:844},acceptDownloads:true}),errors=[],external=[];
 const pageIn=async ctx=>{
  const p=await ctx.newPage();p.on("dialog",d=>d.accept());p.on("pageerror",e=>errors.push(String(e)));
  p.on("request",r=>{if(!r.url().startsWith(base+"/")&&!/^(blob|data):/.test(r.url()))external.push(r.url())});
  return p;
 };
 const field=(p,id)=>p.locator("#"+id),status=(p,message)=>field(p,"indLibraryStatus").getByText(message,{exact:true}).waitFor({timeout:11000});
 const fill=async(p,values)=>{for(const [id,value] of Object.entries(values))await field(p,id).fill(value)};
 const act=async(p,id,message)=>{await field(p,id).click();await status(p,message)};
 const reopen=async(p,id)=>{
  if(await field(p,"indLibrary").getAttribute("open")===null)await p.locator("#indLibrary > summary").click();
  await field(p,"indSaved").selectOption(id);await act(p,"indOpen","Industry document opened.");
 };
 const total=p=>p.locator("#indPaper .op-total").textContent();
 const download=async(p,id,want)=>{
  const [f]=await Promise.all([p.waitForEvent("download"),field(p,id).click()]);
  assert.equal(f.suggestedFilename(),want);return readFile(await f.path());
 };
 let restored,existing;
 try{
  const p=await pageIn(context);
  assert.equal((await p.goto(base+"/quote/roofing/")).status(),200);
  await p.getByRole("link",{name:"Open in workspace",exact:true}).click();
  assert.equal(p.url(),base+"/workspace/quote/roofing/");
  await p.locator("#indLibrary > summary").click();
  assert.equal(await field(p,"indWorkPanel").isVisible(),false);
  await fill(p,{indNumber:"Q-G02-QA",indBusiness:"Synthetic roofer",indCustomer:"Fictional customer",indScope:"Fictional roof install",indDiscount:"20"});
  await p.locator('#indFields [data-key="area"]').fill("1000");
  await p.locator('#indFields [data-key="waste"]').fill("10");
  const line=key=>p.locator('#indLines [data-key="'+key+'"]').first();
  await line("category").selectOption("material");await line("description").fill("Synthetic roof materials");await line("source").selectOption("roof-area");await line("price").fill("2");await line("taxRate").fill("10");
  assert.equal(await total(p),"Total: USD 2398.00");
  await act(p,"indSave","Industry document saved.");const qid=await field(p,"indSaved").inputValue();
  for(const state of ["issued","accepted"]){
   await field(p,"indQuoteTarget").selectOption(state);
   await fill(p,{indQuoteBy:"Fictional customer",indQuoteReference:"QA "+state+" evidence"});
   await act(p,"indQuoteConfirm","Quote status recorded: "+state+".");
   assert.equal(await field(p,"indWorkPanel").isVisible(),state==="accepted");
  }
  await p.locator("#indWorkPanel > summary").click();
  await fill(p,{indWorkNumber:"WO-G02-QA",indWorkScope:"Authorized synthetic install",indWorkAssignee:"Fictional technician",indWorkBy:"QA manager",indWorkReference:"Authorized work"});
  await field(p,"indWorkStart").press("Enter");await status(p,"Work order created.");
  assert.equal(await field(p,"indWorkNumber").evaluate(e=>document.activeElement===e),true);
  assert.equal(await field(p,"indConvert").isDisabled(),true);
  const stale=await pageIn(context);await stale.goto(p.url());await reopen(stale,qid);await stale.locator("#indWorkPanel > summary").click();
  const change=async(p,number,price)=>{
   await fill(p,{indWorkNumber:number,indWorkScope:"Additional QA flashing",indWorkDescription:"Synthetic flashing labor",indWorkQty:"2",indWorkRate:price,indWorkTax:"10",indWorkBy:"Fictional customer",indWorkReference:"Approved change QA"});await field(p,"indWorkCategory").selectOption("labor");
  };
  await change(p,"CO-G02-QA","0");await act(p,"indWorkAdd","Additional change requires positive quantity and price");
  await change(p,"CO-G02-QA","20");await act(p,"indWorkAdd","Approved change order recorded.");
  assert.match(await field(p,"indWorkInfo").textContent(),/1 approved changes · USD 2442.00/);
  assert.equal(await total(p),"Total: USD 2398.00");
  await change(stale,"CO-STALE","20");await act(stale,"indWorkAdd","Work order changed in another tab. Reopen it.");await stale.close();
  await change(p,"co-g02-qa","20");await act(p,"indWorkAdd","Change order identity already exists");
  const docx=await download(p,"indWorkExport","WO-G02-QA.docx");for(const t of ["Q-G02-QA","2398.00","2442.00","Synthetic flashing labor","1100"])assert.ok(docx.includes(t),t);
  await field(p,"indWorkChangeId").selectOption({label:"CO-G02-QA"});
  assert.ok((await download(p,"indWorkChangeExport","CO-G02-QA.docx")).includes("Approved change QA"));
  await fill(p,{indWorkBy:"QA manager",indWorkReference:"Completed synthetic work"});
  await field(p,"indWorkComplete").press("Enter");await status(p,"Work completion recorded.");
  assert.equal(await field(p,"indWorkInvoice").evaluate(e=>document.activeElement===e),true);
  await field(p,"indWorkInvoice").press("Enter");await status(p,"Work-linked industry invoice draft created.");
  const iid=await field(p,"indSaved").inputValue();
  assert.equal(await field(p,"indPath").inputValue(),"/invoice/roofing/");
  assert.equal(await field(p,"indNumber").inputValue(),"");
  assert.equal(await field(p,"indNumber").evaluate(e=>document.activeElement===e),true);
  assert.equal(await field(p,"indIssue").isDisabled(),true);
  assert.equal(await field(p,"indScope").isDisabled(),true);
  assert.equal(await line("price").isDisabled(),true);
  const correctDate=await field(p,"indDate").inputValue();
  await field(p,"indDate").fill("2000-01-01");await act(p,"indSave","The invoice date cannot precede work completion.");
  await field(p,"indDate").fill(correctDate);await field(p,"indNumber").fill("I-G02-QA");await act(p,"indSave","Industry document saved.");
  assert.equal(await total(p),"Total: USD 2442.00");
  await p.goto(base+"/workspace/");await p.locator("#documentPanel > summary").click();
  const backup=await download(p,"exportDocumentBackup","document-library-backup.json"),records=JSON.parse(backup);
  assert.equal(records.documents.length,2);assert.deepEqual(records.invoices,[]);
  const q=records.documents.find(x=>x.id===qid),i=records.documents.find(x=>x.id===iid);
  assert.equal(q.quoteLifecycle.state,"accepted");assert.equal(q.workOrder.invoiceId,i.id);
  assert.equal(i.workOrderId,q.workOrder.id);assert.equal(i.sourceDocumentId,q.id);assert.equal(i.sourceRevision,q.revision);
  assert.equal(i.document.lines[0].quantity,"1100");assert.equal(i.industryInput.lines[0].source,"roof-area");
  restored=await browser.newContext({viewport:{width:1440,height:1000},acceptDownloads:true});
  const rp=await pageIn(restored);await rp.goto(base+"/workspace/");await rp.locator("#documentPanel > summary").click();
  await field(rp,"documentBackupFile").setInputFiles({name:"work-order-qa.json",mimeType:"application/json",buffer:backup});
  await field(rp,"backupImportStatus").getByText(/Backup imported: 2 documents, 0 tracker invoices/).waitFor();
  await rp.goto(base+"/workspace/invoice/roofing/");await reopen(rp,iid);
  assert.equal(await total(rp),"Total: USD 2442.00");
  await act(rp,"indIssue","Industry invoice issued and added to tracker.");
  await rp.goto(base+"/workspace/");await rp.locator("#documentPanel > summary").click();
  const after=JSON.parse(await download(rp,"exportDocumentBackup","document-library-backup.json"));
  assert.deepEqual(after.invoices.map(x=>[x.sourceDocumentId,x.total,x.events.length]),[[iid,"2442.00",0]]);
  assert.deepEqual(after.documents.find(x=>x.id===qid),q);
  // Starting work after either a direct draft or issued linked invoice conflicts with the existing workflow.
  existing=await browser.newContext({viewport:{width:390,height:844},acceptDownloads:true});
  const ep=await pageIn(existing);
  for(const [suffix,issued] of [["DRAFT",false],["ISSUED",true]]){
   await ep.goto(base+"/workspace/quote/roofing/");await ep.locator("#indLibrary > summary").click();
   await fill(ep,{indNumber:"Q-EXISTING-"+suffix,indBusiness:"Synthetic roof company",indCustomer:"Fictional customer",indScope:"QA direct conversion"});
   await ep.locator('#indLines [data-key="price"]').fill("10");
   await act(ep,"indSave","Industry document saved.");const existingQuoteId=await field(ep,"indSaved").inputValue();
   for(const state of ["issued","accepted"]){
    await field(ep,"indQuoteTarget").selectOption(state);await fill(ep,{indQuoteBy:"Fictional customer",indQuoteReference:"QA existing invoice "+state});
    await act(ep,"indQuoteConfirm","Quote status recorded: "+state+".");
   }
   await act(ep,"indConvert","Linked industry draft created.");
   if(issued){await field(ep,"indNumber").fill("I-EXISTING-QA");await act(ep,"indSave","Industry document saved.");await act(ep,"indIssue","Industry invoice issued and added to tracker.")}
   await reopen(ep,existingQuoteId);await ep.locator("#indWorkPanel > summary").click();
   await fill(ep,{indWorkNumber:"WO-EXISTING-"+suffix,indWorkScope:"Attempted duplicate workflow",indWorkAssignee:"Fictional technician",indWorkBy:"QA manager",indWorkReference:"Fixture approval"});
   await act(ep,"indWorkStart","A linked invoice already exists.");
  }
  await ep.goto(base+"/workspace/");await ep.locator("#documentPanel > summary").click();
  const conflicts=JSON.parse(await download(ep,"exportDocumentBackup","document-library-backup.json"));
  assert.equal(conflicts.documents.length,4);
  assert.ok(conflicts.documents.every(x=>!x.workOrder&&!x.workOrderId));
  assert.deepEqual(conflicts.invoices.map(x=>[x.number,x.total,x.events.length]),[["I-EXISTING-QA","10.00",0]]);
  assert.deepEqual({errors,external},{errors:[],external:[]});
 }finally{await existing?.close();await restored?.close();await context.close()}
}

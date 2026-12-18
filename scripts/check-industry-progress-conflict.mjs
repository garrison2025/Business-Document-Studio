import assert from "node:assert/strict";

export async function checkIndustryProgressConflict(browser,base){
 const context=await browser.newContext({viewport:{width:390,height:760}});
 const route=base+"/workspace/invoice/construction/";
 const status=(page,message)=>page.locator("#indLibraryStatus").getByText(message,{exact:true}).waitFor({timeout:11000});
 const field=(page,name)=>page.locator('#indProgress [data-key="'+name+'"]');
 const confirm=async(page,selector,message)=>{
  const notice=page.waitForEvent("dialog"),click=page.click(selector),decision=await notice;
  assert.match(decision.message(),message);await decision.accept();await click;
 };
 const snapshot=page=>page.evaluate(async()=>{
  const now=new Date(),date=[now.getFullYear(),now.getMonth()+1,now.getDate()].map(x=>String(x).padStart(2,"0")).join("-");
  return (await import("/workspace/document-store.mjs")).exportDocumentBackup(date);
 });
 try{
  const writer=await context.newPage(),stale=await context.newPage();
  for(const page of [writer,stale]){
   assert.equal((await page.goto(route)).status(),200);
   await page.click("#indLibrary > summary");
  }
  for(const [selector,value] of [["#indNumber","QA-G09-P1"],["#indBusiness","Synthetic builder"],["#indCustomer","Synthetic buyer"],
   ["#indScope","Synthetic progress billing"],['#indLines [data-key="description"]',"Synthetic work"],['#indFields [data-key="contract"]',"QA-G09-CONTRACT"]])
    await writer.fill(selector,value);
  await writer.selectOption("#indMode","progress");
  for(const [name,value] of [["contract","12000"],["completion_percent","25"],["retainage_percent","5"]])
   await field(writer,name).fill(value);
  await writer.click("#indSave");await status(writer,"Industry document saved.");
  await confirm(writer,"#indIssue",/actually been issued/);await status(writer,"Industry invoice issued and added to tracker.");
  await confirm(writer,"#indNextPeriod",/next billing period/);await status(writer,"Next billing period draft created.");
  await writer.fill("#indNumber","QA-G09-P2");await field(writer,"completion_percent").fill("65");await writer.fill("#indNotes","Earlier saved draft");
  await writer.click("#indSave");await status(writer,"Industry document saved.");
  const selected=await writer.inputValue("#indSaved");
  const reopen=async()=>{
   // Opening the details reloads the list without changing the editor.
   await stale.reload();await stale.click("#indLibrary > summary");
   await stale.selectOption("#indSaved",selected);await confirm(stale,"#indOpen",/Replace current editor/);
   await status(stale,"Industry document opened.");
  };
  await reopen();assert.equal(await stale.inputValue("#indNotes"),"Earlier saved draft");
  const notice=stale.waitForEvent("dialog");
  await stale.locator("#indIssue").evaluate(button=>{setTimeout(()=>button.click(),0)});
  const staleConfirmation=await notice;
  assert.match(staleConfirmation.message(),/actually been issued/);
  await writer.fill("#indNotes","Newer draft approved for review");await writer.click("#indSave");await status(writer,"Industry document saved.");
  const before=await snapshot(writer);
  const saved=JSON.parse(before);
  assert.equal(saved.invoices.length,1);
  assert.equal(saved.documents.find(x=>x.id===selected).industryInput.notes,"Newer draft approved for review");
  await staleConfirmation.accept();
  await status(stale,"This industry invoice changed in another tab. Reopen the current document before issuing.");
  assert.equal(await stale.inputValue("#indNotes"),"Earlier saved draft");
  assert.equal(await snapshot(writer),before);
  await reopen();assert.equal(await stale.inputValue("#indNotes"),"Newer draft approved for review");
  await confirm(stale,"#indIssue",/actually been issued/);await status(stale,"Industry invoice issued and added to tracker.");
  const after=JSON.parse(await snapshot(stale));
  assert.equal(after.documents.length,2);
  assert.deepEqual(after.invoices.map(x=>[x.number,x.total,x.events.length]).sort(),[["QA-G09-P1","2850.00",0],["QA-G09-P2","4560.00",0]]);
  assert.deepEqual(after.invoices.find(x=>x.number==="QA-G09-P1"),saved.invoices[0]);
 }finally{await context.close();}
}

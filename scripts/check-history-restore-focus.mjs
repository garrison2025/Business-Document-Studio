import assert from "node:assert/strict";

export async function checkHistoryRestoreFocus(browser,base){
 const cases=[
  {route:"/workspace/invoice-generator/",panel:"documentPanel",number:"number",business:"business",customer:"customer",notes:"notes",price:'#items [data-key="price"]',description:'#items [data-key="description"]',save:"saveDocument",status:"documentStatus",saved:"savedDocument",history:"historyVersion",restore:"restoreRevision",savedText:"Document saved on this device.",restoredText:"Historical version restored as revision 2."},
  {route:"/workspace/invoice/hvac/",panel:"indLibrary",number:"indNumber",business:"indBusiness",customer:"indCustomer",notes:"indNotes",price:'#indLines [data-key="price"]',description:'#indLines [data-key="description"]',save:"indSave",status:"indLibraryStatus",saved:"indSaved",history:"indHistory",restore:"indRestore",savedText:"Industry document saved.",restoredText:"Industry revision restored."}
 ];
 for(const width of [320,390])for(const f of cases){
  const context=await browser.newContext({viewport:{width,height:844}}),page=await context.newPage();
  const byId=id=>page.locator("#"+id);
  const live=text=>byId(f.status).getByText(text,{exact:true}).waitFor();
  const stored=()=>page.evaluate(()=>import("/workspace/document-store.mjs").then(m=>m.listDocuments()));
  const ledger=()=>page.evaluate(()=>import("/workspace/tracker-store.mjs").then(m=>m.allInvoices()));
  const focused=id=>page.waitForFunction(id=>document.activeElement?.id===id,id);
  try{
   assert.equal((await page.goto(base+f.route)).status(),200);
   const initialOption=await byId(f.saved).locator("option").first().elementHandle();
   assert.ok(initialOption,f.route+" has an initial library option");
   await byId(f.panel).locator(":scope > summary").click();
   // The disclosure starts an async refresh that can temporarily disable the editor.
   await page.waitForFunction(({option,save})=>!option.isConnected&&!document.getElementById(save).disabled,{option:initialOption,save:f.save});
   await initialOption.dispose();
   for(const [id,value] of [[f.number,"SYNTHQA-HISTORY"],[f.business,"Synthetic Business"],[f.customer,"Synthetic Client"],[f.notes,"Original revision notes"]])await byId(id).fill(value);
   await page.locator(f.description).first().fill("Synthetic service");
   const price=page.locator(f.price).first(),button=byId(f.restore);
   await price.fill("31.25");
   assert.equal(await byId(f.notes).inputValue(),"Original revision notes",f.route+" at "+width+"px before the first save");
   await byId(f.save).click();await live(f.savedText);
   const first=await stored();
   assert.equal(first.length,1);
   assert.equal(first[0].industryInput?.notes??first[0].document.notes,"Original revision notes",f.route+" at "+width+"px saved revision 0");
   await byId(f.notes).fill("Later revision notes");await price.fill("62.50");await byId(f.save).click();await live(f.savedText);
   const identity=await byId(f.saved).inputValue(),before=await stored();
   assert.ok(identity);assert.equal(before.length,1);assert.equal(before[0].id,identity);assert.equal(before[0].revision,1);
   await byId(f.history).selectOption("0");
   await page.evaluate(()=>document.fonts.ready);
   const overflow=()=>page.evaluate(()=>Math.max(0,document.documentElement.scrollWidth-innerWidth));
   const beforeOverflow=await overflow();
   const confirmRestore=async accept=>{
    await button.focus();await focused(f.restore);
    const confirmation=page.waitForEvent("dialog"),activation=page.keyboard.press("Enter");
    const dialog=await confirmation;assert.match(dialog.message(),/restore.*revision/i);
    if(accept)await dialog.accept();else await dialog.dismiss();
    await activation;
   };
   await confirmRestore(false);await focused(f.restore);
   assert.equal(await byId(f.history).inputValue(),"0");
   assert.equal(await byId(f.notes).inputValue(),"Later revision notes");
   assert.equal(await price.inputValue(),"62.50");assert.deepEqual(await stored(),before);
   await confirmRestore(true);await live(f.restoredText);await focused(f.history);
   assert.equal(await byId(f.notes).inputValue(),"Original revision notes");
   assert.equal(await price.inputValue(),"31.25");
   const after=await stored();assert.equal(after.length,1);assert.equal(after[0].id,identity);
   assert.equal(after[0].revision,2);assert.equal(after[0].status,"draft");
   const history=after[0].industryHistory??after[0].history;
   assert.deepEqual(history.map(h=>h.revision).sort(),[0,1]);
   assert.deepEqual(await ledger(),[]);
   assert.ok(await overflow()<=beforeOverflow, f.route+" history restore must not add horizontal overflow at "+width+"px");
   const industry=f.route.includes("/hvac/");
   const auto=byId(industry?"indAutoSave":"autoSave"),notice=byId(industry?"indAutoStatus":"autoSaveStatus");
   await auto.check();
   await byId(f.notes).fill("Temporary edit");
   assert.equal(await notice.textContent(),"Unsaved changes; automatic save pending.");
   await byId(f.notes).fill("Original revision notes");
   assert.equal(await notice.textContent(),industry?"Automatic saving enabled for this draft.":"Automatic saving enabled for this open draft.");
   assert.deepEqual(await stored(),after);
   if(industry){
    await byId(f.notes).fill("Automatic status check");
    await page.waitForFunction(()=>document.getElementById("indAutoStatus").textContent==="Automatically saved revision 3.");
    await byId(f.history).selectOption("2");
    await confirmRestore(true);
    await page.waitForFunction(()=>document.getElementById("indAutoStatus").textContent==="Automatic saving enabled for this draft.");
    assert.equal(await byId("indAutoSave").isChecked(),true);
    assert.equal((await stored())[0].revision,4);
    assert.equal(await byId(f.notes).inputValue(),"Original revision notes");
    await byId(f.notes).fill("Manual status check");
    assert.equal(await byId("indAutoStatus").textContent(),"Unsaved changes; automatic save pending.");
    await byId(f.save).click();
    await page.waitForFunction(()=>document.getElementById("indAutoStatus").textContent==="Automatic saving enabled for this draft.");
    assert.equal((await stored())[0].revision,5);
    await byId(f.notes).fill("Automatic saving still works");
    await page.waitForFunction(()=>document.getElementById("indAutoStatus").textContent==="Automatically saved revision 6.");
    assert.equal((await stored())[0].revision,6);
   }
  }finally{await context.close();}
 }
}

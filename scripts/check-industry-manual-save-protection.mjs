import assert from "node:assert/strict";
import {reloadAndKeepEdits} from "./check-manual-save-protection.mjs";
import {newIndustry} from "../src/core/industry-workflow.mjs";
import {makeDocumentBackup} from "../src/core/document-backup.mjs";

export async function checkIndustryManualSaveProtection(browser,base){
 const ctx=await browser.newContext({viewport:{width:390,height:844}}),requests=[],errors=[];
 const tab=await ctx.newPage(),at=id=>tab.locator("#"+id),route=base+"/workspace/invoice/hvac/";
 tab.on("request",r=>{if(new URL(r.url()).origin!==base||r.method()!=="GET"||r.postData()||/SYNTHQA-V14-INDUSTRY/i.test(r.url()))requests.push(r.url())});
 tab.on("pageerror",e=>errors.push(e.message));
 const records=()=>tab.evaluate(async()=>await (await import("/workspace/document-store.mjs")).listDocuments());
 const isGuarded=()=>tab.evaluate(()=>!dispatchEvent(new Event("beforeunload",{cancelable:true})));
 const savedNotice=()=>at("indLibraryStatus").getByText("Industry document saved.",{exact:true}).waitFor();
 try{
  await tab.goto(route);
  await at("indLibrary").locator("summary").first().click();
  for(const [id,value] of [["indBusiness","Synthetic HVAC contractor"],["indCustomer","Synthetic recipient"],["indNumber","SYNTHQA-V14-INDUSTRY-MANUAL"],["indNotes","Uncommitted first draft"]])await at(id).fill(value);
  await tab.locator('#indFields [data-key="serial"]').fill("SYNTHQA-V14-INDUSTRY-SERIAL");
  await tab.locator('#indLines [data-key="price"]').first().fill("59.50");
  assert.equal(await at("indAutoSave").isChecked(),false);
  assert.deepEqual(await records(),[]);
  // First write: no active record yet, so the previous auto-save guard cannot help.
  await tab.evaluate(()=>{
   const proto=IDBObjectStore.prototype,original=proto.add;
   proto.add=function(){
    if(this.name==="documents"){proto.add=original;throw new DOMException("Synthetic industry quota","QuotaExceededError")}
    return original.apply(this,arguments);
   };
  });
  await at("indSave").click();
  const full=at("indLibraryStatus").getByText(/browser storage is full/i);await full.waitFor();
  assert.match(await full.textContent(),/not saved.*keep this tab open.*download a copy/i);
  assert.deepEqual(await records(),[]);
  await reloadAndKeepEdits(tab);
  assert.equal(await at("indNotes").inputValue(),"Uncommitted first draft");
  assert.deepEqual(await records(),[]);

  await at("indSave").click();await savedNotice();
  const [first]=await records();assert.equal(first.revision,0);
  assert.equal(first.industryInput.notes,"Uncommitted first draft");
  assert.equal(await at("indSaved").inputValue(),first.id);
  assert.equal(await isGuarded(),false);

  // Storage disabled on an existing draft: no stale/partially committed revision.
  await at("indNotes").fill("Unsaved revised scope notes");
  await tab.evaluate(()=>{
   const proto=IDBFactory.prototype,original=proto.open;
   proto.open=function(name){
    if(name==="bds-private-tracker"){proto.open=original;throw new DOMException("Synthetic industry storage block","SecurityError")}
    return original.apply(this,arguments);
   };
  });
  await at("indSave").click();
  const blocked=at("indLibraryStatus").getByText(/browser blocks local storage/i);await blocked.waitFor();
  assert.match(await blocked.textContent(),/not saved.*keep this tab open.*download a copy/i);
  assert.deepEqual(await records(),[first]);
  tab.once("dialog",d=>d.dismiss());await at("indNew").click();
  assert.equal(await at("indNotes").inputValue(),"Unsaved revised scope notes");
  await reloadAndKeepEdits(tab);
  assert.equal(await at("indNotes").inputValue(),"Unsaved revised scope notes");
  assert.deepEqual(await records(),[first]);

  await at("indSave").click();await savedNotice();
  const [next]=await records();assert.equal(next.id,first.id);assert.equal(next.revision,1);
  assert.equal(next.industryInput.notes,"Unsaved revised scope notes");
  assert.equal(next.industryInput.fields.serial,first.industryInput.fields.serial);
  assert.equal(await isGuarded(),false,"successful manual recovery clears the warning");
  await tab.reload();
  await at("indLibrary").locator("summary").first().click();
  await at("indSaved").selectOption(first.id);
  tab.once("dialog",d=>d.accept());await at("indOpen").click();
  await at("indLibraryStatus").getByText("Industry document opened.",{exact:true}).waitFor();
  assert.equal(await at("indNotes").inputValue(),"Unsaved revised scope notes");
  assert.deepEqual(await records(),[next]);
  assert.deepEqual({errors,requests},{errors:[],requests:[]});
  console.log("Industry manual save: first-write quota or saved-draft storage block preserve editor text through a canceled reload; retry saves the expected revision and clears the warning.");
 }finally{await ctx.close()}
 await checkCateringGuestCount(browser,base);
 await checkIndustryPassiveLibraryRefresh(browser,base);
}

export async function checkCateringGuestCount(browser,base){
 const ctx=await browser.newContext({viewport:{width:390,height:844},acceptDownloads:true});
 const tab=await ctx.newPage(),at=id=>tab.locator("#"+id),guest=tab.locator('#indFields [data-key="guests"]');
 const total=n=>at("indPaper").locator(".op-total").getByText("Total: USD "+n,{exact:true}).waitFor();
 const libraryStatus=text=>at("indLibraryStatus").getByText(text,{exact:true}).waitFor();
 const records=()=>tab.evaluate(async()=>await (await import("/workspace/document-store.mjs")).listDocuments());
 const mistake="Enter a whole number for Guest count.",day="2026-12-19",valid="2026-12-24";
 const errors=[],outside=[];
 tab.on("request",r=>{if(new URL(r.url()).origin!==base||r.method()!=="GET"||r.postData())outside.push(r.url())});
 tab.on("pageerror",e=>errors.push(e.message));
 try{
  assert.equal((await tab.goto(base+"/workspace/quote/catering/")).status(),200);
  await at("indLibrary").locator(":scope > summary").click();
  for(const [id,value] of [["indNumber","SYNTH-R60-NEW"],["indBusiness","Synthetic caterer"],["indCustomer","Synthetic organizer"],["indDate",day],["indTarget",valid],["indScope","Proposed catering service"]])await at(id).fill(value);
  const line=(i,key)=>tab.locator("#indLines .industry-line").nth(i).locator('[data-key="'+key+'"]');
  await line(0,"price").fill("15");await guest.fill("20");await line(0,"source").selectOption("profile");
  for(const [i,kind,price] of [[1,"delivery","30"],[2,"equipment","50"]]){
   await at("indAdd").click();await line(i,"category").selectOption(kind);await line(i,"price").fill(price);
  }
  await total("380.00");
  await guest.fill("20.5");
  assert.equal(await guest.getAttribute("aria-invalid"),"true");
  assert.equal(await guest.getAttribute("aria-describedby"),"indGuestCountHint");
  assert.equal(await at("indError").textContent(),mistake);
  assert.equal(await at("indPaper").locator(".op-total").count(),0);
  for(const id of ["indWord","indExcel","indPrint"])assert.equal(await at(id).isDisabled(),true);
  await at("indSave").click();await libraryStatus(mistake);assert.deepEqual(await records(),[]);
  await guest.fill("20");await total("380.00");
  assert.equal(await guest.getAttribute("aria-invalid"),null);
  await at("indSave").click();await libraryStatus("Industry document saved.");
  const normal=await records();assert.equal(normal.length,1);
  await at("indAutoSave").check();await guest.fill("20.5");
  await at("indAutoStatus").getByText("Automatic save paused: correct invalid fields.",{exact:true}).waitFor();
  assert.deepEqual(await records(),normal);
  await guest.fill("20");await total("380.00");
  assert.equal(await at("indAutoStatus").textContent(),"Automatic saving enabled for this draft.");
  assert.deepEqual(await records(),normal);
  await at("indAutoSave").uncheck();

  // The previous product accepted 20.5. Keep an existing, exact V4 record readable/exportable.
  const legacy=newIndustry({path:"/quote/catering/",mode:"items",inclusive:false,number:"SYNTH-R60-LEGACY",business:"Synthetic caterer",customer:"Synthetic organizer",date:day,target:valid,currency:"USD",scope:"Older synthetic quote",notes:"Original evidence",discount:"0",progressTax:"0",fields:{guests:"20.5"},progress:{},
   lines:[{category:"meal",description:"Meals",quantity:"1",price:"15",taxRate:"0",source:"profile"},{category:"delivery",description:"Delivery",quantity:"1",price:"30",taxRate:"0",source:"manual"},{category:"equipment",description:"Equipment hire",quantity:"1",price:"50",taxRate:"0",source:"manual"}]},"SYNTH-R60-LEGACY");
  const raw=makeDocumentBackup([legacy],[],day,[],{library:[],quickDraft:null,settings:{theme:"light"}});
  assert.equal(JSON.parse(raw).schemaVersion,4);
  await tab.evaluate(async({raw,day})=>{const db=await import("/workspace/document-store.mjs");const reviewed=await db.previewDocumentImport(raw,day);await db.importDocumentBackup(reviewed,day);},{raw,day});
  const restored=await records();assert.deepEqual(restored.find(d=>d.id===legacy.id),legacy);
  await tab.reload();await at("indLibrary").locator(":scope > summary").click();
  await at("indSaved").selectOption(legacy.id);
  tab.once("dialog",d=>d.accept());await at("indOpen").click();await libraryStatus("Industry document opened.");
  await total("387.50");assert.equal(await guest.inputValue(),"20.5");
  assert.equal(await guest.getAttribute("aria-invalid"),null);
  assert.match(await at("indGuestCountHint").textContent(),/original values are retained/);
  assert.ok(await at("indCopy").isDisabled());assert.ok(await at("indConvert").isDisabled());
  for(const [id,ext] of [["indWord","docx"],["indExcel","xlsx"]]){
    const [file]=await Promise.all([tab.waitForEvent("download"),at(id).click()]);
    assert.equal(file.suggestedFilename(),"SYNTH-R60-LEGACY."+ext);
  }
  assert.deepEqual(await records(),restored);
  assert.deepEqual(await tab.evaluate(async()=>await (await import("/workspace/tracker-store.mjs")).allInvoices()),[]);
  assert.deepEqual({errors,outside},{errors:[],outside:[]});
  console.log("Catering headcount: new 20.5 blocks preview, exports and manual or automatic save; an unchanged V4 legacy quote retains 20.5 and $387.50 in its original exports.");
 }finally{await ctx.close()}
}

export async function checkIndustryPassiveLibraryRefresh(browser,base){
 const context=await browser.newContext({viewport:{width:390,height:844}}),page=await context.newPage(),errors=[],outside=[];
 const at=id=>page.locator("#"+id),summary=at("indLibrary").locator(":scope > summary");
 const records=()=>page.evaluate(async()=>await (await import("/workspace/document-store.mjs")).listDocuments());
 const libraryStatus=text=>at("indLibraryStatus").getByText(text,{exact:true}).waitFor();
 const assertTotal=()=>at("indPaper").locator(".op-total").getByText("Total: USD 250.00",{exact:true}).waitFor();
 page.on("request",r=>{if(new URL(r.url()).origin!==base||r.method()!=="GET"||r.postData())outside.push(r.url())});
 page.on("pageerror",e=>errors.push(e.message));
 // Hold the application callback for one real read-only transaction after IndexedDB
 // has read its snapshot. Other operations still use real, independent transactions.
 await context.addInitScript(()=>{
  const proto=IDBDatabase.prototype,original=proto.transaction;
  const completion=Object.getOwnPropertyDescriptor(IDBTransaction.prototype,"oncomplete");
  const control=window.__qaIndustryLibraryRead={next:"normal",held:false,release:null};
  proto.transaction=function(names,mode,...options){
   if(mode!=="readonly"||Array.from(typeof names==="string"?[names]:names).join(",")!=="documents"||control.next==="normal")
    return original.call(this,names,mode,...options);
   const intent=control.next;control.next="normal";
   if(intent==="reject")throw new DOMException("Fictional library read rejected","SecurityError");
   const transaction=original.call(this,names,mode,...options);
   Object.defineProperty(transaction,"oncomplete",{set(fn){completion.set.call(transaction,function(event){
    control.held=true;control.release=()=>{control.held=false;fn.call(transaction,event);};
   })},get(){return completion.get.call(transaction)}});
   return transaction;
  };
 });
 try{
  assert.equal((await page.goto(base+"/workspace/quote/electrical/")).status(),200);
  const originalNotes="Original field notes",newNotes=originalNotes+" plus new observations";
  for(const [id,value] of [["indBusiness","Fictional electrical contractor"],["indCustomer","Fictional panel client"],["indNumber","SYNTH-LIBRARY-01"],["indScope","Proposed switch inspection; excludes replacement."],["indNotes",originalNotes]])await at(id).fill(value);
  await page.locator('#indLines [data-key="quantity"]').first().fill("2");
  await page.locator('#indLines [data-key="price"]').first().fill("125");
  await assertTotal();
  await summary.click();
  await at("indSave").click();await libraryStatus("Industry document saved.");
  const [first]=await records();assert.equal(first.revision,0);assert.equal(first.industryInput.notes,originalNotes);
  await at("indAutoSave").check();
  await summary.click();await page.waitForFunction(()=>!document.querySelector("#indLibrary").open);
  await page.evaluate(()=>{window.__qaIndustryLibraryRead.next="hold"});
  await summary.click();await page.waitForFunction(()=>window.__qaIndustryLibraryRead.held);
  await at("indNotes").focus();
  assert.equal(await at("indNotes").isEnabled(),true,"opening the list must not disable typing");
  assert.equal(await at("indSave").isEnabled(),true,"opening the list must not lock Save");
  assert.equal(await page.evaluate(()=>document.activeElement.id),"indNotes");
  await page.keyboard.press("End");await page.keyboard.type(" plus new observations");
  assert.equal(await at("indNotes").inputValue(),newNotes);
  await at("indAutoStatus").getByText("Automatically saved revision 1.",{exact:true}).waitFor();
  assert.equal(await page.evaluate(()=>window.__qaIndustryLibraryRead.held),true,"autosave finishes before the read releases");
  const [auto]=await records();assert.equal(auto.id,first.id);assert.equal(auto.revision,1);assert.equal(auto.industryInput.notes,newNotes);
  await at("indNumber").fill("SYNTH-LIBRARY-02");
  await at("indSave").click();await libraryStatus("Industry document saved.");
  await page.locator("#indSaved option").filter({hasText:"SYNTH-LIBRARY-02"}).waitFor({state:"attached"});
  await page.evaluate(()=>window.__qaIndustryLibraryRead.release());
  await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  assert.match(await at("indSaved").textContent(),/SYNTH-LIBRARY-02/);
  assert.doesNotMatch(await at("indSaved").textContent(),/SYNTH-LIBRARY-01/,"a late old read must not replace the new list");
  const [saved]=await records();assert.equal(saved.id,first.id);assert.equal(saved.revision,2);assert.equal(saved.industryInput.notes,newNotes);
  await at("indAutoSave").uncheck();
  await summary.click();await page.waitForFunction(()=>!document.querySelector("#indLibrary").open);
  await page.evaluate(()=>{window.__qaIndustryLibraryRead.next="reject"});
  await summary.click();await libraryStatus("Saved industry documents could not load: Fictional library read rejected");
  assert.equal(await at("indNotes").isEnabled(),true);
  assert.equal(await at("indSaved").inputValue(),first.id);
  assert.deepEqual(await records(),[saved]);

  // A successful passive read completes first; the existing explicit actions
  // still use their confirmations and deliberately replace/restore only then.
  await summary.click();await page.waitForFunction(()=>!document.querySelector("#indLibrary").open);
  await page.evaluate(()=>{window.__qaIndustryLibraryRead.next="hold"});
  await summary.click();await page.waitForFunction(()=>window.__qaIndustryLibraryRead.held);
  await page.evaluate(()=>window.__qaIndustryLibraryRead.release());
  await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  await at("indNotes").fill("Uncommitted explicit-open test");
  page.once("dialog",d=>{assert.match(d.message(),/replace current editor/i);return d.dismiss()});
  await at("indOpen").click();
  await at("indOpen").waitFor({state:"visible"});
  assert.equal(await at("indNotes").inputValue(),"Uncommitted explicit-open test");
  assert.deepEqual(await records(),[saved]);
  page.once("dialog",d=>{assert.match(d.message(),/replace current editor/i);return d.accept()});
  await at("indOpen").click();await libraryStatus("Industry document opened.");
  assert.equal(await at("indNotes").inputValue(),newNotes);
  assert.deepEqual(await records(),[saved]);
  await at("indHistory").selectOption("0");
  page.once("dialog",d=>{assert.match(d.message(),/restore.*revision/i);return d.accept()});
  await at("indRestore").click();await libraryStatus("Industry revision restored.");
  const [restored]=await records();assert.equal(restored.id,first.id);assert.equal(restored.revision,3);
  assert.equal(restored.status,"draft");assert.equal(restored.industryInput.notes,originalNotes);
  assert.equal(await at("indNotes").inputValue(),originalNotes);await assertTotal();
  // Interrupt a pending autosave with an explicit Open whose read fails.
  // Only the unchanged active identity may receive the pending revision.
  await at("indAutoSave").check();
  await at("indNotes").fill("Keep this edit through a failed open");
  assert.equal(await at("indAutoStatus").textContent(),"Unsaved changes; automatic save pending.");
  await page.evaluate(()=>{window.__qaIndustryLibraryRead.next="reject"});
  page.once("dialog",d=>d.accept());
  await at("indOpen").click();
  await libraryStatus("Could not open document: Fictional library read rejected");
  await at("indAutoStatus").getByText("Automatically saved revision 4.",{exact:true}).waitFor({timeout:8000});
  const recovered=await records();
  assert.equal(recovered.length,1);
  assert.equal(recovered[0].id,restored.id);
  assert.equal(recovered[0].revision,4);
  assert.equal(recovered[0].industryInput.notes,"Keep this edit through a failed open");
  assert.equal(await at("indNotes").inputValue(),recovered[0].industryInput.notes);
  await assertTotal();
  assert.deepEqual(await page.evaluate(async()=>await (await import("/workspace/tracker-store.mjs")).allInvoices()),[]);
  assert.deepEqual({errors,outside},{errors:[],outside:[]});
  console.log("Industry library: typing and autosave stay available during a read; stale or rejected reads preserve the draft/list, and explicit open/restore still require confirmation.");
 }finally{await context.close()}
}

import assert from "node:assert/strict";
import {reloadAndKeepEdits} from "./check-manual-save-protection.mjs";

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
}

// Synthetic local browser-storage failures; never fill a real disk or read user records.
import assert from "node:assert/strict";

const textOld="Saved local notes before a manual retry";
const textNew="Unsaved wording from synthetic manual save";
async function fillDraft(tab,number){
 for(const [id,value] of [["business","Synthetic issuer"],["customer","Synthetic recipient"],["number",number],["notes",textOld]])await tab.locator("#"+id).fill(value);
 await tab.locator('#items [data-key="description"]').first().fill("Synthetic line");
 await tab.locator('#items [data-key="price"]').first().fill("57.50");
}
const draftValue=tab=>tab.evaluate(async()=>{
 const {tx}=await import("/workspace/document-store.mjs");
 return tx(["workspace"],"readonly",(t,q,done)=>q(t.objectStore("workspace").get("current"),done));
});
async function failNextQuickWrite(tab){
 await tab.evaluate(()=>{
  const proto=IDBObjectStore.prototype,put=proto.put;
  proto.put=function(value,key){
   if(this.name==="workspace"&&key==="current"){proto.put=put;throw new DOMException("Synthetic quota interruption","QuotaExceededError")}
   return put.apply(this,arguments);
  };
 });
}
async function failNextWorkspaceOpen(tab){
 await tab.evaluate(()=>{
  const proto=IDBFactory.prototype,open=proto.open;
  proto.open=function(name){
   if(name==="bds-private-tracker"){proto.open=open;throw new DOMException("Synthetic browser storage block","SecurityError")}
   return open.apply(this,arguments);
  };
 });
}
export async function reloadAndKeepEdits(tab){
 // Document-initiated reload exercises the real prompt; Firefox's automation
 // reload command can bypass the beforeunload dialog.
 return new Promise((resolve,reject)=>{
  let timer;
  function cleanup(){
   clearTimeout(timer);tab.off("domcontentloaded",loaded);tab.off("dialog",dialog);
  }
  function loaded(){cleanup();reject(Error("The page reloaded without offering to keep unsaved edits."))}
  async function dialog(d){
   cleanup();
   try{assert.equal(d.type(),"beforeunload");await d.dismiss();resolve()}
   catch(e){reject(e)}
  }
  timer=setTimeout(()=>{cleanup();reject(Error("The browser did not offer a reload warning."))},10000);
  tab.on("domcontentloaded",loaded);tab.on("dialog",dialog);
  tab.evaluate(()=>{setTimeout(()=>location.reload(),0)}).catch(e=>{cleanup();reject(e)});
 });
}
export async function checkManualSaveProtection(browser,base){
 const context=await browser.newContext({viewport:{width:390,height:844}});
 try{
  const tab=await context.newPage(), route=base+"/workspace/invoice-generator/";
  const at=id=>tab.locator("#"+id);
  await tab.goto(route);
  await fillDraft(tab,"SYNTHQA-MANUAL-QUICK");
  await at("save").click();
  await at("status").getByText("Draft saved on this device.",{exact:true}).waitFor();
  const before=await draftValue(tab);assert.equal(before.notes,textOld);
  await failNextQuickWrite(tab);
  await at("notes").fill(textNew);
  await at("save").click();
  const error=at("status").getByText(/Save failed:/);
  await error.waitFor();
  assert.equal(await at("notes").inputValue(),textNew);
  assert.deepEqual(await draftValue(tab),before);
  assert.match(await error.textContent(),/browser storage is full.*not saved.*keep this tab open.*download a copy/i);
  await reloadAndKeepEdits(tab);
  assert.equal(await at("notes").inputValue(),textNew);
  assert.deepEqual(await draftValue(tab),before);

  await at("save").click();
  await at("status").getByText("Draft saved on this device.",{exact:true}).waitFor();
  assert.equal((await draftValue(tab)).notes,textNew);
  assert.equal(await tab.evaluate(()=>dispatchEvent(new Event("beforeunload",{cancelable:true}))),true,"successful quick-save retry must clear the warning");
  await tab.reload({waitUntil:"domcontentloaded"});
  tab.once("dialog",d=>d.accept());await at("restore").click();
  await at("status").getByText("Draft restored.",{exact:true}).waitFor();
  assert.equal(await at("notes").inputValue(),textNew);

  // The regular saved-document library uses another manual save path.
  await at("documentPanel").locator("summary").first().click();
  await at("number").fill("SYNTHQA-MANUAL-LIBRARY");
  await at("saveDocument").click();
  await at("documentStatus").getByText("Document saved on this device.",{exact:true}).waitFor();
  const selected=await at("savedDocument").inputValue();assert.ok(selected);
  const loadSaved=()=>tab.evaluate(async id=>(await (await import("/workspace/document-store.mjs")).listDocuments()).find(r=>r.id===id),selected);
  const saved=await loadSaved();assert.equal(saved.document.notes,textNew);
  await at("notes").fill("Unsaved library text during storage block");
  await failNextWorkspaceOpen(tab);
  await at("saveDocument").click();
  const blocked=at("documentStatus").getByText(/browser blocks local storage/i);await blocked.waitFor();
  assert.match(await blocked.textContent(),/not saved.*keep this tab open.*download a copy/i);
  assert.deepEqual(await loadSaved(),saved);
  await reloadAndKeepEdits(tab);
  assert.equal(await at("notes").inputValue(),"Unsaved library text during storage block");

  // A forced closure can bypass all browser prompts; only the previously
  // committed revision is recoverable. Do not describe unsaved text as durable.
  await tab.close({runBeforeUnload:false});
  const reopened=await context.newPage();await reopened.goto(route);
  await reopened.locator("#documentPanel > summary").click();
  await reopened.locator("#savedDocument").selectOption(selected);
  reopened.once("dialog",d=>d.accept());await reopened.locator("#openDocument").click();
  await reopened.locator("#documentStatus").getByText("Saved document opened.",{exact:true}).waitFor();
  assert.equal(await reopened.locator("#notes").inputValue(),textNew);
  assert.deepEqual(await reopened.evaluate(async id=>(await (await import("/workspace/document-store.mjs")).listDocuments()).find(r=>r.id===id),selected),saved);
  console.log("Manual save interruption: quick-draft quota and saved-library storage block retain edits on canceled reload; retry commits and clears warning; forced closure reopens only prior committed data.");
 }finally{await context.close()}
}

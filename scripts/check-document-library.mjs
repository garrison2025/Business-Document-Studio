import assert from "node:assert/strict";
import {reloadAndKeepEdits} from "./check-manual-save-protection.mjs";

const warnsOnLeave=page=>page.evaluate(()=>!window.dispatchEvent(new Event("beforeunload",{cancelable:true})));

export async function checkDocumentLibrary(browser,base){
 const context=await browser.newContext({viewport:{width:360,height:780}});
 try{
  const open=async()=>{
   const page=await context.newPage();
   await page.goto(base+"/workspace/#my-documents");
   await page.locator("#indexStatus").waitFor();
   return page;
  };
  const first=await open();
  assert.equal(await warnsOnLeave(first),false);
  await first.fill("#notes","Notes only");
  first.once("dialog",d=>d.dismiss());
  await first.click("#sample");
  assert.equal(await first.inputValue("#notes"),"Notes only");
  await reloadAndKeepEdits(first);
  assert.equal(await first.inputValue("#notes"),"Notes only");
  await first.fill("#notes","");
  assert.equal(await warnsOnLeave(first),false,"undoing the edit clears the warning");
  const price=first.locator('#items [data-key="price"]').first();
  const initialPrice=await price.inputValue();
  await price.fill("19.95");
  first.once("dialog",d=>d.dismiss());
  await first.click("#sample");
  assert.equal(await price.inputValue(),"19.95","a price alone must not be silently replaced");
  await price.fill(initialPrice);
  await first.fill("#customer","Keep this input");
  const second=await open();
  await second.fill("#number","TEST-606");
  await second.fill("#customer","Synthetic customer");
  await second.click("#saveDocument");
  await second.locator("#savedResults button").waitFor();
  const resume=async page=>{
   await page.bringToFront();
   await page.evaluate(()=>window.dispatchEvent(new Event("focus")));
  };
  await resume(first);
  const result=first.locator("#savedResults button").filter({hasText:"TEST-606"});
  await result.waitFor();
  assert.equal(await first.inputValue("#customer"),"Keep this input");
  await first.selectOption("#indexGroup","Quick");
  assert.equal(await result.count(),0);
  await first.click("#clearFilters");
  assert.ok(await first.locator("#documentSearch").evaluate(e=>document.activeElement===e));
  first.once("dialog",d=>d.accept());
  await result.click();
  await first.locator("#documentStatus").getByText("Saved document opened.").waitFor();
  assert.equal(await warnsOnLeave(first),false);
  await first.fill("#notes","Keep this local edit");
  assert.equal(await warnsOnLeave(first),true,"unsaved library edits need protection with autosave off");
  assert.equal(await first.inputValue("#notes"),"Keep this local edit","Notes must accept input after editor startup");
  await resume(second);
  await second.fill("#number","TEST-607");
  await second.click("#saveDocument");
  await second.locator("#savedResults button").filter({hasText:"TEST-607"}).waitFor();
  await resume(first);
  await first.locator("#libraryChange").getByText(/changed elsewhere/).waitFor();
  assert.equal(await first.inputValue("#notes"),"Keep this local edit");
  assert.equal(await first.inputValue("#number"),"TEST-606");
  const newer=first.locator("#savedResults button").filter({hasText:"TEST-607"});
  await newer.scrollIntoViewIfNeeded();
  first.once("dialog",d=>d.dismiss());
  await newer.press("Enter");
  assert.equal(await first.inputValue("#notes"),"Keep this local edit");
  assert.ok(await newer.evaluate(b=>b===document.activeElement&&b.getBoundingClientRect().top<innerHeight));
  assert.ok(await first.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  // Keep focus on the same record when another tab pushes it past row five.
  for(let n=1;n<=5;n++){
   second.once("dialog",d=>d.accept());
   await second.click("#newDocument");
   await second.fill("#number","EXTRA-"+n);
   await second.fill("#customer","Synthetic customer");
   await second.click("#saveDocument");
   await second.locator("#savedResults button").filter({hasText:"EXTRA-"+n}).waitFor();
  }
  await resume(first);
  await first.locator("#savedResults button").filter({hasText:"EXTRA-5"}).waitFor();
  assert.ok(await newer.evaluate(b=>b===document.activeElement));
  // Removing the focused draft must never select its neighbor.
  const latest=first.locator("#savedResults button").filter({hasText:"EXTRA-5"});
  await latest.focus();
  second.once("dialog",d=>d.accept());
  await second.click("#deleteDocument");
  await second.locator("#savedResults button").filter({hasText:"EXTRA-5"}).waitFor({state:"detached"});
  await resume(first);
  await latest.waitFor({state:"detached"});
  assert.ok(await first.locator("#documentSearch").evaluate(e=>document.activeElement===e));
  assert.equal(await first.inputValue("#notes"),"Keep this local edit");
 }finally{await context.close()}

 const desktop=await browser.newContext({viewport:{width:1280,height:850}});
 try{
  const openEditor=async()=>{
   const page=await desktop.newPage();
   await page.goto(base+"/workspace/#my-documents");
   await page.locator("main:not([inert]) #save:enabled").waitFor();
   return page;
  };
  const writer=await openEditor();
  await writer.fill("#number","QUICK-1");
  await writer.fill("#notes","First draft");
  await writer.click("#save");
  await writer.locator("#quickSummary").filter({hasText:"QUICK-1"}).waitFor();
  assert.equal(await warnsOnLeave(writer),false,"a saved quick draft is clean");
  const reader=await openEditor();
  await reader.locator("#quickSummary").filter({hasText:"QUICK-1"}).waitFor();
  await reader.fill("#notes","Local notes");
  // Update the shared slot without focusing the writer or refreshing the reader.
  writer.once("dialog",d=>d.accept());
  await writer.evaluate(()=>{
   document.getElementById("number").value="QUICK-2";
   document.getElementById("save").click();
  });
  await writer.locator("#quickSummary").filter({hasText:"QUICK-2"}).waitFor();
  await reader.click("#quickOpen");
  await reader.locator("#libraryChange").filter({hasText:"quick draft changed"}).waitFor();
  await reader.locator("#quickSummary").filter({hasText:"QUICK-2"}).waitFor();
  assert.equal(await reader.inputValue("#notes"),"Local notes");
  reader.once("dialog",d=>d.accept());
  await reader.click("#quickOpen");
  await reader.waitForFunction(()=>document.getElementById("number").value==="QUICK-2");
  assert.equal(await reader.inputValue("#notes"),"First draft");
  assert.equal(await reader.textContent("#libraryChange"),"");
  assert.equal(await warnsOnLeave(reader),false);
  await reader.fill("#notes","Toolbar changes");
  await Promise.all([
   reader.waitForEvent("dialog").then(d=>d.dismiss()),
   reader.click("#restore")
  ]);
  assert.equal(await reader.inputValue("#notes"),"Toolbar changes");
  assert.equal(await warnsOnLeave(reader),true);
  reader.once("dialog",d=>d.accept());
  await reader.click("#restore");
  await reader.waitForFunction(()=>document.getElementById("notes").value==="First draft");
  assert.equal(await warnsOnLeave(reader),false);
 }finally{await desktop.close()}
}

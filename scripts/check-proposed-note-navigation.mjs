import assert from "node:assert/strict";

// Run against the assembled workspace, never an actual user profile.
export async function checkProposedNoteNavigation(browser, base, {nativeDialog=true}={}) {
 const ctx=await browser.newContext({viewport:{width:390,height:760}});
 try {
  const tab=await ctx.newPage();
  tab.setDefaultTimeout(10000);
  await tab.goto(base+"/workspace/invoice-generator/");
  await tab.locator("#main-content:not([inert])").waitFor();
  await tab.locator("#documentPanel > summary").click();
  const original="Original invoice note.",pending="Review proposal, not on the issued invoice.";
  for(const [id,value] of [["business","Synthetic QA"],["customer","Synthetic client"],["number","SYNTHQA-NOTE-REFRESH"],["notes",original]])await tab.locator("#"+id).fill(value);
  await tab.locator('#items [data-key="description"]').first().fill("Test");
  await tab.locator('#items [data-key="price"]').first().fill("86.75");
  await tab.locator("#saveDocument").click();
  await tab.locator("#documentStatus").getByText("Document saved on this device.",{exact:true}).waitFor();
  tab.once("dialog",dialog=>dialog.accept());
  await tab.locator("#issue").click();
  await tab.locator("#status").getByText("Issued invoice added to tracker.",{exact:true}).waitFor();
  const id=await tab.locator("#savedDocument").inputValue();
  const backup=()=>tab.evaluate(async()=>(await import("/workspace/document-store.mjs")).exportDocumentBackup(document.querySelector("#issueDate").value));
  const snapshot=await backup();
  const guard=()=>tab.evaluate(()=>!window.dispatchEvent(new Event("beforeunload",{cancelable:true})));
  await tab.locator("#noteProposal > summary").click();
  const input=tab.locator("#suggestedNote");
  assert.equal(await input.inputValue(),original);
  assert.equal(await guard(),false);
  await input.fill(pending);
  assert.equal(await guard(),true);
  if(nativeDialog){
   const [dialog]=await Promise.all([
    tab.waitForEvent("dialog",{timeout:6000}),
    tab.evaluate(()=>{setTimeout(()=>location.reload(),20)})
   ]);
   assert.equal(dialog.type(),"beforeunload");
   await dialog.dismiss();await input.waitFor();assert.equal(await input.inputValue(),pending);
  }
  for(const action of ["openDocument","newDocument"]){
   const result=tab.waitForEvent("dialog").then(async d=>{const text=d.message();await d.dismiss();return text});
   await tab.locator("#"+action).click();
   assert.match(await result,/proposed note/);
   assert.equal(await input.inputValue(),pending);
  }
  await input.fill(original);
  assert.equal(await guard(),false);
  assert.equal(await backup(),snapshot);
  assert.equal(await tab.locator("#savedDocument").inputValue(),id);
 }finally{await ctx.close()}
}

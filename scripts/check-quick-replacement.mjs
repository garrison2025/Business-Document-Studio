import assert from "node:assert/strict";

export async function checkQuickReplacement(browser,base){
 for(const kind of ["invoice","estimate","quote"]){
  const ctx=await browser.newContext({viewport:{width:320,height:720}});
  try{
   const p=await ctx.newPage();
   p.setDefaultTimeout(9000);
   await p.goto(base+"/workspace/"+kind+"-generator/");
   await p.fill("#business","Example Co");
   await p.fill("#customer","Client One");
   await p.fill("#number","ONE");
   await p.fill('[data-key="description"]',"Test service");
   await p.fill('[data-key="price"]',"12.55");
   await p.click("#save");
   const label=p.locator("#quickResumeLabel");
   await label.filter({hasText:"ONE"}).waitFor();
   await p.reload();
   await label.filter({hasText:"Client One"}).waitFor();
   assert.match(await p.innerText("#status"),/is saved/);
   assert.ok((await p.locator("#resumeSaved").boundingBox()).y<720);
   assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=320));
   p.once("dialog",d=>d.accept());
   await p.click("#resumeSaved");
   await p.waitForFunction(()=>document.querySelector("#number").value==="ONE");
   await p.fill(kind==="estimate"?"#customer":"#number","TWO");
   const decide=async accept=>{
    const dialog=p.waitForEvent("dialog");
    const click=p.click("#save");
    const prompt=await dialog;
    assert.match(prompt.message(),/local document library/);
    await (accept?prompt.accept():prompt.dismiss());
    await click;
   };
   const library=()=>p.evaluate(async()=>(await (await import("/workspace/document-store.mjs")).listDocuments()).map(d=>d.document.number));
   await decide(false);
   assert.deepEqual(await library(),[]);
   assert.doesNotMatch(await label.innerText(),/TWO/);
   await decide(true);
   await label.filter({hasText:"TWO"}).waitFor();
   assert.deepEqual(await library(),["ONE"]);
   await p.fill("#number","THREE");
   await p.click("#separateDraft");
   await p.locator("#status").filter({hasText:"local library"}).waitFor();
   assert.deepEqual((await library()).sort(),["ONE","THREE"]);
   await p.reload();
   await label.filter({hasText:"TWO"}).waitFor();
  }finally{await ctx.close()}
 }
 console.log("Quick drafts: restore, cancel, archive, separate save and reload passed in all three generators.");
}

import assert from "node:assert/strict";

export async function checkMovingHoursHelper(browser,base){
 const ctx=await browser.newContext({viewport:{width:320,height:844}}),page=await ctx.newPage(),errors=[],outside=[];
 page.on("pageerror",e=>errors.push(e.message));
 page.on("request",r=>{const u=new URL(r.url());if(u.origin!==base&&!["blob:","data:"].includes(u.protocol))outside.push(u.origin)});
 const m=x=>page.locator(x),hours=m('#indFields [data-key="hours"]');
 const line=(i,k)=>m("#indLines > *").nth(i).locator(`[data-key="${k}"]`);
 const total=()=>m("#indPaper .op-total").textContent(),status=s=>m("#indLibraryStatus").getByText(s,{exact:true}).waitFor();
 const workers=m("#indMovingWorkers"),elapsed=m("#indMovingElapsed"),panel=m("#indMovingHoursHelper"),apply=m("#indMovingApply"),note=m("#indMovingStatus");
 const record=id=>page.evaluate(async id=>{
  const wrapped=document.querySelector('script[type="module"][src="/workspace/r51-bridge-start.mjs"]');
  if(wrapped&&document.documentElement.dataset.r51BridgeMode!=="legacy")throw Error("The original industry editor did not start.");
  const script=wrapped?document.querySelector('meta[name="bds-r51-legacy-module"][content="/workspace/industry.mjs"]')?.content:document.querySelector('script[type="module"][src$="industry.mjs"]')?.src;
  const url=script&&new URL(script,location.href);
  if(!url||url.origin!==location.origin||url.pathname!=="/workspace/industry.mjs")throw Error("Expected the same-origin legacy industry module.");
  const {listDocuments}=await import(new URL("./document-store.mjs",url).href);
  return (await listDocuments()).find(r=>r.id===id);
 },id);
 const openSaved=async id=>{
  await page.reload();await m("#indLibrary > summary").click();
  await m("#indSaved").locator("option",{hasText:"QA-R37-NATIVE"}).waitFor({state:"attached"});
  await m("#indSaved").selectOption(id);
  const dialog=page.waitForEvent("dialog").then(d=>d.accept());
  await m("#indOpen").click();await dialog;await status("Industry document opened.");
 };
 try{
  assert.equal((await page.goto(base+"/workspace/invoice/moving-company/")).status(),200); await hours.waitFor();
  assert.equal(await hours.getAttribute("aria-describedby"),"indMovingBasis");
  for(const [id,v] of [["indNumber","QA-R37-NATIVE"],["indBusiness","Synthetic mover"],["indCustomer","Synthetic account"],["indDate","2026-12-01"],["indTarget","2026-12-31"]])await m("#"+id).fill(v);
  await hours.fill("3");
  await line(0,"quantity").fill("7");await line(0,"price").fill("35");await line(0,"source").selectOption("profile");
  for(const [i,category,price] of [[1,"truck","100"],[2,"packing","30"]]){
   await m("#indAdd").click();await line(i,"category").selectOption(category);await line(i,"price").fill(price);
  }
  assert.equal(await total(),"Total: USD 235.00");
  await m("#indLibrary > summary").click();await m("#indSave").click();await status("Industry document saved.");
  const id=await m("#indSaved").inputValue(),old=await record(id);assert.ok(old);
  await openSaved(id);assert.equal(await hours.inputValue(),"3");
  assert.equal(await panel.getAttribute("open"),null);assert.deepEqual(await record(id),old);
  await panel.locator("summary").click();assert.equal(await panel.getAttribute("open"),"");
  for(const [crew,time] of [["","3"],["2",""],["2.5","3"],["2","-3"]]){
   await workers.fill(crew);await elapsed.fill(time);await apply.press("Enter");
   assert.equal(await hours.inputValue(),"3");assert.equal(await total(),"Total: USD 235.00");
  }
  await workers.fill("3");await elapsed.fill("1.25");assert.match(await note.textContent(),/3\.75 billable labor hours/);
  await workers.fill("2");await elapsed.fill("3");assert.match(await note.textContent(),/6 billable labor hours/);
  assert.equal(await total(),"Total: USD 235.00");assert.deepEqual(await record(id),old);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  const source=line(0,"source");
  assert.equal(await line(0,"quantity").isEditable(),false);
  assert.equal(await source.locator("option:checked").textContent(),"3 · Billable labor hours");
  const geometry=await source.evaluate(e=>{
   const r=e.getBoundingClientRect(),label=e.parentElement,outer=label.getBoundingClientRect(),row=label.parentElement.getBoundingClientRect();
   return {wholeRow:Math.abs(outer.left-row.left)<=1&&Math.abs(outer.right-row.right)<=1,
    contained:r.left>=outer.left-1&&r.right<=outer.right+1,overflowX:getComputedStyle(label).overflowX};
  });
  assert.deepEqual(geometry,{wholeRow:true,contained:true,overflowX:"hidden"});
  await source.focus();await page.keyboard.press("Tab");await page.keyboard.press("Shift+Tab");
  assert.equal(await source.evaluate(e=>e===document.activeElement&&e.matches(":focus-visible")&&getComputedStyle(e).outlineOffset==="-3px"),true);

  await apply.press("Enter");
  assert.match(await note.textContent(),/Applied 6 as Billable labor hours/);
  assert.equal(await apply.evaluate(e=>e===document.activeElement),true);
  assert.equal(await hours.inputValue(),"6");assert.equal(await total(),"Total: USD 340.00");
  assert.equal(await line(0,"quantity").inputValue(),"7");assert.deepEqual(await record(id),old);
  assert.equal(await source.locator("option:checked").textContent(),"6 · Billable labor hours");
  await line(0,"source").selectOption("manual");assert.equal(await total(),"Total: USD 375.00");
  assert.equal(await line(0,"quantity").isEditable(),true);
  await line(0,"source").selectOption("profile");assert.equal(await total(),"Total: USD 340.00");
  await m("#indSave").click();await status("Industry document saved.");
  const next=await record(id),reverted=structuredClone(next.industryInput);
  assert.equal(reverted.fields.hours,"6");reverted.fields.hours="3";
  assert.deepEqual(reverted,old.industryInput);
  assert.ok(next.industryHistory.some(rev=>rev.input.fields.hours==="3"));
  await openSaved(id);assert.equal(await total(),"Total: USD 340.00");
  assert.equal(await panel.getAttribute("open"),null);assert.equal(await workers.inputValue(),"");assert.equal(await elapsed.inputValue(),"");
  assert.deepEqual(await record(id),next);
  await page.setViewportSize({width:390,height:844});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  await page.goto(base+"/workspace/invoice/pest-control/");
  await m('#indFields [data-key="visits"]').waitFor();assert.equal(await panel.count(),0);
  assert.deepEqual(errors,[]);assert.deepEqual(outside,[]);
  return {hours:"6",total:"340.00",originalHours:"3",originalTotal:"235.00",onlySavedField:"fields.hours",manualUnaffected:true,explicitApply:true,invalidRejected:true,retainsHistory:true,viewports:[320,390]};
 }finally{await ctx.close()}
}

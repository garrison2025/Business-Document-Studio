import assert from "node:assert/strict";

export async function checkTrackerLedgerKeyboard(browser,base){
 const context=await browser.newContext({viewport:{width:360,height:800},reducedMotion:"reduce"});
 const page=await context.newPage(),errors=[],outside=[];
 page.on("pageerror",error=>errors.push(String(error)));
 page.on("request",request=>{if(!request.url().startsWith(base+"/"))outside.push(request.url())});
 page.on("dialog",dialog=>dialog.accept());
 const activeId=()=>page.evaluate(()=>document.activeElement?.id);
 const first="KEYBOARD-QA-01",second="KEYBOARD-QA-02";
 try{
  const editor=await page.goto(base+"/workspace/invoice-generator/");
  assert.equal(editor?.status(),200);
  await page.locator("#main-content:not([inert])").waitFor();
  await page.locator("#business").fill("Fictional QA Business");
  await page.locator("#customer").fill("Fictional Keyboard Customer");
  await page.locator('[data-key="description"]').fill("Fictional service");
  await page.locator('[data-key="price"]').fill("80");
  for(const number of [first,second]){
   await page.locator("#number").fill(number);
   const issue=page.locator("#issue");
   await issue.press("Enter");
   await page.locator("#issue:not([disabled])").waitFor();
   await page.getByText("Issued invoice added to tracker.",{exact:true}).waitFor();
  }
  const tracker=await page.goto(base+"/workspace/tracker.html");
  assert.equal(tracker?.status(),200);
  const rows=page.locator(".invoice-row"),title=page.locator("#detailTitle"),search=page.locator("#search");
  const selectLedger=async number=>{
   const trigger=rows.filter({hasText:number}).getByRole("button",{name:"View ledger",exact:true});
   await trigger.waitFor();
   await trigger.focus();
   await page.keyboard.press("Enter");
   await page.waitForFunction(()=>document.activeElement?.id==="detailTitle");
   assert.match(await title.textContent(),new RegExp("^"+number+" · Fictional Keyboard Customer$"));
   assert.match(await page.locator("#detailBalance").textContent(),/^Outstanding: USD 80\.00/);
   const visual=await title.evaluate(element=>{
    const rect=element.getBoundingClientRect(),style=getComputedStyle(element);
    return {top:rect.top,bottom:rect.bottom,height:innerHeight,outline:style.outlineStyle,reflow:document.documentElement.scrollWidth<=innerWidth+1};
   });
   assert.ok(visual.top>=0&&visual.bottom<=visual.height,JSON.stringify(visual));
   assert.equal(visual.outline,"solid");
   assert.equal(visual.reflow,true);
   await page.keyboard.press("Tab");
   assert.equal(await activeId(),"eventKind");
  };
  await rows.filter({hasText:first}).waitFor();
  await rows.filter({hasText:second}).waitFor();
  assert.equal(await rows.count(),2);
  assert.equal(await page.locator("#detail").isVisible(),false);
  await selectLedger(first);
  await selectLedger(second);
  await search.fill("not-a-real-qa-invoice");
  assert.equal(await rows.count(),0);
  assert.equal(await activeId(),"search");
  await search.fill("");
  assert.equal(await rows.count(),2);
  assert.equal(await activeId(),"search");
  await selectLedger(first);
  assert.equal(await page.getByText("No confirmed transactions.",{exact:true}).isVisible(),true);
  assert.deepEqual(errors,[]);
  assert.deepEqual(outside,[]);
  return {width:360,twoInvoices:true,explicitActivationFocusesLedgerHeading:true,visibleHeadingFocus:true,nextTabEntersLedger:true,filterPreservesFocus:true,balancesUnchanged:true,externalRequests:0};
 }finally{await context.close()}
}

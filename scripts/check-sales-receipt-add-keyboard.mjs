import assert from "node:assert/strict";

export async function checkSalesReceiptAddKeyboard(browser,base){
 const context=await browser.newContext({viewport:{width:360,height:800},reducedMotion:"reduce"});
 const page=await context.newPage(),errors=[],outside=[];
 page.on("pageerror",error=>errors.push(String(error)));
 page.on("request",request=>{if(!request.url().startsWith(base+"/"))outside.push(request.url())});
 try{
  const res=await page.goto(base+"/workspace/sales-receipt/");
  assert.equal(res?.status(),200);
  const button=page.locator("#stAdd"),rows=page.locator("#stLines .op-row"),confirmed=page.locator("#stConfirmed");
  const description=row=>row.locator('[data-key="description"]');
  const price=row=>row.locator('[data-key="price"]');
  const exports=["#stWord","#stExcel","#stPrint"].map(selector=>page.locator(selector));
  const exportStates=()=>Promise.all(exports.map(el=>el.isEnabled()));
  await button.waitFor();
  assert.equal(await page.locator("#stKind").inputValue(),"sales");
  await page.locator("#stNumber").fill("FICTIONAL-ADD-QA");
  await page.locator("#stFrom").fill("Fictional Store");
  await page.locator("#stTo").fill("Fictional Customer");
  await page.locator("#stAmount").fill("80");
  await description(rows.first()).fill("Preserved first item");
  await price(rows.first()).fill("80");
  await confirmed.check();
  assert.deepEqual(await exportStates(),[true,true,true]);
  assert.match(await page.locator("#stPaper").innerText(),/Amount received: USD 80\.00/);
  for(const [key,count] of [["Enter",2],["Space",3]]){
   await button.focus();
   await page.keyboard.press(key);
   assert.equal(await rows.count(),count);
   const row=rows.last(),field=description(row);
   const observed=await field.evaluate(el=>{
    const rect=el.getBoundingClientRect();
    return {focus:document.activeElement===el,visible:rect.top>=0&&rect.bottom<=innerHeight,reflow:document.documentElement.scrollWidth<=innerWidth+1};
   });
   assert.deepEqual(observed,{focus:true,visible:true,reflow:true});
   assert.equal(await description(rows.first()).inputValue(),"Preserved first item");
   assert.equal(await confirmed.isChecked(),false);
   assert.deepEqual(await exportStates(),[false,false,false]);
   await page.keyboard.type("Fictional item "+count);
   assert.equal(await field.inputValue(),"Fictional item "+count);
   await page.keyboard.press("Tab");
   assert.equal(await row.locator('[data-key="quantity"]').evaluate(el=>el===document.activeElement),true);
   await price(row).fill(count===2?"20":"5");
  }
  await page.locator("#stAmount").fill("105");
  await confirmed.check();
  assert.deepEqual(await exportStates(),[true,true,true]);
  assert.match(await page.locator("#stPaper").innerText(),/Amount received: USD 105\.00/);
  await button.click();
  assert.equal(await rows.count(),4);
  assert.equal(await description(rows.last()).evaluate(el=>el===document.activeElement),false);
  assert.deepEqual(errors,[]);
  assert.deepEqual(outside,[]);
  return {width:360,enterAndSpaceFocusNewItem:true,nextTabIsQuantity:true,existingItemsPreserved:true,confirmationStillRequired:true,totalMatches:true,pointerBehaviorUnchanged:true};
 }finally{await context.close()}
}

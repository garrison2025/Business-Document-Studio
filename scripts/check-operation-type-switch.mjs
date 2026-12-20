import assert from "node:assert/strict";
import {waitForBridgeEditor} from "./check-bridge-editor-ready.mjs";

export async function checkOperationTypeSwitch(browser,base){
 const context=await browser.newContext({viewport:{width:360,height:720}}),page=await context.newPage(),errors=[],outside=[],dialogs=[];
 page.on("pageerror",error=>errors.push(error.message));
 page.on("request",request=>{const url=new URL(request.url());if(url.origin!==base)outside.push(url.href)});
 let confirmSwitch=false;
 page.on("dialog",async dialog=>{
  dialogs.push([dialog.type(),dialog.message()]);
  if(confirmSwitch)await dialog.accept();else await dialog.dismiss();
 });
 const kind=page.locator("#opKind"), lines=page.locator("#opLines .op-row");
 const val=key=>lines.first().locator('input[data-key="'+key+'"]');
 const fields=()=>lines.evaluateAll(rows=>rows.map(row=>Object.fromEntries([...row.querySelectorAll("input")].map(i=>[i.dataset.key,i.value]))));
 const set=async (key,value)=>val(key).fill(value);
 const buyer=page.locator("#opFrom"), notes=page.locator("#opNotes"), record=page.locator("#opRecord");
 const purchase=[{description:"",quantity:"1",price:"0",taxRate:"0"}],delivery=[{description:"",ordered:"1",prior:"0",delivered:"0"}];
 const swap=async value=>{await kind.focus();await kind.selectOption(value);};
 try{
  const response=await page.goto(base+"/workspace/purchase-order/");
  assert.equal(response.status(),200);
  assert.match(response.headers()["x-robots-tag"],/noindex/);
  await waitForBridgeEditor(page);
  assert.equal(await kind.inputValue(),"purchase");
  assert.deepEqual(await fields(),purchase);
  await swap("delivery");assert.deepEqual(await fields(),delivery);
  await swap("purchase");assert.deepEqual(await fields(),purchase);
  assert.deepEqual(dialogs,[]);

  await buyer.fill("Synthetic buyer");await notes.fill("Synthetic unsaved notes");
  await set("quantity","3");await set("price","117.50");await set("taxRate","6.5");
  const enteredPurchase=[{description:"",quantity:"3",price:"117.50",taxRate:"6.5"}];
  await swap("proforma");assert.equal(await kind.inputValue(),"proforma");assert.deepEqual(await fields(),enteredPurchase);
  await swap("purchase");assert.equal(await kind.inputValue(),"purchase");assert.deepEqual(await fields(),enteredPurchase);
  assert.deepEqual(dialogs,[]);
  await swap("delivery");
  assert.equal(await kind.inputValue(),"purchase");assert.deepEqual(await fields(),enteredPurchase);
  assert.equal(await kind.evaluate(el=>el===document.activeElement),true);
  assert.deepEqual(dialogs,[["confirm","Switch item fields? Existing item rows will be cleared."]]);
  confirmSwitch=true;
  await swap("delivery");assert.equal(await kind.inputValue(),"delivery");assert.deepEqual(await fields(),delivery);
  assert.equal(dialogs.length,2);assert.equal(await buyer.inputValue(),"Synthetic buyer");
  assert.equal(await notes.inputValue(),"Synthetic unsaved notes");

  await set("ordered","10");await set("prior","1");await set("delivered","2");
  const enteredDelivery=[{description:"",ordered:"10",prior:"1",delivered:"2"}];
  confirmSwitch=false;
  await swap("purchase");assert.equal(await kind.inputValue(),"delivery");assert.deepEqual(await fields(),enteredDelivery);
  assert.equal(await kind.evaluate(el=>el===document.activeElement),true);assert.equal(dialogs.length,3);
  confirmSwitch=true;
  await swap("purchase");assert.equal(await kind.inputValue(),"purchase");assert.deepEqual(await fields(),purchase);
  assert.equal(dialogs.length,4);assert.equal(await buyer.inputValue(),"Synthetic buyer");
  assert.equal(await notes.inputValue(),"Synthetic unsaved notes");

  confirmSwitch=false;
  await page.locator("#opAdd").click();
  assert.equal(await lines.count(),2);
  await swap("delivery");assert.equal(await kind.inputValue(),"purchase");assert.deepEqual(await fields(),[...purchase,...purchase]);
  assert.equal(dialogs.length,5);
  assert.equal(await record.textContent(),"No saved operation open");
  assert.deepEqual(errors,[]);assert.deepEqual(outside,[]);
  return {width:360,pristineNoPrompt:true,compatibleNoPrompt:true,numericPurchaseRetained:true,
   numericDispatchRetained:true,explicitClearOnly:true,extraBlankRowRetained:true,unrelatedFieldsRetained:true,modalCount:dialogs.length};
 }finally{await context.close();}
}

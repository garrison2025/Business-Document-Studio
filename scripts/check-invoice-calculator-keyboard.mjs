import assert from "node:assert/strict";

export async function checkInvoiceCalculatorKeyboard(browser,base){
 const context=await browser.newContext({viewport:{width:320,height:667}}),page=await context.newPage(),errors=[],outside=[];
 page.on("pageerror",error=>errors.push(error.message));
 page.on("request",request=>{const url=new URL(request.url());if(url.origin!==base)outside.push(url.href)});
 try{
  const response=await page.goto(base+"/workspace/invoice-calculator/");
  assert.equal(response.status(),200);
  assert.match(response.headers()["x-robots-tag"],/noindex/);
  const rows=page.locator("#calcLines .calc-line"),add=page.locator("#addLine"),remove=rows.getByRole("button",{name:"Remove item",exact:true});
  const qty=i=>rows.nth(i).locator('[data-key="quantity"]');
  const price=i=>rows.nth(i).locator('[data-key="price"]');
  const total=()=>page.locator('#calcResults dt:text-is("Invoice total") + dd').textContent();
  const focused=async field=>{
   const state=await field.evaluate(element=>{
    const bounds=element.getBoundingClientRect();
    return {focus:element===document.activeElement,visible:bounds.top>=-1&&bounds.bottom<=innerHeight+1};
   });
   assert.deepEqual(state,{focus:true,visible:true});
  };
  await price(0).fill("12.50");
  await add.press("Enter");
  assert.equal(await rows.count(),2);
  await focused(qty(1));
  await page.keyboard.press("Tab");
  await focused(price(1));
  await price(1).fill("4.25");
  assert.equal(await total(),"USD 16.75");
  await remove.first().press("Enter");
  assert.equal(await rows.count(),1);
  await focused(qty(0));
  assert.equal(await price(0).inputValue(),"4.25");
  assert.equal(await total(),"USD 4.25");

  await page.setViewportSize({width:360,height:667});
  await add.press("Space");
  await focused(qty(1));
  await price(1).fill("3.00");
  assert.equal(await total(),"USD 7.25");
  await remove.last().press("Space");
  await focused(qty(0));
  assert.equal(await total(),"USD 4.25");
  await remove.first().press("Space");
  assert.equal(await rows.count(),1);
  await focused(qty(0));
  assert.equal(await qty(0).inputValue(),"1");
  assert.equal(await total(),"USD 0.00");
  assert.equal(await page.locator("#copyResult").isEnabled(),true);
  assert.deepEqual(errors,[]);
  assert.deepEqual(outside,[]);
  return {widths:[320,360],addEnter:true,addSpace:true,deleteNext:true,deletePrevious:true,deleteOnly:true,tabOrder:true,totals:["16.75","4.25","7.25","4.25","0.00"]};
 }finally{await context.close();}
}

import assert from "node:assert/strict";

export async function checkRoofQuoteQuantity(browser,base){
 const context=await browser.newContext({viewport:{width:1440,height:1000}}),page=await context.newPage(),errors=[],outside=[];
 page.on("pageerror",e=>errors.push(e.message));
 page.on("request",r=>{const u=new URL(r.url());if(u.origin!==base&&!["blob:","data:"].includes(u.protocol))outside.push(u.origin)});
 page.on("dialog",d=>d.accept());
 const path="/workspace/invoice/roofing/";
 const f=key=>page.locator('#indFields [data-key="'+key+'"]');
 const line=key=>page.locator('#indLines [data-key="'+key+'"]').first();
 const hint=page.locator("#indLines .roof-quantity-hint").first(), preview=page.locator("#indPaper");
 const status=message=>page.locator("#indLibraryStatus").getByText(message,{exact:true}).waitFor();
 const expectTotal=async total=>assert.equal(await preview.locator(".op-total").textContent(),"Total: USD "+total);
 const checkWidth=async()=>{
  const result=await page.evaluate(()=>{
   const view=document.documentElement.clientWidth,body=document.documentElement.scrollWidth;
   const offenders=body>view+1?[...document.querySelectorAll("#indEditor * , #indPreview *")].filter(e=>{
    const r=e.getBoundingClientRect();return r.width>0&&r.right>view+1;
   }).slice(0,10).map(e=>[e.id||e.tagName,e.className,e.getBoundingClientRect().right,e.scrollWidth,e.clientWidth]):[];
   return {view,body,offenders};
  });
  assert.ok(result.body<=result.view+1,"Roofing quote at 320px must not scroll horizontally: "+JSON.stringify(result));
 };
 const checkAdjusted=async (qty,total)=>{
  assert.equal(await line("quantity").inputValue(),"3");
  assert.equal(await line("quantity").evaluate(e=>e.readOnly),true);
  assert.equal(await line("quantity").evaluate(e=>e.previousElementSibling.textContent),"Saved manual quantity");
  assert.equal(await line("quantity").getAttribute("aria-describedby"),await hint.getAttribute("id"));
  assert.equal(await hint.isVisible(),true);
  assert.ok((await hint.textContent()).includes("Calculated quantity: "+qty+" sq ft"));
  assert.equal(await preview.locator("tbody tr").first().locator("td").nth(1).textContent(),qty);
  await expectTotal(total);
 };
 try{
  assert.equal((await page.goto(base+path)).status(),200);
  await page.click("#indLibrary > summary");
  for(const [id,value] of [["indNumber","QA-ROOF-01"],["indBusiness","Synthetic roof company"],["indCustomer","Synthetic customer"]])await page.locator("#"+id).fill(value);
  const scope=page.locator("#indScope"),error=page.locator("#indError");
  assert.equal(await scope.evaluate(el=>el.required),false);
  assert.match(await page.locator("#indScopeWrap").textContent(),/\(optional\)/);
  await line("quantity").fill("3");
  await line("price").fill("2");
  await expectTotal("6.00");
  await page.locator("#indPath").selectOption("/quote/roofing/");
  assert.equal(await page.locator("#indNumber").inputValue(),"QA-ROOF-01");
  assert.equal(await line("quantity").inputValue(),"1");
  assert.equal(await line("price").inputValue(),"0");
  assert.equal(await scope.evaluate(el=>el.required),true);
  assert.match(await page.locator("#indScopeWrap").textContent(),/\(required\)/);
  await line("quantity").fill("3");
  await line("price").fill("2");
  assert.equal(await error.textContent(),"Enter a scope for this quote.");
  assert.equal(await preview.locator(".op-total").count(),0);
  await page.click("#indSave");await status("Enter a scope for this quote.");
  await scope.fill("Synthetic scope");
  await expectTotal("6.00");
  await f("area").fill("1000");
  await f("waste").fill("10");
  await line("price").fill("2");
  await expectTotal("6.00");
  assert.equal(await hint.isVisible(),false);
  await line("source").selectOption("roof-area");
  await checkAdjusted("1100","2200.00");
  await f("area").fill("");
  assert.match(await hint.textContent(),/Enter a valid measured roof area/);
  assert.equal(await preview.locator(".op-total").count(),0);
  await f("area").fill("1000");
  await page.setViewportSize({width:320,height:844});
  await checkWidth();
  await checkAdjusted("1100","2200.00");
  await page.click("#indSave");await status("Industry document saved.");
  const quoteId=await page.locator("#indSaved").inputValue();assert.ok(quoteId);
  await f("waste").fill("20");await page.click("#indSave");await status("Industry document saved.");
  await checkAdjusted("1200","2400.00");
  await page.locator("#indHistory").selectOption("0");
  await page.click("#indRestore");await status("Industry revision restored.");
  await checkAdjusted("1100","2200.00");
  assert.equal(await page.locator("#indSaved").inputValue(),quoteId);await checkWidth();
  await line("source").selectOption("manual");
  assert.equal(await line("quantity").inputValue(),"3");
  assert.equal(await line("quantity").evaluate(e=>e.readOnly),false);
  assert.equal(await hint.isVisible(),false);await expectTotal("6.00");await checkWidth();
  await line("source").selectOption("roof-area");await checkAdjusted("1100","2200.00");
  await page.locator("#indConvertTarget").selectOption("/invoice/roofing/");
  await page.click("#indConvert");await status("Linked industry draft created.");
  assert.equal(await page.locator("#indPath").inputValue(),"/invoice/roofing/");
  assert.equal(await page.locator("#indNumber").inputValue(),"");
  assert.notEqual(await page.locator("#indSaved").inputValue(),quoteId);
  await page.locator("#indNumber").fill("QA-ROOF-INVOICE");
  await checkAdjusted("1100","2200.00");
  assert.match(await preview.locator("h2").textContent(),/ROOFING INVOICE/);
  await page.emulateMedia({media:"print"});
  assert.equal(await page.locator("#indEditor").isVisible(),false);
  assert.equal(await preview.isVisible(),true);
  await expectTotal("2200.00");
  assert.deepEqual(errors,[]);assert.deepEqual(outside,[]);
  return {desktop:true,width:320,manual:"3",manualTotal:"6.00",scopeRequired:true,explicitTypeSwitch:true,effective:"1100",total:"2200.00",invalidClears:true,restore:true,linkedDraft:true,print:true};
 }finally{await context.close()}
}

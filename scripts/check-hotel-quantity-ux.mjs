import assert from "node:assert/strict";

export async function checkHotelQuantityUX(browser,base){
 const context=await browser.newContext({viewport:{width:320,height:844},timezoneId:"America/New_York"}),page=await context.newPage();
 const path="/invoice/hotel/",errors=[],requests=[];
 page.on("pageerror",e=>errors.push(e.message));
 page.on("request",r=>{const u=new URL(r.url());if(u.origin!==base&&!["blob:","data:"].includes(u.protocol))requests.push(u.origin)});
 const field=k=>page.locator(`#indFields [data-key="${k}"]`);
 const line=(i,k)=>page.locator("#indLines > *").nth(i).locator(`[data-key="${k}"]`);
 const total=()=>page.locator("#indPaper .op-total").textContent();
 const status=s=>page.locator("#indLibraryStatus").getByText(s,{exact:true}).waitFor();
 const active=()=>page.locator("#indSaved").inputValue();
 const quantity=async(i,manual,hint)=>{
  const q=line(i,"quantity"),src=line(i,"source");
  assert.equal(await q.inputValue(),manual);
  assert.equal(await q.evaluate(e=>e.readOnly),!!hint);
  assert.equal(await q.evaluate(e=>e.previousElementSibling.textContent),hint?"Saved manual quantity":"Quantity");
  const description=await q.getAttribute("aria-describedby");
  assert.equal(await src.getAttribute("aria-describedby"),description);
  if(hint){
   assert.ok(description);
   const note=page.locator("#"+description);
   assert.equal(await note.isVisible(),true);
   assert.match(await note.textContent(),hint);
  }else assert.equal(description,null);
 };
 try{
  const res=await page.goto(base+"/workspace"+path);
  assert.equal(res.status(),200);await field("start").waitFor();
  for(const [id,value] of [["indNumber","QA-HOTEL-R32"],["indBusiness","Synthetic lodge"],["indCustomer","Synthetic party"],["indDate","2026-11-03"],["indTarget","2026-11-30"]])await page.locator("#"+id).fill(value);
  for(const [k,v] of [["start","2026-10-31"],["end","2026-11-02"],["rooms","1"]])await field(k).fill(v);
  await line(0,"quantity").fill("7");await line(0,"price").fill("100");await line(0,"taxRate").fill("10");await line(0,"source").selectOption("profile");
  await page.locator("#indAdd").click();
  await line(1,"category").selectOption("parking");await line(1,"quantity").fill("4");await line(1,"price").fill("15");await line(1,"source").selectOption("profile");
  await quantity(0,"7",/Calculated quantity: 2 room-nights/);
  await quantity(1,"4",/Calculated quantity: 2 nights/);
  assert.equal(await total(),"Total: USD 250.00");
  assert.match(await page.locator("#indPaper").textContent(),/Subtotal: 230\.00.*Tax: 20\.00/s);
  for(const width of [320,390]){
   await page.setViewportSize({width,height:844});
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  }
  const roomSource=line(0,"source");
  await roomSource.focus();await page.keyboard.press("Tab");await page.keyboard.press("Shift+Tab");
  assert.equal(await roomSource.evaluate(e=>e===document.activeElement&&e.matches(":focus-visible")),true);
  await roomSource.selectOption("manual");
  assert.equal(await roomSource.evaluate(e=>e===document.activeElement),true);
  await quantity(0,"7",null);assert.equal(await total(),"Total: USD 800.00");
  await roomSource.selectOption("profile");
  await quantity(0,"7",/Calculated quantity: 2 room-nights/);
  await line(1,"source").selectOption("manual");await quantity(1,"4",null);
  await line(1,"source").selectOption("profile");await quantity(1,"4",/Calculated quantity: 2 nights/);
  await field("rooms").fill("2");
  await quantity(0,"7",/Calculated quantity: 4 room-nights/);
  await quantity(1,"4",/Calculated quantity: 2 nights/);
  assert.equal(await total(),"Total: USD 470.00");
  await field("rooms").fill("1");
  for(const [date,msg] of [["2026-10-31",/Check-out must follow check-in/],["2026-10-30",/End date cannot precede start date/]]){
   await field("end").fill(date);
   assert.match(await page.locator("#indError").textContent(),msg);
   assert.equal(await page.locator("#indPaper .op-total").count(),0);
   for(const button of ["indWord","indExcel","indPrint"])assert.equal(await page.locator("#"+button).isDisabled(),true);
  }
  await field("end").fill("2026-11-02");assert.equal(await total(),"Total: USD 250.00");
  await page.locator("#indLibrary > summary").click();await page.locator("#indSave").click();await status("Industry document saved.");
  const id=await active();assert.ok(id);
  await page.reload();await page.locator("#indLibrary > summary").click();
  await page.locator("#indSaved").locator("option",{hasText:"QA-HOTEL-R32"}).waitFor({state:"attached"});
  await page.locator("#indSaved").selectOption(id);
  const dialog=page.waitForEvent("dialog").then(d=>d.accept());
  await page.locator("#indOpen").click();await dialog;await status("Industry document opened.");
  assert.equal(await active(),id);assert.equal(await total(),"Total: USD 250.00");
  await quantity(0,"7",/Calculated quantity: 2 room-nights/);
  await quantity(1,"4",/Calculated quantity: 2 nights/);
  await page.goto(base+"/workspace/invoice/pest-control/");
  await field("visits").waitFor();assert.equal(await page.locator(".hotel-quantity-hint").count(),0);
  assert.equal(await line(0,"quantity").evaluate(e=>e.readOnly),false);
  assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);
  return {roomNights:"2",parkingNights:"2",tax:"20.00",total:"250.00",invalidDatesBlockExports:true,keyboard:true,retainsManualValues:true,restored:true,unrelatedRouteUnchanged:true,viewports:[320,390]};
 }finally{await context.close()}
}

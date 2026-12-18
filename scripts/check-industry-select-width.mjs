import assert from "node:assert/strict";

export async function checkIndustrySelectWidth(browser,base,{pdfPath}={}){
 const context=await browser.newContext({viewport:{width:320,height:844}}),page=await context.newPage(),errors=[],outside=[];
 page.on("pageerror",e=>errors.push(e.message));
 page.on("request",r=>{const u=new URL(r.url());if(u.origin!==base&&!["blob:","data:"].includes(u.protocol))outside.push(u.origin);});
 const charge=page.locator('#indLines select[data-key="category"]').first();
 const saved=page.locator("#indSaved"),history=page.locator("#indHistory");
 const status=message=>page.locator("#indLibraryStatus").getByText(message,{exact:true}).waitFor();
 const recordNumber="QA-HVAC-MAINTENANCE-CONTRACT-NORTH-BUILDING-20261218-REV07";
 const scan=()=>page.evaluate(()=>({view:innerWidth,document:document.documentElement.scrollWidth,body:document.body.scrollWidth}));
 try{
  const response=await page.goto(base+"/workspace/invoice/hvac/");
  assert.equal(response.status(),200);
  assert.match(response.headers()["x-robots-tag"],/noindex/);
  await page.click("#indLibrary > summary");
  for(const [selector,value] of [["#indNumber",recordNumber],["#indBusiness","Synthetic HVAC business"],["#indCustomer","Synthetic buyer"],["#indNotes","Original notes"],
   ['#indLines [data-key="description"]',"Synthetic diagnostic service"],['#indLines [data-key="price"]',"31.25"]])
    await page.locator(selector).first().fill(value);
  const choice=await charge.locator("option:checked").textContent();
  const code=await charge.inputValue();
  await page.click("#indSave");await status("Industry document saved.");
  const id=await saved.inputValue();assert.ok(id);
  await page.locator("#indNotes").fill("Later notes");await page.locator('#indLines [data-key="price"]').first().fill("62.50");
  await page.click("#indSave");await status("Industry document saved.");
  await history.selectOption("0");
  const checks=[];
  for(const width of [320,390,480,768,1440]){
   await page.setViewportSize({width,height:844});
   await page.evaluate(()=>document.fonts.ready);
   const size=await scan();assert.ok(size.document<=size.view+1&&size.body<=size.view+1,"HVAC saved selector must not cause page scrolling: "+JSON.stringify(size));
   for(const control of [saved,charge]){
    const bounds=await control.evaluate(e=>{const p=e.parentElement,r=e.getBoundingClientRect(),s=p.getBoundingClientRect();return {contained:r.left>=s.left-1&&r.right<=s.right+1,overflow:p.scrollWidth-p.clientWidth,policy:getComputedStyle(p).overflowX}});
    assert.ok(bounds.contained);
    assert.ok(bounds.overflow<=1||bounds.policy==="hidden","Limit native text overflow to the affected control");
   }
   checks.push(size);
  }
  assert.equal(await charge.inputValue(),code);
  assert.equal(await charge.locator("option:checked").textContent(),choice);
  assert.ok((await saved.locator("option:checked").textContent()).includes(recordNumber));
  assert.equal(await saved.inputValue(),id);
  assert.equal(await history.inputValue(),"0");
  await page.setViewportSize({width:320,height:844});
  for(const control of [saved,charge]){
   await control.focus();await page.keyboard.press("Tab");await page.keyboard.press("Shift+Tab");
   assert.equal(await control.evaluate(e=>e===document.activeElement&&e.matches(":focus-visible")),true);
   assert.equal(await control.evaluate(e=>getComputedStyle(e).outlineStyle),"solid");
   assert.equal(await control.evaluate(e=>getComputedStyle(e).outlineOffset),"-3px");
  }
  const approve=page.waitForEvent("dialog").then(d=>d.accept());
  await page.locator("#indRestore").click();await approve;await status("Industry revision restored.");
  assert.equal(await saved.inputValue(),id);
  assert.equal(await page.locator("#indNotes").inputValue(),"Original notes");
  assert.equal(await page.locator('#indLines [data-key="price"]').first().inputValue(),"31.25");
  assert.equal(await page.evaluate(async()=> (await (await import("/workspace/tracker-store.mjs")).allInvoices()).length),0);
  const after=await scan();assert.ok(after.document<=after.view+1&&after.body<=after.view+1);
  await page.emulateMedia({media:"print"});
  assert.equal(await page.locator("#indEditor").isVisible(),false);
  assert.equal(await page.locator("#indPreview").isVisible(),true);
  assert.match(await page.locator("#indPreview").textContent(),/31\.25/);
  if(pdfPath)await page.pdf({path:pdfPath,format:"A4",printBackground:true});
  assert.deepEqual(errors,[]);
  assert.deepEqual(outside,[]);
  return {checks,after,keyboard:true,nativeChoices:true,unchangedLedger:true,print:true};
 }finally{await context.close();}
}

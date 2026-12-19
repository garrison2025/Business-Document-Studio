import assert from "node:assert/strict";

export async function checkTemplatePreviewKeyboard(browser,base){
 const context=await browser.newContext({viewport:{width:1360,height:850}}),page=await context.newPage(),errors=[],outside=[];
 page.on("pageerror",e=>errors.push(e.message));
 page.on("console",m=>{if(m.type()==="error"&&/React|hydrat/i.test(m.text()))errors.push(m.text())});
 page.on("request",r=>{const u=new URL(r.url());if(u.origin!==base&&!["blob:","data:"].includes(u.protocol))outside.push(u.origin)});
 const library=page.locator("#bds-library-island"),search=page.locator("#library-search");
 const matches=library.locator(".bds-file-list button"),jump=library.getByRole("link",{name:"Jump to selected preview"});
 const title=page.locator("#active-file-title"),stage=library.locator(".bds-file-stage");
 const active=locator=>locator.evaluate(e=>document.activeElement===e);
 const assertSingleJump=async row=>{
  assert.equal(await jump.count(),1);
  assert.equal(await jump.getAttribute("href"),"#active-file-title");
  assert.equal(await row.evaluate(e=>e.nextElementSibling?.getAttribute("href")),"#active-file-title");
 };
 const keyboardJump=async ()=>{
  await jump.waitFor({state:"visible"});
  assert.equal(await active(jump),true);
  const visible=await jump.evaluate(e=>({w:e.getBoundingClientRect().width,h:e.getBoundingClientRect().height,clip:getComputedStyle(e).clipPath}));
  assert.ok(visible.w>80&&visible.h>20&&visible.clip==="none","Focused jump must be visible: "+JSON.stringify(visible));
  await jump.press("Enter");
  await page.waitForFunction(()=>document.activeElement?.id==="active-file-title");
  await page.keyboard.press("Tab");
  assert.equal(await stage.locator(".bds-file-actions a[download]").first().evaluate(e=>e===document.activeElement),true);
 };
 try{
  const response=await page.goto(base+"/invoice-templates/");
  assert.equal(response.status(),200);
  await library.getByRole("button",{name:/Browse all \d+ templates/}).press("Enter");
  await page.waitForFunction(()=>document.querySelectorAll(".bds-file-list button").length>=75);
  assert.equal(await active(search),true);
  const chosen=matches.filter({hasText:"Photography Invoice"});
  await chosen.press("Enter");
  assert.equal(await title.textContent(),"Photography Invoice");
  assert.equal(await active(chosen),true);
  await assertSingleJump(chosen);
  await page.keyboard.press("Tab");await keyboardJump();
  await search.fill("nothing-matches-template-qa");
  assert.equal(await matches.count(),0);
  assert.equal(await jump.count(),0);
  assert.equal(await title.textContent(),"No template selected");
  assert.equal(await active(search),true);
  await library.getByRole("button",{name:"Clear",exact:true}).press("Enter");
  assert.equal(await active(search),true);
  await page.setViewportSize({width:360,height:800});
  await page.reload();
  assert.equal(await stage.isVisible(),false);
  const autoRepair=matches.filter({hasText:"Auto Repair Invoice"});
  await assertSingleJump(autoRepair);
  // Move focus to the selected row without activating it; Tab exposes the shortcut.
  await autoRepair.focus();await page.keyboard.press("Tab");await keyboardJump();
  assert.equal(await title.textContent(),"Auto Repair Invoice");
  assert.equal(await stage.isVisible(),true);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1),true);
  await library.getByRole("button",{name:/Back to list/}).press("Enter");
  await page.waitForFunction(()=>document.activeElement?.id==="library-search");
  assert.equal(await stage.isVisible(),false);
  assert.deepEqual(outside,[]);assert.deepEqual(errors,[]);
  return {desktopWidth:1360,mobileWidth:360,allResults:true,activePreview:true,emptyRemovesTarget:true,visibleKeyboardJump:true,backToList:true};
 }finally{await context.close()}
}

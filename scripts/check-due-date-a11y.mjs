import assert from "node:assert/strict";
import {waitForBridgeEditor} from "./check-bridge-editor-ready.mjs";

export async function checkDueDateA11y(browser,base){
 const ctx=await browser.newContext({viewport:{width:360,height:800}}),page=await ctx.newPage(),errors=[],outside=[];
 page.on("pageerror",e=>errors.push(e.message));
 page.on("request",r=>{const u=new URL(r.url());if(u.origin!==base&&!["blob:","data:"].includes(u.protocol))outside.push(u.origin)});
 const date=page.locator("#date"),terms=page.locator("#terms"),days=page.locator("#days"),alert=page.locator("#calcError");
 const result=page.locator("#calcResults"),copy=page.locator("#copyResult"),reset=page.locator("#calcReset");
 const active=id=>page.evaluate(id=>document.activeElement?.id===id,id);
 const fields=async (bad=null)=>{
  for(const el of [date,days]){
   assert.equal(await el.getAttribute("aria-invalid"),el===bad?"true":null);
   assert.equal(await el.getAttribute("aria-describedby"),el===bad?"calcError":null);
  }
 };
 const invalid=async (message,field)=>{
  assert.equal(await alert.textContent(),message);
  assert.equal(await result.locator("dd").count(),0);
  assert.equal(await copy.isDisabled(),true);
  await fields(field);
 };
 const valid=async expected=>{
  assert.equal(await alert.textContent(),"");
  if(expected)assert.equal(await result.locator("dd").first().textContent(),expected);
  assert.equal(await copy.isDisabled(),false);
  await fields();
 };
 try{
  const r=await page.goto(base+"/workspace/invoice-due-date-calculator/");
  assert.equal(r.status(),200);
  assert.match(r.headers()["x-robots-tag"],/noindex/);
  await waitForBridgeEditor(page);
  assert.equal(await page.locator('#calcEditor [role="alert"]').count(),1);
  assert.equal(await alert.getAttribute("role"),"alert");
  assert.equal(await result.getAttribute("aria-live"),"polite");
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1),true);
  await date.fill("2028-02-28");await terms.selectOption("custom");
  await terms.press("Tab");assert.equal(await active("days"),true);
  await days.fill("-1");await invalid("Enter whole calendar days",days);
  assert.equal(await active("days"),true);
  // Real input and change handlers must keep the existing alert text untouched
  // when it already contains this same error; don't announce it twice.
  const mutations=await alert.evaluate(async el=>{
   let count=0;const watcher=new MutationObserver(records=>{count+=records.length});
   watcher.observe(el,{childList:true,subtree:true,characterData:true});
   for(const type of ["input","change"])document.querySelector("#days").dispatchEvent(new Event(type,{bubbles:true}));
   await Promise.resolve();watcher.disconnect();return count;
  });
  assert.equal(mutations,0);
  await days.press("Tab");await page.keyboard.press("Shift+Tab");
  assert.equal(await active("days"),true);await invalid("Enter whole calendar days",days);
  await days.fill("36501");await invalid("Invalid date or terms",days);
  await days.fill("1");await valid("2028-02-29");
  await date.fill("9999-12-31");await invalid("Date out of range",date);
  assert.equal(await active("date"),true);
  await date.fill("");await invalid("Invalid date or terms",date);
  await date.fill("2028-02-28");await valid("2028-02-29");
  await days.fill("-1");await invalid("Enter whole calendar days",days);
  await reset.press("Enter");
  assert.equal(await terms.inputValue(),"30");
  assert.equal(await days.isVisible(),false);
  assert.equal(await active("calcReset"),true);
  await valid();
  assert.deepEqual(errors,[]);assert.deepEqual(outside,[]);
  return {width:360,keyboard:true,negativeCustom:true,dateRange:true,reset:true,singleAlert:true};
 }finally{await ctx.close()}
}

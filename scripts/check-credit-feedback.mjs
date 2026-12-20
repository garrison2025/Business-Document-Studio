import assert from "node:assert/strict";
import {waitForBridgeEditor} from "./check-bridge-editor-ready.mjs";

export async function checkCreditFeedback(browser,base){
 const context=await browser.newContext({viewport:{width:360,height:740}}),page=await context.newPage(),errors=[],outside=[];
 page.on("pageerror",e=>errors.push(e.message));
 page.on("request",r=>{if(new URL(r.url()).origin!==base)outside.push(r.url());});
 const amountError="Credit exceeds remaining creditable invoice amount",dateError="Credit date cannot precede original invoice";
 const id=name=>page.locator("#"+name);
 const check=async (message,invalid="",ready=false)=>{
  assert.equal(await id("stError").textContent(),message);
  assert.equal(await id("stError").getAttribute("role"),"alert");
  assert.equal(await page.locator("#stEditor [role=alert]").count(),1);
  assert.deepEqual(await page.locator("#stEditor [aria-invalid=true]").evaluateAll(fields=>fields.map(f=>f.id)),invalid?[invalid]:[]);
  for(const field of ["stAmount","stDate"]){
   assert.equal(await id(field).getAttribute("aria-describedby"),field===invalid?"stError":null);
  }
  for(const action of ["stWord","stExcel","stPrint"])assert.equal(await id(action).isEnabled(),ready);
 };
 try{
  const response=await page.goto(base+"/workspace/credit-note/");
  assert.equal(response.status(),200);
  assert.match(response.headers()["x-robots-tag"],/noindex/);
  await waitForBridgeEditor(page);
  assert.equal(await id("stKind").inputValue(),"credit");
  for(const [field,value] of Object.entries({stNumber:"QA-CREDIT-A11Y",stDate:"2026-01-12",stFrom:"Synthetic issuer",stTo:"Synthetic customer",stAmount:"100",stReference:"QA-INVOICE",stOriginalDate:"2026-01-11",stOriginalTotal:"300",stPriorCredit:"201",stReason:"Synthetic adjustment"}))
   await id(field).fill(value);
  // Keyboard confirmation still required; the error never steals focus.
  await id("stConfirmed").press("Space");await check(amountError,"stAmount");
  assert.equal(await id("stConfirmed").evaluate(el=>document.activeElement===el),true);
  assert.equal(await page.getByRole("textbox",{name:"Credit amount",exact:true}).getAttribute("aria-describedby"),"stError");
  await id("stPriorCredit").fill("200");
  await check("Confirm an actual transaction dated on or before today");
  assert.equal(await id("stConfirmed").isChecked(),false);

  await id("stOriginalDate").fill("2026-01-13");
  await id("stConfirmed").press("Space");await check(dateError,"stDate");
  await id("stOriginalDate").fill("2026-01-11");
  assert.equal(await id("stConfirmed").isChecked(),false);
  await id("stConfirmed").press("Space");await check("","",true);
  assert.match(await id("stPaper").textContent(),/Credit amount: USD 100\.00/);
  assert.match(await id("stPaper").textContent(),/Remaining creditable amount: 0\.00/);

  await id("stPriorCredit").fill("201");await id("stConfirmed").press("Space");
  await check(amountError,"stAmount");
  await id("stKind").selectOption("cash");
  await check("Confirm an actual transaction dated on or before today");
  assert.equal(await id("stConfirmed").isChecked(),false);
  assert.deepEqual(errors,[]);assert.deepEqual(outside,[]);
  return {width:360,amountErrorAssociated:true,originalDateRuleAssociated:true,clearsOnEditAndKindChange:true,keyboardConfirmation:true,staysFocused:true,boundaryRemaining:"0.00",blockedOutputs:3};
 }finally{await context.close();}
}

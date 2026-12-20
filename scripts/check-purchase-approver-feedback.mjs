import assert from "node:assert/strict";
import {waitForBridgeEditor} from "./check-bridge-editor-ready.mjs";

export async function checkPurchaseApproverFeedback(browser,base){
 const context=await browser.newContext({viewport:{width:360,height:800},reducedMotion:"reduce"});
 const page=await context.newPage(),dialogs=[],errors=[],outside=[];
 let confirmActual=false;
 page.on("dialog",async dialog=>{
  dialogs.push({type:dialog.type(),message:dialog.message()});
  if(confirmActual&&dialog.type()==="confirm")await dialog.accept();
  else await dialog.dismiss();
 });
 page.on("pageerror",error=>errors.push(String(error)));
 page.on("request",request=>{if(!request.url().startsWith(base+"/"))outside.push(request.url())});
 try{
  const response=await page.goto(base+"/workspace/purchase-order/");
  assert.equal(response?.status(),200);
  await waitForBridgeEditor(page);
  assert.equal(await page.locator("#opKind").inputValue(),"purchase");
  const trigger=page.locator("#opFinalize"),approver=page.locator("#opApprover"),inline=page.locator("#opApproverError");
  const save=page.locator("#opSave"),number=page.locator("#opNumber"),record=page.locator("#opRecord"),link=page.locator("#opLink"),status=page.locator("#opLibraryStatus"),paper=page.locator("#opPaper"),saved=page.locator("#opSaved");
  for(const [id,value] of [["opNumber","FICTIVE-APPROVER-QA"],["opFrom","Fictional Buyer"],["opTo","Fictional Supplier"],["opAddress","Fictional warehouse"]])await page.locator("#"+id).fill(value);
  for(const [key,value] of [["description","Fictional supplies"],["quantity","2"],["price","40"]])await page.locator('#opLines [data-key="'+key+'"]').fill(value);
  const measureWidth=()=>page.evaluate(()=>{
   const w=document.documentElement.clientWidth;
   const overflow=Array.from(document.querySelectorAll("body *")).flatMap(node=>{
    const box=node.getBoundingClientRect();
    if(box.width===0||box.right<=w+1&&box.left>=-1)return [];
    const styles=getComputedStyle(node);
    return [{node:node.tagName,id:node.id,cls:String(node.className).slice(0,48),width:Math.round(box.width),left:Math.round(box.left),right:Math.round(box.right),minWidth:styles.minWidth,overflowX:styles.overflowX}];
   }).slice(0,25);
   return {w,scroll:document.documentElement.scrollWidth,offset:window.scrollX,overflow};
  });
  const initial=await measureWidth();
  await page.locator("#opLibrary > summary").click();
  const disclosed=await measureWidth();
  await save.click();
  await status.getByText("Operation draft saved.",{exact:true}).waitFor();
  const stored=await measureWidth();
  const savedId=await saved.inputValue(),before=await record.innerText();
  await trigger.press("Enter");
  assert.deepEqual(dialogs,[],"A missing approver must not open a confirmation");
  assert.match(await inline.innerText(),/Enter the approving person before confirming purchase approval/);
  assert.equal(await approver.getAttribute("aria-invalid"),"true");
  assert.equal(await approver.getAttribute("aria-describedby"),"opApproverError");
  const focus=await approver.evaluate(el=>{
   const box=el.getBoundingClientRect();
   return {active:el===document.activeElement,visible:box.top>=0&&box.bottom<=innerHeight,reflow:document.documentElement.scrollWidth<=innerWidth+1};
  });
  if(stored.scroll>stored.w+1||!focus.reflow)console.error("Purchase approver reflow diagnostics: "+JSON.stringify({initial,disclosed,stored,invalid:await measureWidth()}));
  assert.ok(stored.scroll<=stored.w+1,"The saved-operation selector cannot overflow the mobile viewport");
  assert.deepEqual(focus,{active:true,visible:true,reflow:true});
  assert.equal(await number.isEnabled(),true);
  assert.equal(await record.innerText(),before);
  assert.equal(await saved.inputValue(),savedId);
  assert.equal(await link.isDisabled(),true);
  assert.match(await paper.innerText(),/Total: USD 80\.00/);
  await approver.fill("   ");
  assert.equal(await approver.getAttribute("aria-invalid"),"true");
  await approver.fill("Fictional Approver");
  assert.equal(await approver.getAttribute("aria-invalid"),null);
  assert.equal(await approver.getAttribute("aria-describedby"),null);
  assert.equal(await inline.isVisible(),false);
  await save.click();
  await status.getByText("Operation draft saved.",{exact:true}).waitFor();
  const revision=await record.innerText();
  await trigger.press("Enter");
  assert.equal(dialogs.length,1);
  assert.equal(dialogs[0].type,"confirm");
  assert.match(dialogs[0].message,/actually approved by the named approver/);
  assert.equal(await record.innerText(),revision);
  assert.equal(await number.isEnabled(),true);
  assert.equal(await link.isDisabled(),true);
  confirmActual=true;
  await trigger.press("Enter");
  await status.getByText("Purchase order approved.",{exact:true}).waitFor();
  assert.equal(dialogs.length,2);
  assert.equal(await number.isDisabled(),true);
  assert.equal(await link.isEnabled(),true);
  assert.equal(await saved.locator("option").count(),2,"No new record created by cancel or approval");
  assert.match(await paper.innerText(),/Approved by: Fictional Approver/);
  assert.match(await paper.innerText(),/Total: USD 80\.00/);
  assert.deepEqual(errors,[]);
  assert.deepEqual(outside,[]);
  return {width:360,savedOperationFitsViewport:true,missingNameNoDialog:true,accessibleFieldError:true,draftUnchanged:true,validCancellationUnchanged:true,validApprovalReadOnly:true,total:"USD 80.00"};
 }finally{await context.close()}
}

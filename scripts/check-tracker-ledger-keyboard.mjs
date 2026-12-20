import assert from "node:assert/strict";

export async function checkTrackerLedgerKeyboard(browser,base){
 const context=await browser.newContext({viewport:{width:360,height:800},reducedMotion:"reduce"});
 const page=await context.newPage(),errors=[],outside=[];
 page.on("pageerror",error=>errors.push(String(error)));
 page.on("request",request=>{if(!request.url().startsWith(base+"/"))outside.push(request.url())});
 page.on("dialog",dialog=>dialog.accept());
 const activeId=()=>page.evaluate(()=>document.activeElement?.id);
 const first="KEYBOARD-QA-01",second="KEYBOARD-QA-02";
 try{
  const firefoxTrace=browser.browserType().name()==="firefox";
  if(firefoxTrace)await context.addInitScript(()=>{
   if(location.pathname!=="/workspace/tracker.html")return;
   const watched=()=>document.getElementById("detailTitle");
   const currentFocus=()=>{
    const active=document.activeElement;
    return active?.id||(active?.matches(".invoice-row button")?"ledger-trigger":active?.localName||null);
   };
   const record=type=>{
    const trace=window.__bdsFirefoxLedgerTrace;
    if(trace&&trace.events.length<18)trace.events.push({type,at:performance.now(),scrollY,active:currentFocus()});
   };
   document.addEventListener("click",e=>{
    if(!e.isTrusted||e.detail!==0||!e.target.closest?.(".invoice-row button"))return;
    window.__bdsFirefoxLedgerTrace={events:[],frames:[]};
    record("trusted keyboard click");
   },true);
   document.addEventListener("focusin",e=>{if(e.target===watched())record("heading focusin")},true);
   window.addEventListener("scroll",()=>record("native scroll"),{capture:true,passive:true});
   window.__bdsFirefoxCollectLedgerFrames=()=>{
    const trace=window.__bdsFirefoxLedgerTrace;
    if(!trace)return;
    const collect=phase=>{
     const element=watched(),r=element?.getBoundingClientRect();
     trace.frames.push({phase,at:performance.now(),scrollY,active:currentFocus(),top:r?.top,bottom:r?.bottom,
      height:innerHeight,visualHeight:visualViewport?.height,visualOffsetTop:visualViewport?.offsetTop,visibility:document.visibilityState});
    };
    collect("after original geometry read");
    let frame=0;
    const next=()=>{collect("paint "+(++frame));if(frame<4)requestAnimationFrame(next)};
    requestAnimationFrame(next);
   };
  });
  const editor=await page.goto(base+"/workspace/invoice-generator/");
  assert.equal(editor?.status(),200);
  await page.locator("#main-content:not([inert])").waitFor();
  await page.locator("#business").fill("Fictional QA Business");
  await page.locator("#customer").fill("Fictional Keyboard Customer");
  await page.locator('[data-key="description"]').fill("Fictional service");
  await page.locator('[data-key="price"]').fill("80");
  for(const number of [first,second]){
   await page.locator("#number").fill(number);
   const issue=page.locator("#issue");
   await issue.press("Enter");
   await page.locator("#issue:not([disabled])").waitFor();
   await page.getByText("Issued invoice added to tracker.",{exact:true}).waitFor();
  }
  const tracker=await page.goto(base+"/workspace/tracker.html");
  assert.equal(tracker?.status(),200);
  const rows=page.locator(".invoice-row"),title=page.locator("#detailTitle"),search=page.locator("#search");
  const selectLedger=async (number,pointer=false)=>{
   const trigger=rows.filter({hasText:number}).getByRole("button",{name:"View ledger",exact:true});
   await trigger.waitFor();
   if(pointer)await trigger.click();
   else{
    // After a pointer interaction, enter the row through actual keyboard traversal.
    await search.focus();
    let onTrigger=false;
    for(let step=0;step<16;step++){
     await page.keyboard.press("Tab");
     onTrigger=await trigger.evaluate(el=>el===document.activeElement);
     if(onTrigger)break;
    }
    assert.equal(onTrigger,true,"keyboard Tab reaches the requested invoice");
    assert.equal(await trigger.evaluate(el=>el.matches(":focus-visible")),true);
    await page.keyboard.press("Enter");
   }
   await page.waitForFunction(()=>document.activeElement?.id==="detailTitle");
   assert.match(await title.textContent(),new RegExp("^"+number+" · Fictional Keyboard Customer$"));
   assert.match(await page.locator("#detailBalance").textContent(),/^Outstanding: USD 80\.00/);
   const visual=await title.evaluate(element=>{
    const rect=element.getBoundingClientRect(),style=getComputedStyle(element);
    return {top:rect.top,bottom:rect.bottom,height:innerHeight,outline:style.outlineStyle,reflow:document.documentElement.scrollWidth<=innerWidth+1};
   });
   if(firefoxTrace&&!pointer&&!(visual.top>=0&&visual.bottom<=visual.height)){
    try{
     await page.evaluate(()=>window.__bdsFirefoxCollectLedgerFrames?.());
     try{await page.waitForFunction(()=>window.__bdsFirefoxLedgerTrace?.frames.length>=5,undefined,{timeout:850})}catch{}
     const trace=await page.evaluate(()=>window.__bdsFirefoxLedgerTrace??null);
     console.error("Firefox true-Enter focus geometry:",JSON.stringify({original:visual,trace}));
    }catch(error){console.error("Firefox true-Enter focus trace unavailable:",error?.name||"Error")}
   }
   assert.ok(visual.top>=0&&visual.bottom<=visual.height,JSON.stringify(visual));
   if(!pointer)assert.equal(visual.outline,"solid");
   assert.equal(visual.reflow,true);
   await page.keyboard.press("Tab");
   assert.equal(await activeId(),"eventKind");
  };
  await rows.filter({hasText:first}).waitFor();
  await rows.filter({hasText:second}).waitFor();
  assert.equal(await rows.count(),2);
  assert.equal(await page.locator("#detail").isVisible(),false);
  await selectLedger(first);
  const at=id=>page.locator("#"+id);
  await at("amount").fill("invalid");
  await at("method").fill("Cash");
  await at("reference").fill("FIRST-INVOICE-ONLY");
  await at("confirmed").check();
  await at("record").press("Enter");
  await page.getByText("Invalid amount",{exact:true}).waitFor();
  assert.equal(await at("amount").inputValue(),"invalid","failed record keeps input for the same invoice");
  assert.equal(await at("confirmed").isChecked(),true);
  await at("amount").fill("25");
  await at("voidPanel").locator("summary").click();
  await at("voidBy").fill("First invoice reviewer");
  await at("voidReason").fill("First invoice cancellation note");
  await at("voidConfirmed").check();
  await selectLedger(first);
  assert.equal(await at("reference").inputValue(),"FIRST-INVOICE-ONLY","same selected ledger keeps input");
  await search.fill("KEYBOARD-QA");
  assert.equal(await at("confirmed").isChecked(),true,"filter does not switch ledger");
  await selectLedger(second,true);
  for(const id of ["amount","method","reference","voidBy","voidReason"])assert.equal(await at(id).inputValue(),"",id+" must not cross invoices");
  assert.equal(await at("confirmed").isChecked(),false,"payment confirmation belongs to selected invoice");
  assert.equal(await at("voidConfirmed").isChecked(),false,"cancellation confirmation belongs to selected invoice");
  await at("record").press("Enter");
  await page.getByText("Confirm the actual transaction first.",{exact:true}).waitFor();
  assert.match(await at("detailBalance").textContent(),/^Outstanding: USD 80\.00/);
  assert.equal(await page.getByText("No confirmed transactions.",{exact:true}).isVisible(),true);
  await search.fill("not-a-real-qa-invoice");
  assert.equal(await rows.count(),0);
  assert.equal(await activeId(),"search");
  await search.fill("");
  assert.equal(await rows.count(),2);
  assert.equal(await activeId(),"search");
  await selectLedger(first);
  assert.equal(await page.getByText("No confirmed transactions.",{exact:true}).isVisible(),true);
  assert.deepEqual(errors,[]);
  assert.deepEqual(outside,[]);
  console.log("Invoice tracker selection: different invoice clears pending payment and cancellation; a failed record on the same invoice keeps input.");
  return {width:360,twoInvoices:true,pointerSwitchTested:true,ledgerDraftBoundToSelectedInvoice:true,explicitActivationFocusesLedgerHeading:true,visibleHeadingFocus:true,nextTabEntersLedger:true,filterPreservesFocus:true,balancesUnchanged:true,externalRequests:0};
 }finally{await context.close()}
}

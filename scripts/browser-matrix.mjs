import {checkCreditFeedback} from "./check-credit-feedback.mjs";
import {checkR51LinkSafeguards} from "./check-r51-link-safeguards.mjs";
import {checkStableRecoveryBridge} from "./check-stable-recovery-bridge.mjs";
import {checkStableRowsRealBrowser} from "./check-stable-rows-activation.mjs";
import {checkStableLinkedQuoteWriter} from "./check-stable-linked-quote-writer.mjs";
import {checkOperationTypeSwitch} from "./check-operation-type-switch.mjs";
import {checkInvoiceCalculatorKeyboard} from "./check-invoice-calculator-keyboard.mjs";
import assert from "node:assert/strict";
import {checkPurchaseApproverFeedback} from "./check-purchase-approver-feedback.mjs";
import {checkProformaPrint} from "./check-proforma-print.mjs";
import {checkCreditNoteOffline} from "./check-credit-note-offline.mjs";
import {checkSalesReceiptAddKeyboard} from "./check-sales-receipt-add-keyboard.mjs";
import {checkTrackerLedgerKeyboard} from "./check-tracker-ledger-keyboard.mjs";
import {checkManualPaymentDuplicates} from "./check-manual-payment-duplicate.mjs";
import {checkTemplatePreviewKeyboard} from "./check-template-preview-keyboard.mjs";
import {checkDueDateA11y} from "./check-due-date-a11y.mjs";
import {checkMovingHoursHelper} from "./check-moving-hours-helper.mjs";
import {checkHotelQuantityUX} from "./check-hotel-quantity-ux.mjs";
import {checkRoofQuoteQuantity} from "./check-roof-quote-quantity.mjs";
import {checkIndustrySelectWidth} from "./check-industry-select-width.mjs";
import {createServer} from "node:http";
import {readFile,mkdir,writeFile} from "node:fs/promises";
import {resolve,extname} from "node:path";
import {chromium,firefox,webkit} from "playwright";
const mime={".html":"text/html; charset=utf-8",".css":"text/css; charset=utf-8",".mjs":"text/javascript; charset=utf-8",".pdf":"application/pdf",".docx":"application/vnd.openxmlformats-officedocument.wordprocessingml.document",".xlsx":"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"};
async function start(dir,port){
 const root=resolve(dir),server=createServer(async(req,res)=>{try{
 const url=new URL(req.url,"http://localhost"),p=resolve(root,"."+url.pathname+(url.pathname.endsWith("/")?"index.html":""));if(!p.startsWith(root+"/"))throw Error("path");
 const b=await readFile(p),ext=extname(p);res.writeHead(200,{"Content-Type":mime[ext]||"application/octet-stream","Content-Security-Policy":"default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'","X-Robots-Tag":"noindex, nofollow","Referrer-Policy":"no-referrer"});res.end(b)
 }catch{res.writeHead(404);res.end()}});
 await new Promise((ok,fail)=>{server.once("error",fail);server.listen(port,ok)});return server;
}
const servers=[],records=[],out="artifacts/browser";await mkdir(out,{recursive:true});
let engineName=null,engineVersion=null,phase="start preview servers";
const progressPath=out+"/browser-matrix-progress.json";
async function recordProgress(status,failure=null){
 // This report is separate from the final, full-matrix success artifact.
 await writeFile(progressPath,JSON.stringify({status,completedEngines:records.map(r=>r.engine),activeEngine:engineName,activeVersion:engineVersion,phase,records,...(failure?{failure}:{} )},null,2));
}
const representative=["/invoice-generator/","/invoice/auto-repair/","/rent-receipt/","/purchase-order/","/invoice-tracker/","/invoice-templates/","/invoice-calculator/"];
const luminance=hex=>{const rgb=hex.match(/../g).map(x=>parseInt(x,16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);return rgb[0]*.2126+rgb[1]*.7152+rgb[2]*.0722};
const contrast=(a,b)=>{const [x,y]=[luminance(a),luminance(b)].sort((x,y)=>y-x);return (x+.05)/(y+.05)};
const palette=[["light text","182438","FFFFFF",4.5],["light muted","526176","FFFFFF",4.5],["primary text","FFFFFF","0E766E",4.5],["dark text","E9EFF7","182437",4.5],["dark muted","AAB9CB","182437",4.5],["light focus","0E766E","FFFFFF",3],["dark focus","63D7C5","182437",3],["light input border","64748B","FFFFFF",3],["dark input border","94A3B8","182437",3]].map(([name,a,b,min])=>({name,ratio:contrast(a,b),min}));
for(const p of palette)assert.ok(p.ratio>=p.min,p.name);
try{
 servers.push(await start("dist/public-preview",4173),await start("dist/private-preview",4174),await start("dist/site",0));
 const assembled="http://localhost:"+servers[2].address().port;
 for(const [name,engine] of [["chromium",chromium],["firefox",firefox],["webkit",webkit]]){
  engineName=name;engineVersion=null;phase="launch";
  console.log("Browser matrix starting: "+name);
  const b=await engine.launch({headless:true});try{
   engineVersion=b.version();phase="representative routes, editor storage and downloads";
   const ctx=await b.newContext({viewport:{width:430,height:932},acceptDownloads:true,reducedMotion:"reduce"}),page=await ctx.newPage(),errors=[],outside=[];
   page.on("pageerror",e=>errors.push(String(e)));page.on("request",r=>{if(!/^http:\/\/localhost:417[34]\//.test(r.url())&&!r.url().startsWith("blob:"))outside.push(r.url())});page.on("dialog",d=>d.accept());
   const checks=[];
   for(const [kind,port,paths] of [["public",4173,["/",...representative]],["private",4174,representative]]){
    for(const path of paths){
     const res=await page.goto("http://localhost:"+port+path);assert.equal(res.status(),200,name+" "+path);
     for(const width of [430,720,1440]){
      await page.setViewportSize({width,height:932});
      const size=await page.evaluate(()=>({scroll:document.documentElement.scrollWidth,view:innerWidth}));
      assert.ok(size.scroll<=size.view+1,name+" "+kind+path+" "+width+" overflow");checks.push({kind,path,width});
     }
     await page.setViewportSize({width:430,height:932});
     await page.locator(".skip-link").focus();await page.keyboard.press("Enter");
     assert.equal(await page.evaluate(()=>document.activeElement.id),"main-content",name+" skip link "+path);
     const menu=page.locator(kind==="public"?".mobile-nav > summary":".workspace-menu > summary");
     await menu.focus();await page.keyboard.press("Enter");assert.equal(await menu.locator("..").getAttribute("open"),"",name+" "+path+" menu");
     assert.ok(await menu.locator("..").locator("nav a").first().isVisible());await page.keyboard.press("Enter");
    }
   }
   await page.goto("http://localhost:4174/invoice-generator/");
   await page.locator("#business").fill("QA Business");await page.locator("#customer").fill("QA Customer");await page.locator("#number").fill("MATRIX-QA");
   await page.locator('[data-key="description"]').fill("Labor");await page.locator('[data-key="quantity"]').fill("3");await page.locator('[data-key="price"]').fill("19.99");await page.locator('[data-key="taxRate"]').fill("8.25");
   assert.equal(await page.locator("#totals dd").last().textContent(),"USD 64.92");
   await page.locator("#theme").click();assert.equal(await page.locator("#theme").getAttribute("aria-pressed"),"true");
   assert.equal(await page.locator("#business").evaluate(e=>getComputedStyle(e).fontSize),"16px");
   await page.locator("#business").focus();assert.ok(await page.locator("#business").evaluate(e=>getComputedStyle(e).outlineStyle!=="none"));
   await page.screenshot({path:out+"/matrix-"+name+"-dark-430.png",fullPage:true});
   await page.locator("#theme").click();
   await page.locator('[data-key="price"]').fill("invalid");assert.equal(await page.locator("#docx").isDisabled(),true);assert.ok((await page.locator("#error[role=alert]").textContent()).trim());
   await page.locator('[data-key="price"]').fill("19.99");await page.locator("#save").click();await page.waitForFunction(()=>document.querySelector("#status").textContent.includes("Draft saved"));
   await page.reload();await page.locator("#restore").click();await page.waitForFunction(()=>document.querySelector("#status").textContent.includes("Draft restored"));assert.equal(await page.locator("#number").inputValue(),"MATRIX-QA");
   for(const [id,magic] of [["docx","PK"],["xlsx","PK"],["pdf","%PDF"]]){
    const [dl]=await Promise.all([page.waitForEvent("download"),page.locator("#"+id).click()]);assert.equal(await dl.failure(),null);const bytes=await readFile(await dl.path());assert.equal(bytes.subarray(0,magic.length).toString(),magic);
   }
   assert.deepEqual(errors,[],name+" page errors");assert.deepEqual(outside,[],name+" external requests");
   phase="checkIndustrySelectWidth";
   const industrySelectWidth=await checkIndustrySelectWidth(b,assembled);
   phase="checkRoofQuoteQuantity";
   const roofQuoteQuantity=await checkRoofQuoteQuantity(b,assembled);
   phase="checkHotelQuantityUX";
   const hotelQuantityUX=await checkHotelQuantityUX(b,assembled);
   phase="checkMovingHoursHelper";
   const movingHoursHelper=await checkMovingHoursHelper(b,assembled);
   phase="checkDueDateA11y";
   const dueDateA11y=await checkDueDateA11y(b,assembled);
   phase="checkTemplatePreviewKeyboard";
   const templatePreviewKeyboard=await checkTemplatePreviewKeyboard(b,assembled);
   phase="checkTrackerLedgerKeyboard";
   const trackerLedgerKeyboard=await checkTrackerLedgerKeyboard(b,assembled);
   phase="checkManualPaymentDuplicates";
   const manualPaymentDuplicates=await checkManualPaymentDuplicates(b,assembled);
   phase="checkSalesReceiptAddKeyboard";
   const salesReceiptAddKeyboard=await checkSalesReceiptAddKeyboard(b,assembled);
   phase="checkCreditNoteOffline";
   const creditNoteOffline=name==="chromium"?await checkCreditNoteOffline(b,assembled):null;
   phase="checkProformaPrint";
   const proformaPrint=name==="chromium"?await checkProformaPrint(b,assembled,out):null;
   phase="checkPurchaseApproverFeedback";
   const purchaseApproverFeedback=await checkPurchaseApproverFeedback(b,assembled);
   phase="checkInvoiceCalculatorKeyboard";
   const invoiceCalculatorKeyboard=await checkInvoiceCalculatorKeyboard(b,assembled);
   phase="checkOperationTypeSwitch";
   const operationTypeSwitch=await checkOperationTypeSwitch(b,assembled);
   phase="checkCreditFeedback";
   const creditFeedback=await checkCreditFeedback(b,assembled);
   phase="checkR51LinkSafeguards";
   await checkR51LinkSafeguards(b,assembled);
   phase="checkStableRowsRealBrowser";
   await checkStableRowsRealBrowser(b,assembled);
   phase="checkStableRecoveryBridge";
   const stableRecoveryBridge=await checkStableRecoveryBridge(b,assembled);
   phase="checkStableLinkedQuoteWriter";
   const stableLinkedQuoteWriter=await checkStableLinkedQuoteWriter(b,assembled);
   records.push({r51LinkedCleaningQuote:true,stableRowActivation:true,stableRecoveryBridge,stableLinkedQuoteWriter,engine:name,version:b.version(),checks,industrySelectWidth,roofQuoteQuantity,hotelQuantityUX,movingHoursHelper,dueDateA11y,templatePreviewKeyboard,trackerLedgerKeyboard,manualPaymentDuplicates,salesReceiptAddKeyboard,creditNoteOffline,proformaPrint,purchaseApproverFeedback,invoiceCalculatorKeyboard,operationTypeSwitch,creditFeedback,saveRestore:true,downloads:["docx","xlsx","pdf"],invalidInputRejected:true,keyboardMenu:true,skipLink:true,darkTheme:true});
   phase="close context";await ctx.close();
  }finally{await b.close()}
  phase="engine completed";await recordProgress("in_progress");
 }
 await writeFile(out+"/browser-matrix.json",JSON.stringify({records,palette,limitations:["Linux Playwright engines, not real Edge/Safari or mobile devices","720px viewport reflow is not actual 200% browser zoom","Representative paths only; no full WCAG certification"]},null,2));
 phase="complete";await recordProgress("passed");
 console.log("Three-engine representative matrix: "+records.reduce((n,r)=>n+r.checks.length,0)+" viewport checks plus editor storage/export and keyboard smoke.");
}catch(error){
 // The original assertion still fails the job. Preserve earlier engines and
 // the exact failing stage even when the final success artifact is not written.
 const failure={name:error?.name??"Error",message:String(error?.message??error)};
 console.error("Browser matrix failed:",JSON.stringify({engine:engineName,version:engineVersion,phase,...failure}));
 try{await recordProgress("failed",failure)}catch(reportError){console.error("Could not write matrix failure evidence:",reportError)}
 throw error;
}finally{await Promise.all(servers.map(s=>new Promise(ok=>s.close(ok))))}

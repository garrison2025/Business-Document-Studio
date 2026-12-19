import assert from "node:assert/strict";

// Assert the first usable state, not merely the eventual document-type preset.
export async function checkSettlementRouteStartup(browser,base){
 const records=[];
 const routes=[
  ["/receipt-generator/","receipt"],["/cash-receipt/","cash"],
  ["/rent-receipt/","rent"],["/sales-receipt/","sales"],["/credit-note/","credit"],
  ["/credit-note/?lang=es-US","credit"],
  ["/receipt-generator/?lang=es-US&lang=es-US","receipt"],
 ];
 for(const [path,preset] of routes){
  const context=await browser.newContext({viewport:{width:390,height:844}});
  try{
   const page=await context.newPage(),errors=[],requests=[];
   await page.addInitScript(()=>{
    const open=IDBFactory.prototype.open;
    window.settlementStorageOpens=0;
    IDBFactory.prototype.open=function(...args){window.settlementStorageOpens++;return open.apply(this,args)};
   });
   page.on("pageerror",error=>errors.push(String(error)));
   page.on("request",request=>requests.push(request.url()));
   const response=await page.goto(base+"/workspace"+path);
   assert.equal(response?.status(),200,path);
   assert.match(response.headers()["x-robots-tag"],/noindex.*nofollow/);
   assert.equal(await page.locator("#stKind").inputValue(),preset,"Wrong settlement at window.load: "+path);
   const state=await page.evaluate(()=>({
    label:document.getElementById("stAmountLabel").textContent,
    sections:["cash","rent","sales","credit"].filter(kind=>!document.getElementById(kind+"Fields").hidden),
    exportDisabled:["stWord","stExcel","stPrint"].every(id=>document.getElementById(id).disabled),
    databaseOpens:window.settlementStorageOpens,ready:document.readyState,
   }));
   assert.deepEqual(state,{
    label:preset==="credit"?"Credit amount":"Amount received",
    sections:preset==="receipt"?[]:[preset],exportDisabled:true,databaseOpens:0,ready:"complete",
   },path);
   assert.ok(requests.every(url=>url.startsWith(base+"/")&&!url.includes("/workspace/p83/")),path+" loaded an unrelated tool");
   assert.deepEqual(errors,[]);
   records.push({path,preset,atWindowLoad:true,localDatabaseOpens:0});
  }finally{await context.close()}
 }
 const es=await browser.newContext({viewport:{width:390,height:844}});
 let release;
 try{
  const page=await es.newPage(),errors=[];
  page.on("pageerror",error=>errors.push(String(error)));
  const paused=new Promise(resolve=>{release=resolve});
  await page.route("**/workspace/p83/mount.mjs",async request=>{await paused;await request.continue()});
  const response=await page.goto(base+"/workspace/receipt-generator/?lang=es-US",{waitUntil:"domcontentloaded"});
  assert.equal(response?.status(),200);
  await page.locator("#receipt-es-loading").waitFor({state:"visible"});
  assert.deepEqual(await page.locator("#stKind").evaluate(select=>{
   const main=select.closest("main");
   select.focus();
   return {inert:main.inert,busy:main.getAttribute("aria-busy"),focused:document.activeElement===select};
  }),{inert:true,busy:"true",focused:false},"Spanish dispatch briefly permitted editing an English receipt");
  release();
  await page.locator("#sample").waitFor({state:"visible"});
  assert.equal(await page.locator("html").getAttribute("lang"),"es-US");
  assert.equal(await page.locator("#stEditor").count(),0,"English settlement mounted over P83");
  assert.equal(await page.locator("#pdf").isDisabled(),true);
  assert.deepEqual(errors,[]);
 }finally{release?.();await es.close()}
 return {legacy:records,pausedSpanishEntryInert:true,explicitSpanishRouteOnly:true};
}

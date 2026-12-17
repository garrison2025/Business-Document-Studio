import assert from "node:assert/strict";
import {createServer} from "node:http";
import {readFile} from "node:fs/promises";
import {extname,resolve} from "node:path";
import {chromium} from "playwright";
const root=resolve("dist/site");
const routes=JSON.parse(await readFile("src/config/routes.json","utf8"));
const headers=Object.fromEntries((await readFile(root+"/_headers","utf8")).trim().split("\n").slice(1).map(s=>{
 const i=s.indexOf(":");return [s.slice(0,i).trim(),s.slice(i+1).trim()];
}));
const type={".html":"text/html; charset=utf-8",".css":"text/css",".mjs":"text/javascript",".docx":"application/vnd.openxmlformats-officedocument.wordprocessingml.document",".xlsx":"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",".pdf":"application/pdf"};
const server=createServer(async(req,res)=>{
 try{
  const p=new URL(req.url,"http://local").pathname.replace(/\/$/,"/index.html"),f=resolve(root,"."+p);
  assert.ok(f.startsWith(root+"/"));
  const bytes=await readFile(f);res.writeHead(200,{...headers,"Content-Type":type[extname(f)]||"application/octet-stream"}).end(bytes);
 }catch{if(!res.headersSent)res.writeHead(404,{...headers,"Content-Type":"text/html"});res.end()}
});
await new Promise(r=>server.listen(0,"127.0.0.1",r));
const base="http://127.0.0.1:"+server.address().port;
let browser;
try{
 browser=await chromium.launch(process.env.BDS_CHROMIUM_PATH?{executablePath:process.env.BDS_CHROMIUM_PATH}:{});
 const ctx=await browser.newContext({viewport:{width:390,height:844}}),p=await ctx.newPage();
 const bad=[],errors=[],external=[],post=[],leaked=[];
 p.on("pageerror",e=>errors.push(e.message));
 p.on("response",r=>{if(r.status()>=400&&!r.url().endsWith("/favicon.ico"))bad.push(r.url())});
 p.on("request",r=>{
  const u=r.url();if(!u.startsWith(base+"/")&&!u.startsWith("blob:"))external.push(u);
  if(r.method()!=="GET"||r.postData())post.push(u);
  if(/SYNTHQA|Synthetic/i.test(u))leaked.push(u);
 });
 await p.goto(base+"/");
 await p.getByRole("link",{name:"Open workspace",exact:true}).click();assert.equal(p.url(),base+"/workspace/");
 const rootMenu=p.locator(".workspace-menu > summary");await rootMenu.click();
 await p.getByRole("link",{name:"Public tool directory",exact:true}).click();assert.equal(p.url(),base+"/");
 for(const {path} of routes){
  const publicResponse=await p.goto(base+path);
  assert.equal(publicResponse.status(),200,path);
  assert.equal(publicResponse.headers()["x-robots-tag"],"noindex, nofollow",path);
  assert.match(publicResponse.headers()["content-security-policy"],/connect-src 'none'/);
  assert.equal(await p.locator("script").count(),0,path);
  const link=p.getByRole("link",{name:"Open in workspace",exact:true});
  const expected="/workspace"+path;
  assert.equal(await link.getAttribute("href"),expected,path);
  const response=await p.goto(base+expected);
  assert.equal(response.status(),200,expected);
  assert.equal(response.headers()["x-robots-tag"],"noindex, nofollow",expected);
  await p.locator("nav[aria-label='Workspace tools']").waitFor({state:"attached"});
  assert.equal(await p.locator('nav[aria-label="Workspace tools"] a').first().getAttribute("href"),"/",expected);
  assert.equal(await p.locator('nav[aria-label="Workspace tools"] a').filter({hasText:/^Back to this tool$/}).getAttribute("href"),path,expected);
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,expected+" mobile overflow");
  for(const source of await p.locator("script[src]").evaluateAll(els=>els.map(x=>x.src)))assert.ok(source.startsWith(base+"/workspace/"),source);
 }
 await p.setViewportSize({width:320,height:540});
 for(const kind of ["purchase-order","delivery-note"]){
  await p.goto(base+"/workspace/"+kind+"/");
  const library=p.locator("#opLibrary > summary"),save=p.locator("#opSave");
  const initialOption=await p.locator("#opSaved option").elementHandle();
  await library.focus();await p.keyboard.press("Enter");
  // Opening the disclosure queues an async IndexedDB list refresh; the save button starts enabled.
  await p.waitForFunction(option=>!option.isConnected&&document.querySelector("#opLibrary").open&&!document.querySelector("#opSave").disabled,initialOption);
  await initialOption.dispose();
  await save.evaluate(el=>scrollBy(0,el.getBoundingClientRect().top-innerHeight+85));
  await save.focus();assert.equal(await save.evaluate(el=>el===document.activeElement),true,kind+" save keyboard focus");
  await p.keyboard.press("Enter");
  await p.waitForFunction(()=>document.querySelector("#opLibraryStatus").textContent.startsWith("Required for this draft:"));
  assert.deepEqual(await p.locator("#opLibraryStatus").evaluate(el=>{
   const area=el.getBoundingClientRect();return {focus:el===document.activeElement,visible:area.top>=0&&area.bottom<=innerHeight};
  }),{focus:true,visible:true},kind+" validation feedback");
  assert.equal(await p.evaluate(()=>import("/workspace/operation-store.mjs").then(m=>m.listOperations()).then(rows=>rows.length)),0);
 }
 for(const [path,rootId,addId,defaultDescription] of [
  ["/workspace/purchase-order/","opLines","opAdd",""],
  ["/workspace/delivery-note/","opLines","opAdd",""],
  ["/workspace/invoice/hvac/","indLines","indAdd","Diagnostic visit"]
 ]){
  await p.goto(base+path);
  const rows=p.locator("#"+rootId),descriptions=rows.locator('[data-key="description"]');
  assert.equal(await descriptions.first().inputValue(),defaultDescription,path);
  await descriptions.first().fill("First QA item");
  for(const value of ["Middle QA item","Last QA item"]){
   await p.locator("#"+addId).press("Enter");
   await descriptions.last().fill(value);
  }
  for(const [index,value] of [[1,"Last QA item"],[1,"First QA item"],[0,defaultDescription]]){
   await rows.locator("button").nth(index).press("Enter");
   assert.deepEqual(await p.evaluate(()=>{
    const field=document.activeElement,area=field.getBoundingClientRect();
    return {key:field.dataset.key,value:field.value,visible:area.top>=0&&area.bottom<=innerHeight};
   }),{key:"description",value,visible:true},path+" keyboard line deletion focus");
  }
  await p.keyboard.insertText("Additional QA text");
  assert.equal((await descriptions.first().inputValue()).includes("Additional QA text"),true,path+" keyboard can continue typing");
 }
 await p.setViewportSize({width:390,height:844});
 await p.goto(base+"/invoice-templates/");
 const [publicFile]=await Promise.all([p.waitForEvent("download"),p.getByRole("link",{name:"Download Classic DOCX",exact:true}).click()]);
 assert.equal(publicFile.suggestedFilename(),"invoice-classic.docx");
 await p.goto(base+"/invoice-generator/");
 await p.getByRole("link",{name:"Open in workspace",exact:true}).click();assert.equal(p.url(),base+"/workspace/invoice-generator/");
 await p.locator(".workspace-menu > summary").click();
 await p.getByRole("link",{name:"Back to this tool",exact:true}).click();assert.equal(p.url(),base+"/invoice-generator/");
 await p.getByRole("link",{name:"Open in workspace",exact:true}).click();p.on("dialog",d=>d.accept());
 await p.locator("#main-content:not([inert])").waitFor();
 assert.equal(await p.locator("#kind").inputValue(),"invoice");
 for(const [id,v] of [["business","Synthetic QA"],["customer","Synthetic Contact"],["number","SYNTHQA-1"]])await p.locator("#"+id).fill(v);
 await p.locator('[data-key="description"]').fill("Local test line");await p.locator('[data-key="price"]').fill("93.50");
 await p.setViewportSize({width:320,height:540});
 const lineDescriptions=p.locator('#items [data-key="description"]');
 for(const value of ["Temporary QA line","Next QA line"]){await p.locator("#add").press("Enter");await lineDescriptions.last().fill(value)}
 for(const [index,value] of [[1,"Next QA line"],[1,"Local test line"],[0,""]]){
  await p.locator('#items button[aria-label="Remove line item"]').nth(index).press("Enter");
  assert.deepEqual(await p.evaluate(()=>{
   const field=document.activeElement,area=field.getBoundingClientRect();
   return {key:field.dataset.key,value:field.value,visible:area.top>=0&&area.bottom<=innerHeight};
  }),{key:"description",value,visible:true},"keyboard line deletion focus");
 }
 await p.keyboard.insertText("Local test line");assert.equal(await lineDescriptions.first().inputValue(),"Local test line");
 await p.locator('[data-key="price"]').fill("93.50");
 await p.setViewportSize({width:390,height:844});
 assert.equal(await p.locator("#number").inputValue(),"SYNTHQA-1");
 assert.equal(await p.locator("#totals > div:last-child dd").textContent(),"USD 93.50");
 await p.locator("#save").click();await p.waitForFunction(()=>document.querySelector("#status").textContent.includes("Draft saved"));
 await p.reload();await p.locator("#main-content:not([inert])").waitFor();await p.locator("#restore").click();await p.waitForFunction(()=>document.querySelector("#status").textContent.includes("Draft restored"));
 assert.equal(await p.locator("#number").inputValue(),"SYNTHQA-1");
 assert.equal(await p.locator("#totals > div:last-child dd").textContent(),"USD 93.50");
 await ctx.setOffline(true);
 for(const [id,ext] of [["docx","docx"],["xlsx","xlsx"],["pdf","pdf"]]){
  const [d]=await Promise.all([p.waitForEvent("download"),p.locator("#"+id).click()]);
  assert.equal(d.suggestedFilename(),"SYNTHQA-1."+ext);
  const b=await readFile(await d.path());assert.equal(b.subarray(0,ext==="pdf"?5:2).toString(),ext==="pdf"?"%PDF-":"PK");
 }
 const draftContext=await browser.newContext({viewport:{width:390,height:844}});
 try{
  const [current,stale]=await Promise.all([draftContext.newPage(),draftContext.newPage()]);
  const draftPage="/workspace/invoice-generator/";
  for(const tab of [current,stale]){
   await tab.goto(base+draftPage);
   await tab.locator("#main-content:not([inert])").waitFor();
   await tab.locator("#restore").click();
   await tab.waitForFunction(()=>document.querySelector("#status").textContent==="No saved draft.");
  }
  const setDraft=async(tab,number,price)=>{
   for(const [id,value] of [["business","Synthetic QA"],["customer","Synthetic customer"],["number",number]])await tab.locator("#"+id).fill(value);
   await tab.locator('#items [data-key="description"]').first().fill("Synthetic line");
   await tab.locator('#items [data-key="price"]').first().fill(price);
  };
  const draftValue=tab=>tab.evaluate(async()=>{
   const {tx}=await import("/workspace/document-store.mjs");
   return tx(["workspace"],"readonly",(t,req,done)=>req(t.objectStore("workspace").get("current"),done));
  });
  await setDraft(current,"SYNTHQA-NEWER","72.50");
  await current.locator("#save").click();
  await current.waitForFunction(()=>document.querySelector("#status").textContent==="Draft saved on this device.");
  const newest=await draftValue(current);
  assert.equal(newest.number,"SYNTHQA-NEWER");assert.equal(newest.lines[0].price,"72.50");
  await setDraft(stale,"SYNTHQA-OLDER-FORM","25.75");
  await stale.locator("#save").click();
  await stale.waitForFunction(()=>document.querySelector("#status").textContent.startsWith("Save failed: The saved quick draft changed"));
  assert.deepEqual(await draftValue(current),newest,"stale Save must not write");
  await stale.locator("#clear").click();
  await stale.waitForFunction(()=>document.querySelector("#status").textContent.startsWith("Delete failed: The saved quick draft changed"));
  assert.deepEqual(await draftValue(current),newest,"stale Delete must not write");
  assert.equal(await stale.locator("#number").inputValue(),"SYNTHQA-OLDER-FORM");
  assert.equal(await stale.locator("#totals dd").last().textContent(),"USD 25.75");
  stale.once("dialog",d=>d.accept());await stale.locator("#restore").click();
  await stale.waitForFunction(()=>document.querySelector("#status").textContent==="Draft restored.");
  assert.equal(await stale.locator("#number").inputValue(),"SYNTHQA-NEWER");
  stale.once("dialog",d=>d.accept());await stale.locator("#clear").click();
  await stale.waitForFunction(()=>document.querySelector("#status").textContent==="Saved draft deleted.");
  assert.equal(await draftValue(current),undefined,"explicit observed Delete still works");
 }finally{await draftContext.close()}

 // Industry tools have their own drafts and auto-save implementation.
 const interruptedIndustry=await browser.newContext({viewport:{width:390,height:740}});
 try{
  const draft=await interruptedIndustry.newPage();
  const industryRoute=base+"/workspace/invoice/hvac/", serial=draft.locator('#indFields [data-key="serial"]'),notes=draft.locator("#indNotes");
  const notice=draft.locator("#indLibraryStatus"),auto=draft.locator("#indAutoSave");
  await draft.goto(industryRoute);await draft.locator("#indLibrary > summary").click();
  for(const [id,text] of [["indBusiness","Synthetic HVAC contractor"],["indCustomer","Synthetic customer"],["indNumber","SYNTHQA-HVAC-STORAGE"],["indNotes","Saved HVAC notes"]])await draft.locator("#"+id).fill(text);
  await serial.fill("SYNTHQA-SERIAL-BEFORE");
  await draft.locator('#indLines [data-key="price"]').first().fill("87.25");
  const save=async()=>{await draft.locator("#indSave").click();await notice.getByText("Industry document saved.",{exact:true}).waitFor()};
  await save();const id=await draft.locator("#indSaved").inputValue();assert.ok(id);
  const read=()=>draft.evaluate(async id=>(await (await import("/workspace/document-store.mjs")).listDocuments()).find(r=>r.id===id),id);
  const before=await read();assert.equal(before.industryInput.fields.serial,"SYNTHQA-SERIAL-BEFORE");
  await auto.check();
  // One native IndexedDB operation fails in this empty test profile; don't fill storage.
  await draft.evaluate(id=>{
   const store=IDBObjectStore.prototype,put=store.put;
   store.put=function(value){
    if(this.name==="documents"&&value.id===id){store.put=put;throw new DOMException("Synthetic HVAC write interruption","QuotaExceededError")}
    return put.apply(this,arguments);
   };
  },id);
  await serial.fill("SYNTHQA-SERIAL-AFTER");await notes.fill("Unsaved HVAC notes");
  await draft.locator("#indAutoStatus").getByText(/Automatic save stopped.*Synthetic HVAC write interruption/).waitFor();
  assert.equal(await auto.isChecked(),false);assert.deepEqual(await read(),before);
  const rejectedReload=[],onDialog=async d=>{rejectedReload.push(d.type());await d.dismiss()};
  draft.on("dialog",onDialog);
  try{await draft.reload({waitUntil:"domcontentloaded",timeout:5500})}
  catch(e){if(!rejectedReload.includes("beforeunload")||!/ERR_ABORTED|Timeout/.test(e.message))throw e}
  finally{draft.off("dialog",onDialog)}
  assert.deepEqual(rejectedReload,["beforeunload"],"industry refresh must warn after a failed automatic save");
  assert.equal(await serial.inputValue(),"SYNTHQA-SERIAL-AFTER");assert.equal(await notes.inputValue(),"Unsaved HVAC notes");
  await save();const after=await read();assert.equal(after.revision,before.revision+1);
  const permittedReload=[],catchWarning=async d=>{permittedReload.push(d.type());await d.accept()};
  draft.on("dialog",catchWarning);
  try{await draft.reload({waitUntil:"domcontentloaded"})}finally{draft.off("dialog",catchWarning)}
  assert.deepEqual(permittedReload,[],"successful retry clears the warning");
  await draft.locator("#indLibrary > summary").click();await draft.locator("#indSaved").selectOption(id);
  draft.once("dialog",d=>d.accept());await draft.locator("#indOpen").click();
  await notice.getByText("Industry document opened.",{exact:true}).waitFor();
  assert.equal(await serial.inputValue(),"SYNTHQA-SERIAL-AFTER");assert.equal(await notes.inputValue(),"Unsaved HVAC notes");
  assert.deepEqual(await read(),after);
  assert.deepEqual(await draft.evaluate(()=>import("/workspace/tracker-store.mjs").then(m=>m.allInvoices())),[]);
  console.log("HVAC draft retry survives refresh after automatic save interruption.");
 }finally{await interruptedIndustry.close()}
 assert.deepEqual({bad,errors,external,post,leaked},{bad:[],errors:[],external:[],post:[],leaked:[]});
 console.log("70 public + 70 workspace HTTP 200/noindex; public DOCX; synthetic USD 93.50 saved/reloaded, then offline DOCX/XLSX/PDF; no external requests.");
}finally{await browser?.close();server.close()}

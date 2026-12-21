import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const route="/workspace/estimate/cleaning/", day="2025-12-19";
const dbName="bds-private-tracker", r51={scope:"r51-cleaning-linked-quote",generation:5}, stable={scope:"bds-stable-row-allocation",generation:6};
const draft={path:"/estimate/cleaning/",number:"SYNTH-LINK-EST",business:"Fictional business",customer:"Fictional customer",date:day,target:"2025-12-30",currency:"USD",fields:{site:"Fictional room",cycle:"One-time",rooms:"",area:"",scope:"Synthetic charges"},scope:"Synthetic only",notes:"",mode:"items",discount:"0.01",inclusive:false,progressTax:"0",lines:[{category:"rooms",description:"Fictional taxable",quantity:"1",price:"1.05",source:"manual",taxRate:"10"},{category:"windows",description:"Fictional untaxed",quantity:"1",price:"1.05",source:"manual",taxRate:"0"}]};
const status=(p,id,text)=>p.waitForFunction(({id,text})=>document.getElementById(id)?.textContent.includes(text),{id,text});
const state=p=>p.evaluate(async()=>{
 const {listDocuments}=await import("/workspace/document-store.mjs");
 const {allInvoices}=await import("/workspace/tracker-store.mjs");
 const docs=await listDocuments(), ledger=await allInvoices();
 return {docs,ledger};
});
const dl=async(p,id)=>{const [file]=await Promise.all([p.waitForEvent("download"),p.locator("#"+id).click()]);assert.equal(await file.failure(),null);return readFile(await file.path());};
const open=async(p,id)=>{if((await p.locator("#indLibrary").getAttribute("open"))===null)await p.locator("#indLibrary > summary").click();await p.locator("#indSaved").selectOption(id);p.once("dialog",d=>d.accept());await p.locator("#indOpen").click();await status(p,"indLibraryStatus","Industry document opened.");};
export async function checkStableLinkedQuoteWriter(browser,base){
 const origin=new URL(base);assert.match(origin.hostname,/^(localhost|127\.0\.0\.1|\[::1\])$/);
 const c=await browser.newContext({acceptDownloads:true,serviceWorkers:"block",viewport:{width:390,height:844},timezoneId:"UTC"});
 try{
  const p=await c.newPage();await p.clock.setFixedTime(new Date(day+"T12:00:00Z"));await p.goto(origin.origin+route);
  const seeded=await p.evaluate(async ({dbName,day,draft,r51,stable})=>{
   const m=await import("/workspace/document-store.mjs");
   const version=()=>indexedDB.databases().then(x=>x.find(y=>y.name===dbName)?.version);
   const up=(from,to,marker,key)=>new Promise((resolve,reject)=>{
    const r=indexedDB.open(dbName,to);
    r.onupgradeneeded=e=>{if(e.oldVersion!==from){r.transaction.abort();return;}r.transaction.objectStore("workspace").add(marker,key);};
    r.onblocked=()=>reject(Error("Synthetic workspace fixture blocked."));r.onerror=()=>reject(r.error);r.onsuccess=()=>{r.result.close();resolve();};
   });
   const estimate=await m.saveIndustry(draft);if(await version()!==4)throw Error("Expected actual legacy V4 fixture.");
   await up(4,5,r51,"r51Generation");
   const initial=await m.deriveIndustryDocument(estimate,"/quote/cleaning/",day);
   const quote=await m.saveIndustry({...initial.industryInput,number:"SYNTH-LINK-QUOTE"},initial);
   await up(5,6,stable,"stableRowGeneration");return {estimate,quote};
  },{dbName,day,draft,r51,stable});
  await p.reload();await open(p,seeded.quote.id);
  assert.match(await p.locator("#indPaper .op-total").innerText(),/USD 2\.19/);
  await p.evaluate(()=>{window.syntheticWriterPuts=[];for(const method of ["put","add","delete","clear"]){const original=IDBObjectStore.prototype[method];IDBObjectStore.prototype[method]=function(...args){window.syntheticWriterPuts.push({method,store:this.name,rev:args[0]?.revision??null});return Reflect.apply(original,this,args);};}});
  const baseline=await state(p);assert.deepEqual(baseline.ledger,[]);
  await p.locator("#indStableQuoteReview").click();await status(p,"indStableQuoteStatus","All line amounts match.");
  assert.match(await p.locator("#indStableQuoteStatus").innerText(),/USD 2\.19 → USD 2\.19/);
  p.once("dialog",d=>d.dismiss());await p.locator("#indStableQuoteConfirm").click();await status(p,"indStableQuoteStatus","Review canceled.");
  assert.deepEqual(await state(p),baseline);assert.deepEqual(await p.evaluate(()=>window.syntheticWriterPuts),[]);
  await p.locator("#indStableQuoteReview").click();await status(p,"indStableQuoteStatus","All line amounts match.");
  p.once("dialog",d=>d.accept());await p.locator("#indStableQuoteConfirm").click();await status(p,"indStableQuoteStatus","Review confirmed");
  assert.deepEqual(await state(p),baseline);assert.deepEqual(await p.evaluate(()=>window.syntheticWriterPuts),[]);
  await p.locator("#indSave").click();await status(p,"indLibraryStatus","Industry document saved.");
  const promoted=(await state(p)).docs.find(x=>x.id===seeded.quote.id);
  assert.equal(promoted.revision,seeded.quote.revision+1);assert.equal(promoted.document.allocationMode,"stable-line-id-v1");
  assert.equal(promoted.status,"draft");assert.equal(promoted.quoteLifecycle,undefined);assert.equal(promoted.sourceDocumentId,seeded.estimate.id);assert.equal(promoted.sourceRevision,seeded.estimate.revision);
  assert.deepEqual(promoted.industryHistory.at(-1).input,seeded.quote.industryInput);
  assert.deepEqual(await p.evaluate(()=>window.syntheticWriterPuts),[{method:"put",store:"documents",rev:promoted.revision}]);
  const ids=promoted.document.lines.map(l=>l.id);
  await p.locator("#indStableQuoteRows").selectOption(ids[0]);await p.locator("#indStableQuoteMoveDown").click();
  assert.match(await p.locator("#indPaper .op-total").innerText(),/USD 2\.19/);
  assert.deepEqual((await state(p)).docs.find(x=>x.id===seeded.quote.id),promoted);
  await p.locator("#indSave").click();await status(p,"indLibraryStatus","Industry document saved.");
  const after=await state(p),qu=after.docs.find(x=>x.id===seeded.quote.id);
  assert.deepEqual(qu.document.lines.map(l=>l.id),ids.slice().reverse());assert.equal(qu.revision,promoted.revision+1);
  assert.deepEqual(after.ledger,[]);assert.deepEqual(after.docs.find(x=>x.id===seeded.estimate.id),seeded.estimate);
  await p.reload();await open(p,qu.id);assert.match(await p.locator("#indPaper .op-total").innerText(),/USD 2\.19/);
  for(const id of ["indWord","indExcel"]){const f=await dl(p,id);assert.equal(f.readUInt32LE(0),0x04034b50);assert.ok(f.includes("2.19"));assert.ok(f.indexOf("Fictional untaxed")<f.indexOf("Fictional taxable"));}
  await p.evaluate(()=>{window.print=()=>{window.syntheticPrinted=document.querySelector("#indPaper").innerText;};});
  await p.locator("#indPrint").click();assert.match(await p.evaluate(()=>window.syntheticPrinted),/USD 2\.19/);
  await p.goto(origin.origin+"/workspace/stable-recovery-bridge/");
  const complete=JSON.parse((await dl(p,"stableRecoveryComplete")).toString("utf8"));
  const library=JSON.parse((await dl(p,"stableRecoveryLibrary")).toString("utf8"));
  assert.equal(complete.generation,6);assert.equal(library.schemaVersion,6);
  assert.deepEqual(complete.stores.documents.find(x=>x[0]===qu.id)[1],qu);assert.deepEqual(library.documents.find(x=>x.id===qu.id),qu);
  assert.deepEqual(complete.stores.invoices,[]);assert.deepEqual(library.invoices,[]);
  await p.goto(origin.origin+route+"?r51=recover");
  assert.deepEqual(JSON.parse((await dl(p,"r51RecoveryExport")).toString("utf8")),complete);
  assert.deepEqual(JSON.parse((await dl(p,"r51RecoveryDocumentBackup")).toString("utf8")),library);
  return {stableLinkedWriter:true,totalBefore:"2.19",totalAfter:"2.19",noWriteBeforeSave:true,readOnlyFiles:4,officeDownloads:2,printSnapshot:true,ledgerEntries:0};
 }finally{await c.close();}
}

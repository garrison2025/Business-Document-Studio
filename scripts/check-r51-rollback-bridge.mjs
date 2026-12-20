import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";

const path="/workspace/estimate/cleaning/",studio="/workspace/invoice-generator/",dbName="bds-private-tracker",day="2025-12-19";
const draft={path:"/estimate/cleaning/",number:"QA-R51-BRIDGE",business:"Fictional company",customer:"Synthetic customer",date:day,target:"2025-12-31",currency:"USD",
 fields:{site:"Fictional reading room",cycle:"One-time",rooms:"3",area:"",scope:"Rooms, windows and carpet"},scope:"Synthetic only",notes:"Saved v4 before rollback",mode:"items",discount:"0",inclusive:false,progressTax:"0",
 lines:[["rooms","Rooms","1","30","profile"],["windows","Windows","4","8","manual"],["carpet","Carpet","2","25","manual"]].map(([category,description,quantity,price,source])=>({category,description,quantity,price,source,taxRate:"0"}))};
const bridge=(p,state)=>p.waitForFunction(v=>document.documentElement.dataset.r51BridgeMode===v,state);
const database=p=>p.evaluate(async n=>(await indexedDB.databases()).find(e=>e.name===n)?.version,dbName);
const feedback=(p,id,text)=>p.waitForFunction(({id,text})=>document.getElementById(id)?.textContent.includes(text),{id,text});
async function download(p,id){const [f]=await Promise.all([p.waitForEvent("download"),p.locator("#"+id).click()]);return readFile(await f.path())}

// Native cross-engine witness for production Bridge A alone. V5 records below are
// synthetic fixtures installed by the test harness, never by this deployment.
export async function checkR51RollbackBridge(browser,base){
 const ctx=await browser.newContext({viewport:{width:390,height:820},acceptDownloads:true});
 await ctx.addInitScript(()=>{
  window.bridgeTransactions=[];const before=IDBDatabase.prototype.transaction;
  IDBDatabase.prototype.transaction=function(...args){window.bridgeTransactions.push(args[1]??"readonly");return before.apply(this,args)};
  window.bridgeOpens=[];const open=IDBFactory.prototype.open;
  IDBFactory.prototype.open=function(...args){window.bridgeOpens.push(args);return open.apply(this,args)};
 });
 try{
  const p=await ctx.newPage();let requests=[];p.on("request",r=>requests.push(new URL(r.url()).pathname));
  let arrive,release;const firstRequest=new Promise(r=>{arrive=r}),held=new Promise(r=>{release=r});
  await p.route(base+"/workspace/studio.mjs",async r=>{arrive();await held;await r.continue()},{times:1});
  const fresh=p.goto(base+"/workspace/");await firstRequest;
  try{
   assert.equal(await database(p),undefined);assert.deepEqual(await p.evaluate(()=>window.bridgeTransactions),[]);
   assert.deepEqual(await p.evaluate(()=>window.bridgeOpens),[],"The bridge must not open/create a genuinely missing database");
   const field=p.locator("#business"),initial=await field.inputValue();
   assert.equal(await p.locator("main").evaluate(e=>e.hidden&&e.inert),true);
   assert.equal(await field.evaluate(e=>{e.focus();return document.activeElement===e}),false);
   await p.keyboard.type("Premature synthetic edit");assert.equal(await field.inputValue(),initial);
  }finally{release()}
  await fresh;await bridge(p,"legacy");await p.waitForFunction(async n=>(await indexedDB.databases()).some(x=>x.name===n&&x.version===4),dbName);
  assert.ok((await p.evaluate(()=>window.bridgeOpens)).some(([n,gen])=>n===dbName&&gen===4),"Only the real legacy editor initializes V4");
  await p.locator("#business").fill("Ready synthetic legacy edit");assert.equal(await p.locator("#business").inputValue(),"Ready synthetic legacy edit");
  await p.goto(base+path);await bridge(p,"legacy");
  const source=await p.evaluate(async draft=>{
   const store=await import("/workspace/document-store.mjs");const seed=await store.saveIndustry(draft);await store.saveWorkspaceTheme("dark");return seed;
  },draft);
  await p.locator("#indLibrary > summary").click();await p.locator(`#indSaved option[value="${source.id}"]`).waitFor({state:"attached"});
  await p.locator("#indSaved").selectOption(source.id);p.once("dialog",d=>d.accept());await p.locator("#indOpen").click();await feedback(p,"indLibraryStatus","Industry document opened.");
  assert.match(await p.locator("#indPaper").innerText(),/USD 172\.00/);
  const word=await download(p,"indWord");assert.equal(word.readUInt32LE(0),0x04034b50);
  await p.goto(base+studio);await bridge(p,"legacy");await p.locator("#documentPanel > summary").click();await p.waitForFunction(()=>document.querySelector("#theme:enabled")&&document.querySelector("#importDocumentBackup:enabled"));
  const old=await download(p,"exportDocumentBackup"),legacy=JSON.parse(old);
  assert.equal(legacy.schemaVersion,4);assert.equal(legacy.settings.theme,"dark");assert.deepEqual(legacy.documents,[source]);
  const recipient=await browser.newContext({viewport:{width:390,height:820},acceptDownloads:true});
  try{
   const oldImport=await recipient.newPage();await oldImport.goto(base+studio);await bridge(oldImport,"legacy");
   await oldImport.evaluate(()=>{window.bridgeLibraryToggled=false;document.querySelector("#documentPanel").addEventListener("toggle",()=>{window.bridgeLibraryToggled=true;},{once:true});});
   await oldImport.locator("#documentPanel > summary").click();
   await oldImport.waitForFunction(()=>window.bridgeLibraryToggled&&document.querySelector("#theme:enabled")&&document.querySelector("#importDocumentBackup:enabled"));
   const artifact={name:"fictional-r51-v4.json",mimeType:"application/json",buffer:old};
   oldImport.once("dialog",d=>d.dismiss());await oldImport.locator("#documentBackupFile").setInputFiles(artifact);
   await feedback(oldImport,"backupImportStatus","Import canceled. No saved data changed.");
   assert.deepEqual(await oldImport.evaluate(()=>import("/workspace/document-store.mjs").then(m=>m.listDocuments())),[]);
   oldImport.once("dialog",d=>d.accept());await oldImport.locator("#documentBackupFile").setInputFiles(artifact);
   await feedback(oldImport,"backupImportStatus","Backup imported: 1 documents, 0 tracker invoices");
   assert.deepEqual(await oldImport.evaluate(()=>import("/workspace/document-store.mjs").then(m=>m.listDocuments())),[source]);
   assert.equal(await database(oldImport),4);
  }finally{await recipient.close()}
  assert.equal(await database(p),4);

  const fixture=await p.evaluate(async ({source,day,dbName})=>{
   const {deriveIndustry}=await import("/workspace/r51-bridge-recovery/core/industry-workflow.mjs");
   const {r51GenerationStamp,R51_MARKER_KEY}=await import("/workspace/r51-bridge-recovery/core/r51-storage-compat.mjs");
   const quote=deriveIndustry(source,"/quote/cleaning/","synthetic-r51-bridge-private-quote",day);
   await new Promise((ok,fail)=>{
    const r=indexedDB.open(dbName,5);r.onerror=()=>fail(r.error);r.onblocked=()=>fail(Error("Unexpected held V4 fixture"));
    r.onupgradeneeded=()=>{r.transaction.objectStore("workspace").add(r51GenerationStamp(),R51_MARKER_KEY);r.transaction.objectStore("documents").add(quote)};
    r.onsuccess=()=>{r.result.close();ok()};
   });
   return quote;
  },{source,day,dbName});
  requests=[];await p.goto(base+studio);await bridge(p,"recovery");
  assert.equal(await p.locator("main input,main select,main textarea,#indSave,#r51Enable").count(),0);
  assert.ok(requests.filter(u=>u.startsWith("/workspace/")&&/\.m?js$/.test(u)).every(u=>u==="/workspace/r51-bridge-start.mjs"||u.startsWith("/workspace/r51-bridge-recovery/")));
  assert.ok(requests.includes("/workspace/r51-bridge-recovery/r51-workspace-ui.mjs"),"must load only the recovery graph");
  assert.deepEqual(await p.evaluate(()=>window.bridgeTransactions),["readonly"]);
  const recoveryBytes=await download(p,"r51RecoveryExport"),whole=JSON.parse(recoveryBytes),library=JSON.parse(await download(p,"r51RecoveryDocumentBackup"));
  assert.deepEqual(await p.evaluate(()=>window.bridgeTransactions),["readonly","readonly","readonly"]);
  assert.equal(whole.generation,5);assert.equal(whole.stores.invoices.length,0);assert.equal(library.schemaVersion,5);assert.equal(library.invoices.length,0);
  assert.deepEqual(library.documents.find(x=>x.id===fixture.id),fixture);assert.deepEqual(library.documents.find(x=>x.id===source.id),source);
  assert.match(await p.locator("#r51BridgeBootStatus").innerText(),/Other open tabs are not closed/);
  const direct=await p.evaluate(async draft=>{try{const m=await import("/workspace/document-store.mjs");await m.saveIndustry({...draft,number:"SYNTHETIC-DIRECT-REFUSAL"});return "unexpected old write";}catch(e){return e.name}},draft);
  assert.equal(direct,"VersionError");
  assert.deepEqual(await download(p,"r51RecoveryExport"),recoveryBytes);
  await p.evaluate(n=>new Promise((ok,fail)=>{const r=indexedDB.open(n,5);r.onerror=()=>fail(r.error);r.onsuccess=()=>{const db=r.result,tx=db.transaction("workspace","readwrite");tx.objectStore("workspace").delete("r51Generation");tx.oncomplete=()=>{db.close();ok()};tx.onabort=()=>fail(tx.error)}}),dbName);
  await p.reload();await bridge(p,"blocked");assert.equal(await p.locator("main").evaluate(e=>e.hidden&&e.inert),true);assert.equal(await database(p),5);
  assert.deepEqual(await p.evaluate(()=>window.bridgeTransactions),["readonly"]);
  await p.evaluate(n=>new Promise((ok,fail)=>{const r=indexedDB.open(n,6);r.onerror=()=>fail(r.error);r.onsuccess=()=>{r.result.close();ok()}}),dbName);
  await p.reload();await bridge(p,"blocked");assert.equal(await database(p),6);assert.deepEqual(await p.evaluate(()=>window.bridgeTransactions),[]);
  await checkCatalogProbe(browser,base);
  return {v4LegacyArchive:4,stampedV5Recovery:5,knownUnrecognizedV6Stops:true,noWriteRecovery:true,noOpenForMissingCatalog:true,unsupportedCatalogFailsClosed:true,currentGenerationAfterCatalogRace:true,noOpenAfterDeletionBeforeExport:true,externalDeletionDuringNativeOpenAborts:true};
 }finally{await ctx.close()}
}

async function checkCatalogProbe(browser,base){
 for(const catalog of ["missing API","invalid version zero"]){
  const ctx=await browser.newContext(),p=await ctx.newPage();
  try{
   await p.addInitScript(({catalog,dbName})=>{
    const native=IDBFactory.prototype.open;window.opened=[];
    IDBFactory.prototype.open=function(...args){window.opened.push(args);return native.apply(this,args)};
    Object.defineProperty(indexedDB,"databases",{value:catalog==="missing API"?undefined:async()=>[{name:dbName,version:0}],configurable:true});
   },{catalog,dbName});
   const seen=[];p.on("request",r=>seen.push(new URL(r.url()).pathname));
   await p.goto(base+studio);await bridge(p,"blocked");
   if(catalog==="missing API")assert.match(await p.locator("#r51BridgeBootStatus").innerText(),/Update this browser without clearing site data/);
   assert.equal(await p.locator("main").evaluate(e=>e.hidden&&e.inert),true);assert.deepEqual(await p.evaluate(()=>window.opened),[]);
   assert.ok(!seen.includes("/workspace/studio.mjs"));
  }finally{await ctx.close()}
 }
 const ctx=await browser.newContext({acceptDownloads:true});
 try{
  const old=await ctx.newPage();await old.goto(base+studio);await bridge(old,"legacy");
  const seed=await old.evaluate(async draft=>(await import("/workspace/document-store.mjs")).saveIndustry(draft),draft);
  const race=await ctx.newPage(),seen=[];race.on("request",r=>seen.push(new URL(r.url()).pathname));
  await race.addInitScript(n=>{
   const catalog=indexedDB.databases.bind(indexedDB),open=IDBFactory.prototype.open;
   window.appOpens=[];window.openEvents=[];
   IDBFactory.prototype.open=function(...args){
    window.appOpens.push(args);const req=open.apply(this,args);
    req.addEventListener("upgradeneeded",e=>window.openEvents.push(["upgrade",e.oldVersion]));
    req.addEventListener("error",()=>window.openEvents.push(["error",req.error?.name]));
    return req;
   };
   let hold=true;
   indexedDB.databases=async()=>{const rows=await catalog();if(!hold)return rows;hold=false;window.catalogBeforeUpgrade=rows.find(x=>x.name===n)?.version;await new Promise(ok=>{window.releaseOldCatalog=ok});return rows};
  },dbName);
  let nav=race.goto(base+studio);
  await race.waitForFunction(()=>window.catalogBeforeUpgrade===4);
  try{
   await old.evaluate(async n=>{
    const {r51GenerationStamp,R51_MARKER_KEY}=await import("/workspace/r51-bridge-recovery/core/r51-storage-compat.mjs");
    await new Promise((ok,fail)=>{const r=indexedDB.open(n,5);r.onerror=()=>fail(r.error);r.onblocked=()=>fail(Error("Synthetic catalog race could not upgrade"));r.onupgradeneeded=()=>r.transaction.objectStore("workspace").add(r51GenerationStamp(),R51_MARKER_KEY);r.onsuccess=()=>{r.result.close();ok()}});
   },dbName);
  }finally{await race.evaluate(()=>window.releaseOldCatalog())}
  await nav;await bridge(race,"recovery");assert.ok(!seen.includes("/workspace/studio.mjs"));
  const archive=JSON.parse(await download(race,"r51RecoveryExport"));assert.equal(archive.generation,5);assert.deepEqual(archive.stores.documents.map(x=>x[1]),[seed]);
  const originalCount=await race.evaluate(()=>window.appOpens.length);let unexpectedDownloads=0;race.on("download",()=>unexpectedDownloads++);
  await eraseSyntheticDb(old);
  await race.locator("#r51RecoveryExport").click();await feedback(race,"r51RecoveryStatus","Nothing was created, upgraded or reset.");
  assert.equal(unexpectedDownloads,0);assert.equal(await race.evaluate(()=>window.appOpens.length),originalCount);
  assert.ok([undefined,0].includes(await database(race)),"No persistent workspace after the synthetic external deletion");

  // Recreate only the isolated test data, then deliberately remove it between
  // a positive read-only catalog result and the native open on the export click.
  await old.goto(base+studio);await bridge(old,"legacy");
  await old.evaluate(async draft=>{await (await import("/workspace/document-store.mjs")).saveIndustry({...draft,number:"QA-R51-CATALOG-SECOND"})},draft);
  await old.evaluate(async n=>{
   const {r51GenerationStamp,R51_MARKER_KEY}=await import("/workspace/r51-bridge-recovery/core/r51-storage-compat.mjs");
   await new Promise((ok,fail)=>{const r=indexedDB.open(n,5);r.onerror=()=>fail(r.error);r.onblocked=()=>fail(Error("Synthetic recovery race could not upgrade"));r.onupgradeneeded=()=>r.transaction.objectStore("workspace").add(r51GenerationStamp(),R51_MARKER_KEY);r.onsuccess=()=>{r.result.close();ok()}});
  },dbName);
  await race.evaluate(n=>{
   const catalog=indexedDB.databases.bind(indexedDB);let hold=true;
   indexedDB.databases=async()=>{const rows=await catalog();if(!hold)return rows;hold=false;window.recoveryCatalogBeforeDelete=rows.find(x=>x.name===n)?.version;await new Promise(ok=>{window.releaseExportCatalog=ok});return rows};
  },dbName);
  const clicksBefore=await race.evaluate(()=>({opens:window.appOpens.length,events:window.openEvents.length}));
  await race.locator("#r51RecoveryExport").click();await race.waitForFunction(()=>window.recoveryCatalogBeforeDelete===5);
  try{await eraseSyntheticDb(old)}finally{await race.evaluate(()=>window.releaseExportCatalog())}
  await feedback(race,"r51RecoveryStatus","Nothing was created, upgraded or reset.");
  await race.waitForFunction(n=>window.openEvents.slice(n).some(e=>e[0]==="error"&&e[1]==="AbortError"),clicksBefore.events);
  assert.equal(await race.evaluate(()=>window.appOpens.length),clicksBefore.opens+1);
  assert.ok((await race.evaluate(n=>window.openEvents.slice(n),clicksBefore.events)).some(e=>e[0]==="upgrade"&&e[1]===0),"Observed the native provisional create event before abort");
  assert.equal(unexpectedDownloads,0);assert.ok([undefined,0].includes(await database(race)),"The unavoidable race never commits a native workspace");
 }finally{await ctx.close()}
}
function eraseSyntheticDb(page){return page.evaluate(n=>new Promise((ok,fail)=>{const r=indexedDB.deleteDatabase(n);r.onsuccess=()=>ok();r.onerror=()=>fail(r.error);r.onblocked=()=>fail(Error("Synthetic deletion still has an open connection"))}),dbName)}

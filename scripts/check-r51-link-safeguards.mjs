import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";

const dbName="bds-private-tracker",entry="/workspace/estimate/cleaning/",path="/quote/cleaning/",day="2025-12-19";
const draft={path:"/estimate/cleaning/",number:"SYNTHQA-R51-ESTIMATE",business:"Synthetic A",customer:"Synthetic B",
 date:day,target:"2025-12-30",currency:"USD",fields:{site:"Fictional reading room",cycle:"One-time",rooms:"3",area:"",scope:"Rooms, windows and carpet"},
 scope:"Synthetic scope only",notes:"Existing estimate",mode:"items",discount:"0",inclusive:false,progressTax:"0",
 lines:[["rooms","Rooms","1","30","profile"],["windows","Windows","4","8","manual"],["carpet","Carpet","2","25","manual"]].map(([category,description,quantity,price,source])=>({category,description,quantity,price,source,taxRate:"0"}))};
const docs=p=>p.evaluate(()=>import("/workspace/document-store.mjs").then(m=>m.listDocuments()));
const version=p=>p.evaluate(async n=>(await indexedDB.databases()).find(x=>x.name===n)?.version,dbName);
const status=(p,v)=>p.waitForFunction(s=>document.querySelector("#r51Status")?.textContent.includes(s),v);
const lib=(p,v)=>p.waitForFunction(s=>document.querySelector("#indLibraryStatus")?.textContent.includes(s),v);
const activate=async p=>{p.once("dialog",x=>x.accept());await p.locator("#r51Enable").click()};
async function prepare(p){
 await p.locator("#r51Prepare").click();await status(p,"Verified 2 documents");
 const [file]=await Promise.all([p.waitForEvent("download"),p.locator("#r51Download").click()]);
 const filename=await file.path(),raw=await readFile(filename,"utf8");
 const saved=JSON.parse(raw);assert.equal(saved.generation,4);assert.equal(saved.stores.documents.length,2);
 await p.locator("#r51File").setInputFiles(filename);await status(p,"Ready.");
 return {filename,raw};
}

export async function checkR51LinkSafeguards(browser,base){
 await checkNoCreateEdges(browser,base);
 const ctx=await browser.newContext({viewport:{width:390,height:844},acceptDownloads:true});
 let libraryRaw;
 try{
  const p=await ctx.newPage();await p.goto(base+entry);
  assert.equal(await p.locator('script[src="/workspace/r51-bridge-start.mjs"]').count(),0,"R51 active build must not load the previous A writer fence wrapper");
  const source=await p.evaluate(async ({draft,day})=>{
   const m=await import("/workspace/document-store.mjs");
   const first=await m.saveIndustry(draft);
   const estimate=await m.saveIndustry({...draft,notes:"Synthetic estimate revision"},first);
   const invoice=await m.deriveIndustryDocument(estimate,"/invoice/cleaning/",day);
   return {estimate,invoice};
  },{draft,day});
  await p.locator("#indLibrary > summary").click();
  await p.locator(`#indSaved option[value="${source.estimate.id}"]`).waitFor({state:"attached"});
  await p.locator("#indSaved").selectOption(source.estimate.id);
  p.once("dialog",x=>x.accept());await p.locator("#indOpen").click();await lib(p,"Industry document opened.");

  const old=await ctx.newPage();await old.goto(base+entry);
  const held=await old.evaluate(async n=>{
   window.r51Old=await new Promise((resolve,reject)=>{const r=indexedDB.open(n,4);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)});
   window.r51Old.onversionchange=()=>{}; // Exercise the genuine blocked branch with an existing legacy connection.
   return window.r51Old.version;
  },dbName);assert.equal(held,4);
  await prepare(p);await activate(p);await status(p,"Another tab is still open");
  await p.locator("#r51Cancel").click();await status(p,"No cleaning quote was saved");
  await old.evaluate(()=>window.r51Old.close());
  assert.equal((await docs(p)).length,2); // this reads only after any aborted upgrade request ahead of it
  assert.equal(await version(p),4);

  const pre=await prepare(p);await activate(p);
  await p.locator(`#indConvertTarget option[value="${path}"]`).waitFor({state:"attached"});
  assert.equal(await version(p),5);
  const v4Blocked=await old.evaluate(n=>new Promise(resolve=>{
   const r=indexedDB.open(n,4);r.onerror=()=>resolve(r.error?.name);r.onsuccess=()=>{r.result.close();resolve("unexpected older success")};
  }),dbName);
  assert.equal(v4Blocked,"VersionError");assert.equal((await docs(p)).length,2);
  await p.locator("#indConvertTarget").selectOption(path);await p.locator("#indConvertTarget").focus();
  await p.keyboard.press("Tab");assert.equal(await p.evaluate(()=>document.activeElement.id),"indConvert");
  p.once("dialog",x=>x.accept());await p.keyboard.press("Enter");await lib(p,"Linked industry draft created.");
  await p.locator("#indNumber").fill("SYNTHQA-R51-QUOTE");
  await p.locator("#indSave").click();await lib(p,"Industry document saved.");
  assert.match(await p.locator("#indPaper").innerText(),/USD 172\.00/);
  for(const [button,ext] of [["indWord","docx"],["indExcel","xlsx"]]){
   const [file]=await Promise.all([p.waitForEvent("download"),p.locator("#"+button).click()]);
   assert.equal(file.suggestedFilename(),"SYNTHQA-R51-QUOTE."+ext);
   const bytes=await readFile(await file.path());
   assert.equal(bytes.readUInt32LE(0),0x04034b50);
   assert.ok(bytes.includes("Fictional reading room")&&bytes.includes("172.00"));
  }
  const list=await docs(p),quote=list.find(r=>r.kind==="quote");
  assert.equal(quote.sourceDocumentId,source.estimate.id);
  assert.equal(quote.sourceRevision,source.estimate.revision);
  assert.notEqual(quote.id,source.estimate.id);assert.deepEqual(quote.industryInput.fields,source.estimate.industryInput.fields);
  assert.deepEqual(list.find(r=>r.id===source.estimate.id),source.estimate);
  assert.deepEqual(list.find(r=>r.id===source.invoice.id),source.invoice);
  assert.deepEqual(await p.evaluate(()=>import("/workspace/tracker-store.mjs").then(m=>m.allInvoices())),[]);
  await p.reload();await p.locator("#indLibrary > summary").click();
  await p.locator(`#indSaved option[value="${quote.id}"]`).waitFor({state:"attached"});
  await p.locator("#indSaved").selectOption(quote.id);p.once("dialog",x=>x.accept());await p.locator("#indOpen").click();await lib(p,"Industry document opened.");
  assert.equal(await p.locator("#indNumber").inputValue(),"SYNTHQA-R51-QUOTE");
  await p.setViewportSize({width:320,height:844});
  const at320=await p.evaluate(()=>({width:innerWidth,scroll:document.documentElement.scrollWidth}));
  if(at320.scroll>at320.width){
   const geometry=await p.evaluate(async()=>{
    const fixed=[
     ["html","html"],["body","body"],["main","main"],["editor","#indEditor"],["library","#indLibrary"],
     ["saved-label","label:has(>#indSaved)"],["saved","#indSaved"],["convert-label","label:has(>#indConvertTarget)"],["convert","#indConvertTarget"],
     ["path-label","label:has(>#indPath)"],["path","#indPath"],["activation","#r51Activation"],["status","#indLibraryStatus"],
     ["preview","#indPreview"],["paper","#indPaper"],["table","#indPaper table"]
    ];
    const measure=(key,e)=>{
     if(!e||!e.getClientRects().length)return null;
     const r=e.getBoundingClientRect();return [key,Math.round(r.left),Math.round(r.right),e.clientWidth,e.scrollWidth];
    };
    function snapshot(){
     const nodes=fixed.map(([key,q])=>measure(key,document.querySelector(q)));
     document.querySelectorAll(".industry-line").forEach((row,i)=>{
      if(i<3)for(const [key,q] of [["category","select[data-key='category']"],["quantity","select[data-key='source']"]]){
       const el=row.querySelector(q);nodes.push(measure(key+"-"+i,el),measure(key+"-label-"+i,el?.parentElement));
      }
     });
     return {width:innerWidth,scroll:document.documentElement.scrollWidth,nodes:nodes.filter(Boolean)};
    }
    const first=snapshot(),twoFrames=await new Promise(done=>{
     const h=setTimeout(()=>done(false),250);
     requestAnimationFrame(()=>requestAnimationFrame(()=>{clearTimeout(h);done(true)}));
    });
    return {first,twoFrames,after:snapshot()};
   });
   console.warn("R51 320px WebKit geometry [selector,left,right,client,scroll] "+JSON.stringify(geometry));
  }
  assert.equal(at320.scroll<=at320.width,true,"linked cleaning quote 320px width");
  await p.goto(base+entry+"?r51=recover");
  const [out]=await Promise.all([p.waitForEvent("download"),p.locator("#r51RecoveryDocumentBackup").click()]);
  libraryRaw=await readFile(await out.path(),"utf8");
  const restored=JSON.parse(libraryRaw);
  assert.equal(restored.schemaVersion,5);assert.equal(restored.invoices.length,0);
  assert.deepEqual(restored.documents.find(r=>r.id===quote.id),quote);
  assert.equal(await p.locator("#indEditor").count(),0);
  assert.equal(await readFile(pre.filename,"utf8"),pre.raw);
  console.log("R51 native: legacy block/cancel/reopen gate, keyboard linked $172 quote, real DOCX/XLSX, 320px, and read-only recovery passed.");
 }finally{await ctx.close()}
 await ordinaryRestore(browser,base,libraryRaw);
}

async function ordinaryRestore(browser,base,raw){
 const ctx=await browser.newContext({viewport:{width:390,height:844},acceptDownloads:true});
 try{
  const p=await ctx.newPage();await p.goto(base+entry);
  const prior=await p.evaluate(async ({draft,day})=>{
   const m=await import("/workspace/document-store.mjs"),g=await import("/workspace/r51-generation.mjs");
   const seed=await m.saveIndustry({...draft,number:"SYNTHQA-R51-OTHER",notes:"Unrelated synthetic draft to preserve"});
   await m.saveWorkspaceTheme("dark");
   const recovery=await g.prepareCleaningQuoteRecovery(day);
   await g.activateCleaningQuoteWorkspace(await g.verifyDownloadedCleaningQuoteRecovery(recovery,recovery.raw,day));
   return {seed,backup:await m.exportDocumentBackup(day)};
  },{draft,day});
  await p.goto(base+"/workspace/invoice-generator/");
  await p.locator("#documentPanel > summary").click();
  await p.waitForFunction(()=>document.querySelector('#importDocumentBackup:enabled')&&document.querySelector('#theme:enabled'));
  const upload={name:"synthetic-r51-document-library.json",mimeType:"application/json",buffer:Buffer.from(raw)};
  const feedback=text=>p.waitForFunction(value=>document.querySelector("#backupImportStatus")?.textContent.includes(value),text);
  const previous=()=>p.evaluate(()=>import("/workspace/document-store.mjs").then(m=>m.previousWorkspaceBackup()));
  p.once("dialog",d=>d.dismiss());await p.locator("#documentBackupFile").setInputFiles(upload);
  await feedback("Import canceled. No saved data changed.");
  assert.deepEqual(await docs(p),[prior.seed]);assert.equal(await previous(),undefined);
  p.once("dialog",d=>d.accept());await p.locator("#documentBackupFile").setInputFiles(upload);
  await feedback("Backup imported: 3 documents, 0 tracker invoices");
  assert.equal(await previous(),prior.backup);
  const actual=await docs(p);assert.equal(actual.length,4);
  for(const r of [...JSON.parse(raw).documents,prior.seed])assert.deepEqual(actual.find(x=>x.id===r.id),r);
  const [file]=await Promise.all([p.waitForEvent("download"),p.locator("#exportDocumentBackup").click()]);
  const backup=JSON.parse(await readFile(await file.path(),"utf8"));
  assert.equal(backup.schemaVersion,5);assert.equal(backup.settings.theme,"dark");assert.equal(backup.invoices.length,0);
  assert.match(await p.locator("#documentStatus").innerText(),/theme \(version 5\).*workspace with linked cleaning quotes enabled/);
  console.log("R51 native: Cancel preserved recipient and no restore snapshot; explicit ordinary V5 restore, exact prior recovery, truthful versioned re-export and zero ledger passed.");
 }finally{await ctx.close()}
}

// Isolated native IDB checks: this never touches a live project or an existing profile.
async function checkNoCreateEdges(browser,base){
 const ctx=await browser.newContext({viewport:{width:390,height:844},acceptDownloads:true});
 try{
  await ctx.addInitScript(n=>{
   const open=indexedDB.open.bind(indexedDB);
   window.r51NativeOpens=[];window.r51Provisional=[];
   indexedDB.open=(...args)=>{
    const r=open(...args);
    if(args[0]===n){
     window.r51NativeOpens.push(args[1]??null);
     r.addEventListener("upgradeneeded",e=>window.r51Provisional.push(e.oldVersion));
    }
    return r;
   };
  },dbName);
  const p=await ctx.newPage(),downloads=[];
  p.on("download",d=>downloads.push(d.suggestedFilename()));
  await p.goto(base+entry+"?r51=recover");
  await p.locator("#r51RecoveryExport").click();
  await p.waitForFunction(()=>document.querySelector('#r51RecoveryStatus')?.textContent.includes('Nothing was created, upgraded or reset'));
  assert.equal(await p.locator('#indEditor').count(),0);
  assert.deepEqual(await p.evaluate(()=>window.r51NativeOpens),[]);
  assert.equal(await version(p),undefined);assert.deepEqual(downloads,[]);
  await p.evaluate(()=>Object.defineProperty(indexedDB,'databases',{configurable:true,value:undefined}));
  await p.locator("#r51RecoveryDocumentBackup").click();
  await p.waitForFunction(()=>document.querySelector('#r51RecoveryStatus')?.textContent.includes('Update this browser without clearing site data'));
  assert.deepEqual(await p.evaluate(()=>window.r51NativeOpens),[]);assert.deepEqual(downloads,[]);
  await p.goto(base+"/estimate/cleaning/");
  const observations=await p.evaluate(async ({dbName,draft,day})=>{
   const g=await import('/workspace/r51-generation.mjs'),store=await import('/workspace/document-store.mjs');
   const real=()=>IDBFactory.prototype.databases.call(indexedDB);
   const stamp=async()=>(await real()).find(x=>x.name===dbName)?.version;
   const set=fn=>Object.defineProperty(indexedDB,'databases',{configurable:true,value:fn});
   const restore=()=>delete indexedDB.databases;
   const remove=()=>new Promise((ok,fail)=>{
    const req=indexedDB.deleteDatabase(dbName);req.onsuccess=ok;req.onerror=()=>fail(req.error);req.onblocked=()=>fail(Error('synthetic connection not closed'));
   });
   const prepare=async()=>{
    const p=await g.prepareCleaningQuoteRecovery(day);
    return {raw:p.raw,ticket:await g.verifyDownloadedCleaningQuoteRecovery(p,p.raw,day)};
   };
   const attempt=promise=>promise.then(()=>"unexpected success",e=>e.message);
   await store.saveIndustry(draft);
   const before=await prepare(),controller=new AbortController();let release;
   set(()=>new Promise(r=>{release=r}));window.r51NativeOpens.length=0;
   const pending=attempt(g.activateCleaningQuoteWorkspace(before.ticket,{signal:controller.signal}));
   if(!release)throw Error('expected an independently held catalog');
   controller.abort();const canceled=await pending;
   restore();release(await real());await new Promise(r=>setTimeout(r,0));
   const cancelOpens=window.r51NativeOpens.slice();
   const unchanged=before.raw===(await g.prepareCleaningQuoteRecovery(day)).raw;
   const canceledVersion=await stamp();
   const empty=await prepare();await remove();window.r51NativeOpens.length=0;
   const missing=await attempt(g.activateCleaningQuoteWorkspace(empty.ticket));
   const missingOpens=window.r51NativeOpens.slice();const missingVersion=await stamp();
   await store.saveIndustry(draft);const race=await prepare();window.r51NativeOpens.length=0;window.r51Provisional.length=0;
   set(async()=>{const old=await real();await remove();return old});
   const raced=await attempt(g.activateCleaningQuoteWorkspace(race.ticket));restore();
   return {canceled,cancelOpens,unchanged,canceledVersion,missing,missingOpens,missingVersion,raced,raceOpens:window.r51NativeOpens.slice(),raceProvisional:window.r51Provisional.slice(),raceVersion:await stamp()};
  },{dbName,draft,day});
  assert.match(observations.canceled,/canceled or blocked/i);assert.deepEqual(observations.cancelOpens,[]);
  assert.equal(observations.unchanged,true);assert.equal(observations.canceledVersion,4);
  assert.match(observations.missing,/Nothing was created, upgraded or reset/i);assert.deepEqual(observations.missingOpens,[]);assert.equal(observations.missingVersion,undefined);
  assert.match(observations.raced,/Nothing was created, upgraded or reset/i);assert.deepEqual(observations.raceOpens,[5]);assert.deepEqual(observations.raceProvisional,[0]);
  assert.ok([undefined,0].includes(observations.raceVersion),"aborting the externally raced native open never commits a database version");
  console.log("R51 native B guard: missing or unsupported recovery stayed readonly/no-open, and cancellation, verified-then-missing, and deletion racing activation never committed storage.");
 }finally{await ctx.close()}
}

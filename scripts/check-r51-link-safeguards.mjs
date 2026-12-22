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
  assert.equal(await p.locator('#indPath option[data-r51-linked]').count(),0,"ordinary cleaning estimate does not use the linked quote's mobile CSS");
  assert.equal(await p.locator('.industry-line select[data-key="source"]').first().evaluate(e=>getComputedStyle(e.closest('label')).overflowX),"visible");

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
  const sources=p.locator('.industry-line select[data-key="source"]');
  assert.equal(await sources.count(),3);
  for(const width of [320,390]){
   await p.setViewportSize({width,height:844});
   const edge=await p.evaluate(()=>({scroll:document.documentElement.scrollWidth,width:innerWidth}));
   assert.equal(edge.scroll<=edge.width,true,`linked cleaning quote ${width}px width: ${edge.scroll}/${edge.width}`);
   const layout=await sources.evaluateAll(nodes=>nodes.map(select=>{
    const label=select.closest('label'),row=select.closest('.industry-line');
    const s=select.getBoundingClientRect(),l=label.getBoundingClientRect(),r=row.getBoundingClientRect();
    return {inLabel:s.left>=l.left&&s.right<=l.right,fullRow:l.left===r.left&&l.right===r.right,overflow:getComputedStyle(label).overflowX};
   }));
   assert.deepEqual(layout,Array.from({length:3},()=>({inLabel:true,fullRow:true,overflow:"hidden"})),`linked cleaning quote quantity confinement at ${width}px`);
  }
  await sources.first().focus();
  assert.equal(await sources.first().inputValue(),"profile");
  await p.keyboard.press("Tab");
  assert.equal(await p.evaluate(()=>document.activeElement.closest('.industry-line')?.querySelector('button')===document.activeElement),true,"keyboard exits the quantity select normally");
  assert.match(await p.locator("#indPaper").innerText(),/USD 172\.00/);
  await p.goto(base+entry+"?r51=recover");
  const [out]=await Promise.all([p.waitForEvent("download"),p.locator("#r51RecoveryDocumentBackup").click()]);
  libraryRaw=await readFile(await out.path(),"utf8");
  const restored=JSON.parse(libraryRaw);
  assert.equal(restored.schemaVersion,5);assert.equal(restored.invoices.length,0);
  assert.deepEqual(restored.documents.find(r=>r.id===quote.id),quote);
  assert.equal(await p.locator("#indEditor").count(),0);
  assert.equal(await readFile(pre.filename,"utf8"),pre.raw);
  console.log("R51 native: legacy block/cancel/reopen gate, keyboard linked $172 quote, real DOCX/XLSX, 320/390px contained quantity choice, and read-only recovery passed.");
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
  // Passive test-only evidence: a missing confirmation, a preflight error,
  // and the cancellation status must remain distinguishable after a timeout.
  const importEvents=[],append=e=>{if(importEvents.length<10)importEvents.push(e)};
  const short=value=>String(value??"").replace(/\s+/g," ").slice(0,200);
  p.on("pageerror",e=>append({event:"pageerror",name:e.name,message:short(e.message)}));
  await p.evaluate(()=>{
   const pane=document.querySelector("#documentPanel"),status=document.querySelector("#backupImportStatus"),file=document.querySelector("#documentBackupFile"),events=[];
   const add=e=>{if(events.length<16)events.push(e)};
   const current=()=>({open:pane?.open??null,importDisabled:document.querySelector("#importDocumentBackup")?.disabled??null,themeDisabled:document.querySelector("#theme")?.disabled??null,status:(status?.textContent??"").replace(/\s+/g," ").slice(0,200),hidden:status?.hidden??null});
   window.r51RestoreFeedback=()=>({current:current(),events});
   pane?.addEventListener("toggle",()=>add({event:"toggle",...current()}));
   file?.addEventListener("change",()=>add({event:"file-change",selected:file.files?.length??0,bytes:file.files?.[0]?.size??null,...current()}),{capture:true});
   if(status)new MutationObserver(()=>add({event:"status",...current()})).observe(status,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:["hidden"]});
  });
  // The ordinary picker intentionally omits the unrelated industry draft. Its
  // placeholder is rebuilt even when there are no ordinary documents. Observe
  // the actual post-toggle refresh without requiring an impossible menu option.
  const beforeRefresh=await p.locator("#savedDocument option").first().elementHandle();
  await p.locator("#documentPanel > summary").click();
  try{
   await p.waitForFunction(old=>!old.isConnected&&document.querySelector("#documentPanel").open&&document.querySelector("#importDocumentBackup:enabled")&&document.querySelector("#theme:enabled"),beforeRefresh);
  }finally{await beforeRefresh.dispose()}
  assert.equal(await p.locator("#savedDocument").locator("option").count(),1,"industry-only seed is absent from the ordinary picker");
  const upload={name:"synthetic-r51-document-library.json",mimeType:"application/json",buffer:Buffer.from(raw)};
  const feedback=async text=>{
   try{await p.waitForFunction(value=>document.querySelector("#backupImportStatus")?.textContent.includes(value),text);}
   catch(error){
    try{
     const view=await p.locator("#backupImportStatus").evaluate(()=>window.r51RestoreFeedback?.(),undefined,{timeout:1500});
     console.error("R51 ordinary restore feedback failure: "+JSON.stringify({expected:text,events:importEvents,view}));
    }catch(reportError){console.error("R51 ordinary restore trace unavailable:",short(reportError.message),JSON.stringify({expected:text,events:importEvents}));}
    throw error;
   }
  };
  const respond=action=>p.once("dialog",d=>{
   append({event:"dialog",action,type:d.type(),message:short(d.message())});
   return action==="dismiss"?d.dismiss():d.accept();
  });
  const previous=()=>p.evaluate(()=>import("/workspace/document-store.mjs").then(m=>m.previousWorkspaceBackup()));
  const selectBackup=async action=>{
   respond(action);
   const [chooser]=await Promise.all([p.waitForEvent("filechooser"),p.locator("#importDocumentBackup").click()]);
   await chooser.setFiles(upload);
  };
  await selectBackup("dismiss");
  await feedback("Import canceled. No saved data changed.");
  assert.deepEqual(await docs(p),[prior.seed]);assert.equal(await previous(),undefined);
  await selectBackup("accept");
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
   const factory=indexedDB, nativeOpen=factory.open, open=nativeOpen.bind(factory);
   window.r51NativeOpens=[];window.r51Provisional=[];
   let raceTrace=null;
   const traceOpen=(event,version,error)=>{if(raceTrace&&raceTrace.length<12)raceTrace.push({event,version,...(error?{error}:{} )})};
   const spy=(...args)=>{
    if(args[0]===n)traceOpen("open-enter",args[1]??null);
    let r;
    try{r=open(...args)}catch(error){
     if(args[0]===n)traceOpen("open-throw",args[1]??null,error?.name??"Error");
     throw error;
    }
    if(args[0]===n){
     traceOpen("open-return",args[1]??null);
     window.r51NativeOpens.push(args[1]??null);
     r.addEventListener("upgradeneeded",e=>window.r51Provisional.push(e.oldVersion));
    }
    return r;
   };
   indexedDB.open=spy;
   window.r51RaceOpenStart=()=>{raceTrace=[];};
   window.r51RaceOpenRead=()=>({
    changes:raceTrace?.slice()??[],
    factorySame:indexedDB===factory,
    openSpyInstalled:factory.open===spy,
    boundOriginalIsPrototype:nativeOpen===IDBFactory.prototype.open
   });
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
   await store.saveIndustry(draft);
   // Force the post-catalog interleaving, rather than rely on a fresh engine
   // enumeration after several independent creates/deletes in this fixture.
   let witness,witnessFrom=null,captureCalls=0,raceCalls=0;
   const events=[];
   const trace=(event,fields={})=>{if(events.length<20)events.push({event,...fields})};
   const shape=list=>{
    if(!Array.isArray(list))return {array:false,count:null,matches:[],invalidRows:null};
    return {array:true,count:list.length,matches:list.filter(x=>x?.name===dbName).slice(0,8).map(x=>Number.isSafeInteger(x.version)?x.version:null),invalidRows:list.filter(x=>!x||typeof x.name!=="string").length};
   };
   set(async()=>{const call=++captureCalls;trace("capture-enter",{call});const observed=await real();witness=structuredClone(observed);witnessFrom=call;trace("capture-return",{call,shape:shape(witness)});return observed});
   const race=await prepare();restore();
   if(witness?.find(x=>x.name===dbName)?.version!==4)throw Error("Expected the verified positive V4 catalog before the deletion race: "+JSON.stringify({captureCalls,witnessFrom,events}));
   window.r51NativeOpens.length=0;window.r51Provisional.length=0;
   window.r51RaceOpenStart();
   const preOpen=window.r51RaceOpenRead(),factory=indexedDB;
   async function raceCatalog(){
    const call=++raceCalls;
    trace("race-catalog-enter",{call,receiverSame:this===factory,shape:shape(witness)});
    await remove();
    trace("race-delete-complete",{call,factorySame:indexedDB===factory,hookSame:indexedDB.databases===raceCatalog});
    trace("race-catalog-return",{call,witnessFrom,shape:shape(witness)});
    return witness;
   }
   set(raceCatalog);
   const raced=await attempt(g.activateCleaningQuoteWorkspace(race.ticket));restore();
   const raceTrace={captureCalls,witnessFrom,raceCalls,events,preOpen,postOpen:window.r51RaceOpenRead()};
   return {canceled,cancelOpens,unchanged,canceledVersion,missing,missingOpens,missingVersion,raced,raceOpens:window.r51NativeOpens.slice(),raceProvisional:window.r51Provisional.slice(),raceVersion:await stamp(),raceTrace};
  },{dbName,draft,day});
  assert.match(observations.canceled,/canceled or blocked/i);assert.deepEqual(observations.cancelOpens,[]);
  assert.equal(observations.unchanged,true);assert.equal(observations.canceledVersion,4);
  assert.match(observations.missing,/Nothing was created, upgraded or reset/i);assert.deepEqual(observations.missingOpens,[]);assert.equal(observations.missingVersion,undefined);
  const diagnostic=JSON.stringify({...observations.raceTrace,opens:observations.raceOpens,provisional:observations.raceProvisional,durableVersion:observations.raceVersion??null});
  assert.match(observations.raced,/Nothing was created, upgraded or reset/i,diagnostic);assert.deepEqual(observations.raceOpens,[5],diagnostic);assert.deepEqual(observations.raceProvisional,[0],diagnostic);
  assert.ok([undefined,0].includes(observations.raceVersion),"aborting the externally raced native open never commits a database version: "+diagnostic);
  console.log("R51 native B guard: missing or unsupported recovery stayed readonly/no-open, and cancellation, verified-then-missing, and deletion racing activation never committed storage.");
 }finally{await ctx.close()}
}

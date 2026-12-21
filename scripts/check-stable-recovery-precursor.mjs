import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {createHash} from "node:crypto";
const entry="/workspace/stable-recovery-bridge/";
const dbName="bds-private-tracker",day="2025-12-19";
const fixture={kind:"invoice",currency:"USD",style:"classic",discount:"0.01",shipping:"0",shippingRate:"0",inclusive:false,example:false,notes:"",business:"SYNTH Business",customer:"SYNTH Customer",number:"SYNTH-BRIDGE-1",issueDate:day,dueDate:day,lines:[{id:"Z",description:"Untaxed",quantity:"1",price:"1.05",taxRate:"0"},{id:"A",description:"Taxable",quantity:"1",price:"1.05",taxRate:"10"}]};
function nativeFixture(page,version,{skipDefault=false}={}){
 return page.evaluate(async ({entry,dbName,day,fixture,version,skipDefault})=>{
  const {newDocument}=await import(entry+"core/documents.mjs");
  const d=structuredClone(fixture);
  if(version===6)d.allocationMode="stable-line-id-v1";else for(const x of d.lines)delete x.id;
  const doc=newDocument(d,"SYNTH-ONLY-BRIDGE-"+version);
  await new Promise((resolve,reject)=>{
   const r=indexedDB.open(dbName,version);
   r.onupgradeneeded=e=>{const db=r.result;
    if(e.oldVersion===0){const t=r.transaction;
     db.createObjectStore("invoices",{keyPath:"id"}).createIndex("businessNumber",["businessKey","numberKey"],{unique:true});
     t.objectStore("invoices").createIndex("sourceRoot","sourceRoot",{unique:true});
     const documents=db.createObjectStore("documents",{keyPath:"id"});
     documents.createIndex("workflowKey","workflowKey",{unique:true});documents.createIndex("sourceDocumentId","sourceDocumentId");if(!skipDefault)documents.add(doc);
     db.createObjectStore("operations",{keyPath:"id"});
     db.createObjectStore("entries",{keyPath:"key"});
     const w=db.createObjectStore("workspace");w.add(1,"legacyMigration");
     w.add({scope:"r51-cleaning-linked-quote",generation:5},"r51Generation");
     if(version===6)w.add({scope:"bds-stable-row-allocation",generation:6},"stableRowGeneration");
    }
   };
   r.onerror=()=>reject(r.error);r.onblocked=()=>reject(Error("Synthetic setup was blocked"));r.onsuccess=()=>{r.result.close();resolve();};
  });
  return doc;
 },{entry,dbName,day,fixture,version,skipDefault});
}
const displayed=(page,text)=>page.waitForFunction(s=>document.querySelector("#stableRecoveryStatus")?.textContent.includes(s),text);
async function trace(page){
 await page.evaluate(()=>{
  window.bdsSyntheticTrace={open:[],success:0,upgrade:0,tx:[],deleted:0};
  const factory=indexedDB,open=factory.open.bind(factory),del=factory.deleteDatabase.bind(factory);
  const tx=IDBDatabase.prototype.transaction;
  factory.open=(name,version)=>{
   const r=open(name,version);
   window.bdsSyntheticTrace.open.push([name,version??null]);
   r.addEventListener("upgradeneeded",()=>window.bdsSyntheticTrace.upgrade++);
   r.addEventListener("success",()=>window.bdsSyntheticTrace.success++);return r;
  };
  factory.deleteDatabase=(...args)=>{window.bdsSyntheticTrace.deleted++;return del(...args)};
  IDBDatabase.prototype.transaction=function(stores,mode,options){
   window.bdsSyntheticTrace.tx.push(mode??"readonly");return tx.call(this,stores,mode,options);
  };
 });
}
const collected=p=>p.evaluate(()=>window.bdsSyntheticTrace);
const version=p=>p.evaluate(async dbName=>(await indexedDB.databases()).find(x=>x.name===dbName)?.version??null,dbName);
async function actualDownload(page,id){
 const [file]=await Promise.all([page.waitForEvent("download"),page.locator("#"+id).click()]);
 assert.equal(await file.failure(),null);return JSON.parse(await readFile(await file.path(),"utf8"));
}
export async function checkStableRecoveryBridge(browser,base){
 const origin=new URL(base);assert.match(origin.hostname,/^(localhost|127\.0\.0\.1|\[::1\])$/);
 const result={nativeDownloads:0,versions:[],refused:[],race:false};
 for(const v of [null,5,6,7]){
  const c=await browser.newContext({acceptDownloads:true,serviceWorkers:"block"});try{
   const p=await c.newPage(),foreign=[];
   p.on("request",req=>{const u=new URL(req.url());if(u.protocol!=="blob:"&&u.origin!==origin.origin)foreign.push(req.url());});
   const res=await p.goto(origin.origin+entry);assert.equal(res.status(),200);
   assert.match(await p.locator("meta[name=robots]").getAttribute("content"),/noindex/);
   assert.equal(await p.locator("main input,main select,main textarea,form").count(),0);
   assert.equal(await version(p),null);
   const seeded=v===null?null:await nativeFixture(p,v);
   await trace(p);
   if(v===5||v===6){
    const complete=await actualDownload(p,"stableRecoveryComplete");
    const library=await actualDownload(p,"stableRecoveryLibrary");
    assert.equal(complete.generation,v);assert.equal(complete.schemaVersion,v===6?2:1);
    assert.deepEqual(complete.stores.documents,[[seeded.id,seeded]]);
    assert.equal(library.documents[0].document.lines[1].id,v===6?"A":undefined);
    const replay=await actualDownload(p,"stableRecoveryComplete");
    assert.deepEqual(replay,complete);
    assert.equal(await version(p),v);
    const x=await collected(p);assert.deepEqual(x.open,Array.from({length:3},()=>[dbName,v]));
    assert.equal(x.tx.length,6);assert.ok(x.tx.every(mode=>mode==="readonly"));assert.equal(x.upgrade,0);assert.equal(x.deleted,0);
    // The existing #147 entry must coexist on this very origin. Never use the real site.
    const old=await c.newPage();
    const oldResponse=await old.goto(origin.origin+"/workspace/estimate/cleaning/?r51=recover");
    assert.equal(oldResponse.status(),200);assert.equal(new URL(old.url()).origin,origin.origin);
    await old.locator("#r51RecoveryExport").waitFor({state:"visible"});
    assert.equal(await old.locator("main input,main select,main textarea,form").count(),0);
    assert.equal(await old.locator("#stableRowsStorage").count(),0);
    await trace(old);
    if(v===5){
     assert.deepEqual(await actualDownload(old,"r51RecoveryExport"),complete);
     const prior=await collected(old);
     assert.equal(prior.deleted,0);assert.equal(prior.upgrade,0);assert.ok(prior.tx.length>0&&prior.tx.every(mode=>mode==="readonly"));
    }else{
     let downloaded=false;old.on("download",()=>{downloaded=true});
     await old.locator("#r51RecoveryExport").click();
     await old.waitForFunction(()=>document.querySelector("#r51RecoveryStatus")?.textContent.includes("Nothing was created, upgraded or reset"));
     assert.deepEqual(await collected(old),{open:[],success:0,upgrade:0,tx:[],deleted:0});
     assert.equal(downloaded,false);
    }
    assert.equal(await version(old),v);
    assert.deepEqual(foreign,[]);result.nativeDownloads+=3;result.versions.push(v);
   }else{
    let download=false;p.on("download",()=>{download=true});
    await p.locator("#stableRecoveryComplete").click();await displayed(p,"Nothing was created, upgraded or reset.");
    assert.deepEqual(await collected(p),{open:[],success:0,upgrade:0,tx:[],deleted:0});assert.equal(await version(p),v);
    assert.equal(download,false);assert.deepEqual(foreign,[]);result.refused.push(v??"missing");
   }
  }finally{await c.close();}
 }
 const c=await browser.newContext({acceptDownloads:true,serviceWorkers:"block"});
 try{
  const p=await c.newPage(),later=await c.newPage();await p.goto(origin.origin+entry);await later.goto(origin.origin+entry);
  const original=await nativeFixture(p,6);
  await trace(p);
  await p.evaluate(()=>{
   const list=indexedDB.databases.bind(indexedDB);
   indexedDB.databases=async()=>{
    const reviewed=await list();
    await new Promise(resolve=>{window.bdsSyntheticUnpause=resolve});
    return reviewed;
   };
  });
  await p.locator("#stableRecoveryComplete").click();
  await p.waitForFunction(()=>typeof window.bdsSyntheticUnpause==="function");
  await nativeFixture(later,7);
  await p.evaluate(()=>window.bdsSyntheticUnpause());await displayed(p,"Nothing was created, upgraded or reset.");
  assert.deepEqual(await collected(p),{open:[[dbName,6]],success:0,upgrade:0,tx:[],deleted:0});
  assert.equal(await version(later),7);
  const after=await later.evaluate(async ({dbName,id})=>{
   const db=await new Promise((resolve,reject)=>{const r=indexedDB.open(dbName,7);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
   try{return await new Promise((resolve,reject)=>{const t=db.transaction("documents","readonly"),r=t.objectStore("documents").get(id);t.oncomplete=()=>resolve(r.result);t.onabort=()=>reject(t.error);});}finally{db.close();}
  },{dbName,id:original.id});assert.deepEqual(after,original);result.race=true;
 }finally{await c.close();}
 result.linkedSuccessor=await checkLinkedRecoverySuccessor(browser,origin);
 return result;
}

// These raw download digests were produced by the exact #149 assets from the
// same deterministic V5/V6 linked fixture, before this additive reader change.
const priorLinkedArchives=Object.freeze({"5":{"library":"ce000113d8a293ff4193f01152e6908855ae58768bf5a5575f179abde39447ad","full":"ae573a3e42d5b53fb8cd983c3e65f34b7a48fd7d7236295a7cfa68c0cf26db76"},"6":{"library":"ce000113d8a293ff4193f01152e6908855ae58768bf5a5575f179abde39447ad","full":"5d0a4865cc40bdba0b8ef97e0d87182ea2a18cfb5b64fcda4f2e56fad037340d"}});
const shaText=text=>createHash("sha256").update(text).digest("hex");
async function seedLinkedFixture(page,version,mode){
 await nativeFixture(page,version,{skipDefault:true});
 return page.evaluate(async ({entry,dbName,day,version,mode})=>{
  const {newIndustry,deriveIndustry,reviseIndustry,canonicalIndustry}=await import(entry+"core/industry-workflow.mjs");
  const {cleanDocument,calculate}=await import(entry+"core/documents.mjs");
  const estimate=newIndustry({path:"/estimate/cleaning/",number:"SYNTH-EST",business:"Synthetic A",customer:"Synthetic B",date:day,target:"2025-12-30",currency:"USD",fields:{site:"Synthetic room",cycle:"One-time",rooms:"",area:"",scope:"Synthetic only"},scope:"Synthetic scope",notes:"Not a real record",mode:"items",discount:"0.01",inclusive:false,progressTax:"0",lines:[{category:"rooms",description:"Taxable",quantity:"1",price:"1.05",source:"manual",taxRate:"10"},{category:"windows",description:"Untaxed",quantity:"1",price:"1.05",source:"manual",taxRate:"0"}]},"synthetic-estimate");
  const first=deriveIndustry(estimate,"/quote/cleaning/","synthetic-linked-quote",day);
  const previous=reviseIndustry(first,first.revision,{...first.industryInput,number:"SYNTH-QUOTE"});
  let saved=previous;
  if(mode!=="legacy"){
   const stableMode="stable-line-id-v1",rowId=i=>"row-000"+i+"-fixture";
   const industryInput={...previous.industryInput,allocationMode:mode==="unsupported"?"unsupported-allocation":stableMode,lines:previous.industryInput.lines.map((line,i)=>({...line,id:rowId(mode==="duplicate"?0:i)}))};
   // The fixture can contain deliberately invalid industry input while its
   // financial document still has valid IDs. Recovery must reject, not repair.
   const document=cleanDocument({...previous.document,allocationMode:stableMode,lines:previous.document.lines.map((line,i)=>({...line,id:rowId(i)}))});
   saved={...previous,revision:previous.revision+1,document,industryInput,industryHistory:[...previous.industryHistory,{revision:previous.revision,input:previous.industryInput}]};
  }
  const db=await new Promise((resolve,reject)=>{const r=indexedDB.open(dbName,version);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
  try{await new Promise((resolve,reject)=>{const t=db.transaction("documents","readwrite"),store=t.objectStore("documents");store.add(estimate);store.add(saved);t.oncomplete=resolve;t.onabort=()=>reject(t.error);});}finally{db.close();}
  const before=calculate(saved.document).total;
  const after=mode==="stable"?canonicalIndustry({...saved.industryInput,lines:[...saved.industryInput.lines].reverse()}).compiled.totals.total:before;
  return {estimate,previous,saved,before,after};
 },{entry,dbName,day,version,mode});
}
async function nativeRawDownload(page,id){
 const [file]=await Promise.all([page.waitForEvent("download"),page.locator("#"+id).click()]);
 assert.equal(await file.failure(),null);return readFile(await file.path(),"utf8");
}
async function checkLinkedRecoverySuccessor(browser,origin){
 const report={priorByteEqual:[],stableLinked:false,invalidRefused:[]};
 for(const [v,mode] of [[5,"legacy"],[6,"legacy"],[6,"stable"],[6,"duplicate"],[6,"unsupported"]]){
  const c=await browser.newContext({acceptDownloads:true,serviceWorkers:"block",timezoneId:"UTC"});
  try{
   const p=await c.newPage(),foreign=[];
   await p.clock.setFixedTime(new Date(day+"T12:00:00Z"));
   p.on("request",req=>{const u=new URL(req.url());if(u.protocol!=="blob:"&&u.origin!==origin.origin)foreign.push(req.url());});
   const response=await p.goto(origin.origin+entry);assert.equal(response.status(),200);
   assert.equal(new URL(p.url()).pathname,entry);assert.equal(new URL(p.url()).origin,origin.origin);
   assert.match(await p.locator("meta[name=robots]").getAttribute("content"),/noindex/);
   assert.equal(await p.locator("main input,main select,main textarea,form").count(),0);
   const planted=await seedLinkedFixture(p,v,mode);
   await trace(p);
   if(mode==="legacy"||mode==="stable"){
    const rawComplete=await nativeRawDownload(p,"stableRecoveryComplete"),rawLibrary=await nativeRawDownload(p,"stableRecoveryLibrary");
    const full=JSON.parse(rawComplete),library=JSON.parse(rawLibrary);
    assert.equal(full.generation,v);assert.equal(full.schemaVersion,v===5?1:2);
    assert.deepEqual(full.stores.documents,[[planted.estimate.id,planted.estimate],[planted.saved.id,planted.saved]]);
    assert.deepEqual(full.stores.invoices,[]);assert.deepEqual(full.stores.operations,[]);
    assert.equal(library.schemaVersion,mode==="stable"?6:5);
    assert.deepEqual(library.invoices,[]);assert.deepEqual(library.operations,[]);
    assert.deepEqual(library.documents.find(x=>x.id===planted.estimate.id),planted.estimate);
    const quote=library.documents.find(x=>x.id===planted.saved.id);
    assert.deepEqual(quote,planted.saved);assert.equal(quote.sourceDocumentId,planted.estimate.id);assert.equal(quote.sourceRevision,planted.estimate.revision);
    assert.equal(quote.status,"draft");assert.equal(quote.quoteLifecycle,undefined);
    if(mode==="legacy"){
     assert.equal(shaText(rawComplete),priorLinkedArchives[v].full);
     assert.equal(shaText(rawLibrary),priorLinkedArchives[v].library);
     report.priorByteEqual.push(v);
    }else{
     assert.deepEqual(quote.industryHistory.at(-1).input,planted.previous.industryInput);
     assert.equal(quote.document.allocationMode,"stable-line-id-v1");
     assert.deepEqual(quote.document.lines.map(x=>x.id),["row-0000-fixture","row-0001-fixture"]);
     assert.deepEqual([planted.before,planted.after],["2.19","2.19"]);report.stableLinked=true;
    }
   }else{
    let downloaded=false;p.on("download",()=>{downloaded=true;});
    for(const id of ["stableRecoveryComplete","stableRecoveryLibrary"]){
     await p.locator("#"+id).click();
     await displayed(p,mode==="duplicate"?"Duplicate line id":"Invalid stable allocation for this industry document.");
    }
    assert.equal(downloaded,false);report.invalidRefused.push(mode);
   }
   assert.equal(await version(p),v);assert.deepEqual(foreign,[]);
   const x=await collected(p);assert.deepEqual(x.open,[[dbName,v],[dbName,v]]);
   assert.equal(x.tx.length,4);assert.ok(x.tx.every(mode=>mode==="readonly"));assert.equal(x.upgrade,0);assert.equal(x.deleted,0);
  }finally{await c.close();}
 }
 return report;
}

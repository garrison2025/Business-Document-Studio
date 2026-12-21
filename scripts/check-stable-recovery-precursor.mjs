import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const entry="/workspace/stable-recovery-bridge/";
const dbName="bds-private-tracker",day="2025-12-19";
const fixture={kind:"invoice",currency:"USD",style:"classic",discount:"0.01",shipping:"0",shippingRate:"0",inclusive:false,example:false,notes:"",business:"SYNTH Business",customer:"SYNTH Customer",number:"SYNTH-BRIDGE-1",issueDate:day,dueDate:day,lines:[{id:"Z",description:"Untaxed",quantity:"1",price:"1.05",taxRate:"0"},{id:"A",description:"Taxable",quantity:"1",price:"1.05",taxRate:"10"}]};
function nativeFixture(page,version){
 return page.evaluate(async ({entry,dbName,day,fixture,version})=>{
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
     documents.createIndex("workflowKey","workflowKey",{unique:true});documents.createIndex("sourceDocumentId","sourceDocumentId");documents.add(doc);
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
 },{entry,dbName,day,fixture,version});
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
 return result;
}

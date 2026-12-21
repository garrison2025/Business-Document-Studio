import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const name='bds-private-tracker',route='/workspace/estimate/cleaning/';
const status=(p,s)=>p.waitForFunction(s=>document.querySelector('#stableRowsStatus')?.textContent.includes(s),s);
const dbVersion=p=>p.evaluate(async name=>(await indexedDB.databases()).find(e=>e.name===name)?.version,name);
const fixture=(raw,name='fictional-v6-review.json')=>({name,mimeType:'application/json',buffer:Buffer.from(raw)});
const file=async(p,selector)=>{const [d]=await Promise.all([p.waitForEvent('download'),p.locator(selector).click()]);return readFile(await d.path(),'utf8');};

export async function checkStableRowsRealBrowser(browser,base){
 const u=new URL(base);assert.ok(['127.0.0.1','localhost','[::1]'].includes(u.hostname),'Use only a freshly built loopback preview.');
 const ctx=await browser.newContext({acceptDownloads:true,viewport:{width:390,height:844}});
 try{
  const p=await ctx.newPage();await p.goto(u.origin+'/');assert.equal(await dbVersion(p),undefined,'test profile must start empty');
  await p.goto(u.origin+route);
  await p.evaluate(async name=>{
   const m=await import('/workspace/document-store.mjs');
   await m.saveIndustry({path:'/estimate/cleaning/',number:'SYNTH-V6-001',business:'Fictional test service',customer:'Fictional customer',date:'2025-12-19',target:'2025-12-30',currency:'USD',fields:{site:'Fictional room',cycle:'One-time',rooms:'3',area:'',scope:'Synthetic only'},scope:'Synthetic scope only',notes:'Before activation',mode:'items',discount:'0',inclusive:false,progressTax:'0',lines:[{category:'rooms',description:'Rooms',quantity:'3',price:'30',source:'profile',taxRate:'0'}]});
   const {r51GenerationStamp}=await import('/workspace/core/r51-storage-compat.mjs');
   const v=(await indexedDB.databases()).find(e=>e.name===name)?.version;
   if(v!==4)throw Error('Fixture must be initialized by the actual workspace to version 4.');
   await new Promise((resolve,reject)=>{const r=indexedDB.open(name,5);
    r.onupgradeneeded=e=>{if(e.oldVersion!==4){r.transaction.abort();return}r.transaction.objectStore('workspace').add(r51GenerationStamp(),'r51Generation');};
    r.onblocked=()=>reject(Error('Fictional fixture blocked'));r.onerror=()=>reject(r.error);r.onsuccess=()=>{r.result.close();resolve();};
   });
  },name);
  await p.reload();await p.locator('#indLibrary > summary').click();
  await p.locator('#stableRowsPrepare').waitFor({state:'visible'});
  const raw=async()=>{
   await p.locator('#stableRowsPrepare').click();await status(p,'Download the complete');
   const out=await file(p,'#stableRowsDownload');const snap=JSON.parse(out);
   assert.equal(snap.generation,5);assert.equal(snap.stores.documents.length,1);
   return out;
  };
  const verify=async out=>{await p.locator('#stableRowsFile').setInputFiles(fixture(out));await status(p,'Recovery file verified');};
  const confirm=async accepted=>{p.once('dialog',d=>accepted?d.accept():d.dismiss());await p.locator('#stableRowsEnable').click();};
  // Match exact download bytes, do not bypass the visible controls.
  const before=await raw();
  await p.locator('#stableRowsFile').setInputFiles(fixture(before+' ','fictional-wrong-file.json'));
  await status(p,'matching downloaded recovery');assert.equal(await dbVersion(p),5);
  await verify(before);await confirm(false);assert.equal(await dbVersion(p),5);
  // Another actual IndexedDB connection holds its original generation.
  const old=await ctx.newPage();await old.goto(u.origin+'/');
  await old.evaluate(async name=>{window.bdsTestHeld=await new Promise((ok,fail)=>{const r=indexedDB.open(name,5);r.onsuccess=()=>ok(r.result);r.onerror=()=>fail(r.error)});window.bdsTestHeld.onversionchange=()=>{};},name);
  await confirm(true);await status(p,'Another studio tab is open');
  await p.locator('#stableRowsCancel').click();await status(p,'canceled or blocked');
  await old.evaluate(()=>window.bdsTestHeld.close());
  assert.equal(await dbVersion(p),5);
  const reread=await raw();assert.deepEqual(JSON.parse(reread).stores,JSON.parse(before).stores);
  await verify(reread);await confirm(true);await status(p,'is enabled');
  assert.equal(await dbVersion(p),6);
  // An old tab explicitly opening version 5 cannot acquire a connection.
  assert.equal(await old.evaluate(name=>new Promise(ok=>{const r=indexedDB.open(name,5);r.onerror=()=>ok(r.error?.name);r.onsuccess=()=>{r.result.close();ok('opened');}}),name),'VersionError');
  await p.reload();if((await p.locator('#indLibrary').getAttribute('open'))===null)await p.locator('#indLibrary > summary').click();await status(p,'is enabled');
  assert.equal(await p.locator('#stableRowsEnable').isVisible(),false);
  await p.goto(u.origin+route+'?r51=recover');
  const recovery=JSON.parse(await file(p,'#r51RecoveryExport'));
  assert.equal(recovery.generation,6);assert.equal(recovery.schemaVersion,2);
  const {stores}=recovery;
  assert.deepEqual(stores.workspace.filter(([k])=>k==='stableRowGeneration'),[['stableRowGeneration',{scope:'bds-stable-row-allocation',generation:6}]]);
  assert.deepEqual({...stores,workspace:stores.workspace.filter(([k])=>k!=='stableRowGeneration')},JSON.parse(before).stores);
 }finally{await ctx.close();}
}

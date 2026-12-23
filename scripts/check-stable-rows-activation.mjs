import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const name='bds-private-tracker',route='/workspace/estimate/cleaning/',quickQuote='/workspace/quote-generator/';
const status=(p,s)=>p.waitForFunction(s=>document.querySelector('#stableRowsStatus')?.textContent.includes(s),s);
const dbVersion=p=>p.evaluate(async name=>(await indexedDB.databases()).find(e=>e.name===name)?.version,name);
const v4Counts=p=>p.evaluate(name=>new Promise((ok,fail)=>{
 const r=indexedDB.open(name,4);
 r.onupgradeneeded=()=>r.transaction.abort();r.onerror=()=>fail(r.error);
 r.onsuccess=()=>{
  const db=r.result,names=[...db.objectStoreNames],t=db.transaction(names,'readonly'),counts={};
  for(const key of names){const q=t.objectStore(key).count();q.onsuccess=()=>counts[key]=q.result;}
  t.oncomplete=()=>{db.close();ok(counts);};t.onabort=()=>{db.close();fail(t.error);};
 };
}),name);
const fixture=(raw,name='fictional-v6-review.json')=>({name,mimeType:'application/json',buffer:Buffer.from(raw)});
const file=async(p,selector)=>{const [d]=await Promise.all([p.waitForEvent('download'),p.locator(selector).click()]);return readFile(await d.path(),'utf8');};

export async function checkStableRowsRealBrowser(browser,base){
 const u=new URL(base);assert.ok(['127.0.0.1','localhost','[::1]'].includes(u.hostname),'Use only a freshly built loopback preview.');
 const ctx=await browser.newContext({acceptDownloads:true,viewport:{width:390,height:844}});
 try{
  const p=await ctx.newPage();await p.goto(u.origin+'/');assert.equal(await dbVersion(p),undefined,'test profile must start empty');
  await p.goto(u.origin+quickQuote);
  const quick=(id)=>p.locator('#'+id);
  const quickMessage=(s)=>p.waitForFunction(s=>document.querySelector('#stableQuoteReviewStatus')?.textContent.includes(s),s);
  await p.waitForFunction(async name=>(await indexedDB.databases()).some(e=>e.name===name&&e.version===4),name);
  assert.equal(await quick('stableQuoteSetupLink').isVisible(),false,'do not probe or promote on load');
  const beforeQuick=await v4Counts(p);assert.equal(beforeQuick.documents,0);
  await quick('number').fill('SYNTH-V4-CANCEL-SETUP');
  await quick('stableQuoteReview').click();await quickMessage('Nothing was upgraded or saved.');
  assert.equal(await quick('stableQuoteSetupLink').isVisible(),true);
  assert.match(await quick('stableQuoteSetup').innerText(), /\. Open Saved industry documents\./);
  assert.equal(await quick('stableQuoteConfirm').isVisible(),false);
  assert.equal(await quick('stableQuoteSetupLink').getAttribute('href'),u.origin+route+'#indLibrary');
  assert.equal(await p.locator('meta[name="robots"]').getAttribute('content'),'noindex,nofollow');
  assert.equal(await p.evaluate(()=>document.activeElement?.id),'stableQuoteSetupLink');
  p.once('dialog',d=>d.dismiss());await quick('stableQuoteSetupLink').press('Enter');
  assert.equal(p.url(),u.origin+quickQuote);assert.equal(await quick('number').inputValue(),'SYNTH-V4-CANCEL-SETUP');
  assert.equal(await dbVersion(p),4);assert.equal(await quick('status').innerText(),'No draft saved.');
  assert.deepEqual(await v4Counts(p),beforeQuick,'guidance and canceled navigation do not write records');
  p.once('dialog',d=>d.accept());await quick('stableQuoteSetupLink').click();
  await p.waitForURL(u.origin+route+'#indLibrary');
  assert.equal(await p.locator('#indLibrary > summary').innerText(),'Saved industry documents');
  assert.equal(await dbVersion(p),4,'visiting setup by itself is not authorization');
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
  await p.goto(u.origin+quickQuote);
  await quick('stableQuoteReview').click();await quickMessage('Nothing was upgraded or saved.');
  assert.equal(await quick('stableQuoteSetupLink').isVisible(),true,'verified V5 can discover its existing setup');assert.equal(await dbVersion(p),5);
  await p.goto(u.origin+route);await p.locator('#indLibrary > summary').click();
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
  await p.goto(u.origin+quickQuote);
  assert.equal(await quick('stableQuoteSetupLink').isVisible(),false,'verified V6 does not show a setup detour');
  await quick('business').fill('Fictional quote supplier');await quick('customer').fill('Fictional quote customer');
  await quick('number').fill('SYNTH-V6-QUICK-GUIDANCE');await p.locator('#items [data-key="description"]').fill('Fictional quoted service');
  await p.locator('#items [data-key="price"]').fill('12.34');
  await quick('stableQuoteReview').click();await quickMessage('Line amounts match.');
  assert.match(await quick('stableQuoteReviewStatus').innerText(),/USD 12\.34 → USD 12\.34/);
  assert.equal(await quick('stableQuoteConfirm').isVisible(),true);assert.equal(await quick('stableQuoteSetupLink').isVisible(),false);
  await quick('stableQuoteCancel').click();assert.equal(await dbVersion(p),6);
  // Use the already verified V6 context and actual store transactions. The
  // first invoice has the same total as its quote but shifts 10 to another row.
  const cap=await p.evaluate(async()=>{
   const m=await import('/workspace/document-store.mjs'),tracker=await import('/workspace/tracker-store.mjs');
   const now=new Date(),day=[now.getFullYear(),String(now.getMonth()+1).padStart(2,'0'),String(now.getDate()).padStart(2,'0')].join('-');
   const details={date:day,by:'Fictional customer',reference:'Synthetic approval'};
   const raw={kind:'quote',currency:'USD',style:'classic',business:'Fictional stable supplier',customer:'Fictional customer',number:'STABLE-Q-CAP',issueDate:day,dueDate:day,discount:'0',shipping:'0',shippingRate:'0',notes:'',inclusive:false,example:false,allocationMode:'stable-line-id-v1',lines:[{id:'labor',description:'Labor',quantity:'1',price:'60',taxRate:'0'},{id:'parts',description:'Parts',quantity:'1',price:'40',taxRate:'0'}]};
   const quote=await m.changeQuoteState(await m.changeQuoteState(await m.saveDocument(raw),'issued',details,day),'accepted',details,day);
   let draft=await m.deriveDocument(quote,'invoice',day);
   draft=await m.saveDocument({...draft.document,number:'STABLE-I-CAP',lines:[{...draft.document.lines[0],price:'70'},{...draft.document.lines[1],price:'30'}]},draft);
   const docsBefore=JSON.stringify(await m.listDocuments()),ledgerBefore=JSON.stringify(await tracker.allInvoices());
   const refused=await m.issueDocument(draft,draft.document,day).then(()=> 'unexpected success',e=>e.message);
   const unchanged=docsBefore===JSON.stringify(await m.listDocuments())&&ledgerBefore===JSON.stringify(await tracker.allInvoices());
   draft=await m.saveDocument({...draft.document,lines:[{...draft.document.lines[1],price:'40'},{...draft.document.lines[0],price:'60',taxRate:'10'}]},draft);
   const issued=await m.issueDocument(draft,draft.document,day),ledger=await tracker.allInvoices(),docs=await m.listDocuments();
   return {refused,unchanged,status:issued.status,ids:issued.document.lines.map(l=>l.id),sourceUnchanged:JSON.stringify(docs.find(r=>r.id===quote.id))===JSON.stringify(quote),ledger:ledger.map(r=>({total:r.total,sourceDocumentId:r.sourceDocumentId,events:r.events.length})),issuedId:issued.id};
  });
  assert.match(cap.refused,/line 1 exceeds its accepted quote/);assert.equal(cap.unchanged,true);assert.equal(cap.status,'issued');
  assert.deepEqual(cap.ids,['parts','labor']);assert.equal(cap.sourceUnchanged,true);assert.deepEqual(cap.ledger,[{total:'106.00',sourceDocumentId:cap.issuedId,events:0}]);
  console.log('Stable quote line caps: same-total redistribution refused without writes; reorder and independent tax issued correctly.');
  // A separate real saved draft exercises the existing editor before any native
  // confirmation; keep the earlier atomic transaction check intact.
  const preflight=await p.evaluate(async()=>{
   const m=await import('/workspace/document-store.mjs');
   const now=new Date(),day=[now.getFullYear(),String(now.getMonth()+1).padStart(2,'0'),String(now.getDate()).padStart(2,'0')].join('-');
   const source=(await m.listDocuments()).find(d=>d.document.number==='STABLE-Q-CAP');
   const raw={...source.document,number:'STABLE-Q-PREFLIGHT'},details={date:day,by:'Fictional QA',reference:'Synthetic only'};
   const quote=await m.changeQuoteState(await m.changeQuoteState(await m.saveDocument(raw),'issued',details,day),'accepted',details,day);
   const invoice=await m.deriveDocument(quote,'invoice',day);
   const draft=await m.saveDocument({...invoice.document,number:'STABLE-I-PREFLIGHT',lines:invoice.document.lines.map((l,i)=>({...l,price:i===0?'70':'30'}))},invoice);
   return {quote,draft};
  });
  await p.goto(u.origin+'/workspace/');await quick('documentPanel').locator('summary').first().click();
  await quick('savedDocument').selectOption(preflight.draft.id);p.once('dialog',d=>d.accept());await quick('openDocument').click();
  const so=(word)=>p.waitForFunction(word=>document.querySelector('#documentStatus')?.textContent.includes(word),word);
  await so('Saved document opened.');const issue=quick('issue'),hint=quick('linkedIssuePreflightHint');
  const savedState=()=>p.evaluate(async()=>{
   const m=await import('/workspace/document-store.mjs'),t=await import('/workspace/tracker-store.mjs');
   return {docs:await m.listDocuments(),ledger:await t.allInvoices()};
  });
  const beforePreflight=await savedState();
  const comparison=quick('quoteAmountReview');
  await comparison.locator('summary').click();
  assert.match(await comparison.innerText(),/Over quote limit/);
  assert.match(await comparison.innerText(),/Over 10[.]00/);
  assert.match(await comparison.innerText(),/Lower 10[.]00/);
  assert.deepEqual(await savedState(),beforePreflight);
  assert.equal(await issue.isEnabled(),false);assert.equal(await issue.getAttribute('aria-describedby'),'linkedIssuePreflightHint');
  assert.equal(await hint.isVisible(),true);assert.match(await hint.innerText(),/Saved draft: Invoice line 1 exceeds its accepted quote/);
  let blockedDialogs=0;const rejectDialog=d=>{blockedDialogs++;return d.dismiss();};p.on('dialog',rejectDialog);await issue.click({force:true});p.off('dialog',rejectDialog);
  assert.equal(blockedDialogs,0);assert.deepEqual(await savedState(),beforePreflight);
  const prices=p.locator('#items [data-key="price"]');await prices.nth(0).fill('60');await prices.nth(1).fill('40');await p.locator('#items [data-key="taxRate"]').nth(0).fill('10');
  assert.match(await comparison.innerText(),/Unsaved edits are excluded/);
  assert.equal(await issue.isEnabled(),false,'form edits do not clear the saved draft blocker');
  await quick('saveDocument').click();await so('Document saved on this device.');assert.equal(await issue.isEnabled(),true);assert.equal(await hint.isVisible(),false);
  assert.match(await comparison.innerText(),/Higher 6[.]00/);
  assert.doesNotMatch(await comparison.innerText(),/Over quote limit|Unsaved edits are excluded/);
  const fixed=await savedState();
  p.on('dialog',rejectDialog);await issue.click();p.off('dialog',rejectDialog);
  assert.equal(blockedDialogs,1);assert.deepEqual(await savedState(),fixed);
  p.once('dialog',d=>d.accept());await issue.click();await p.waitForFunction(()=>document.querySelector('#status')?.textContent.includes('Issued invoice added to tracker.'));
  const finalPreflight=await savedState(),tracked=finalPreflight.ledger.find(i=>i.number==='STABLE-I-PREFLIGHT');
  assert.equal(tracked.total,'106.00');assert.equal(tracked.events.length,0);assert.equal(finalPreflight.ledger.length,fixed.ledger.length+1);
  assert.deepEqual(finalPreflight.docs.find(d=>d.id===preflight.quote.id),preflight.quote);
  console.log('Stable linked invoice preflight: blocked before confirmation, corrected save reenabled and issued once.');
 }finally{await ctx.close();}
}

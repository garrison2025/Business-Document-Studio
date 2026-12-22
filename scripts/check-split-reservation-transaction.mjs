// Native, isolated V7 experiment. Uses a loopback origin and fictional records
// only; no existing app workspace, browser profile, deployment or user data.
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {readFile} from "node:fs/promises";
import {chromium,firefox,webkit} from "playwright";
const server=createServer(async(req,res)=>{
 try{
  if(req.url==="/"){res.setHeader("Content-Type","text/html");res.end("<!doctype html><title>Isolated reservation fixture</title>");return}
  if(!/^\/src\/core\/[a-z0-9-]+\.mjs$/.test(req.url))throw Error("Not found");
  res.setHeader("Content-Type","text/javascript");res.end(await readFile(new URL(".."+req.url,import.meta.url)));
 }catch{res.writeHead(404);res.end()}
});
await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
const url="http://127.0.0.1:"+server.address().port;
try{
 for(const [name,engine] of Object.entries({chromium,firefox,webkit})){
  const browser=await engine.launch();
  try{
   const context=await browser.newContext(),a=await context.newPage(),b=await context.newPage();
   await Promise.all([a.goto(url),b.goto(url)]);
   await a.evaluate(async()=>{
    const {newDocument}=await import("/src/core/documents.mjs");
    const {transitionQuote}=await import("/src/core/quote-lifecycle.mjs");
    const day="2026-12-15",d={kind:"quote",currency:"USD",style:"classic",business:"Fictional Co",customer:"Test Client",number:"Q1",issueDate:day,dueDate:"2026-12-20",discount:"0",shipping:"0",shippingRate:"0",notes:"",inclusive:false,example:false,allocationMode:"stable-line-id-v1",lines:[{id:"labor",description:"Labor",quantity:"1",price:"1000",taxRate:"0"}]};
    const confirmation={date:day,by:"Fixture",reference:"Test"};
    const q=transitionQuote(transitionQuote(newDocument(d,"quote1"),0,"issued",confirmation,day),1,"accepted",confirmation,day);
    const db=await new Promise((resolve,reject)=>{
     const r=indexedDB.open("synthetic-split-fixture",7);
     r.onupgradeneeded=()=>{
      const x=r.result,docs=x.createObjectStore("documents",{keyPath:"id"});
      docs.createIndex("workflowKey","workflowKey",{unique:true});
      const ledger=x.createObjectStore("invoices",{keyPath:"id"});
      ledger.createIndex("sourceRoot","sourceRoot");
      ledger.createIndex("sourceDocumentId","sourceDocumentId",{unique:true});
      ledger.createIndex("businessNumber",["businessKey","numberKey"],{unique:true});
      x.createObjectStore("quoteAllocations",{keyPath:"id"});
      x.createObjectStore("workspace").add({generation:7,scope:"bds-split-allocation",ledgerMode:"split-v1"},"splitAllocationGeneration");
      docs.add(q);
     };
     r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);
    });db.close();
   });
   const install=async page=>page.evaluate(async()=>{
    const {reserveSplitDraft,discardSplitDraft,issueSplitDraft}=await import("/src/core/split-reservation-transaction.mjs");
    const db=await new Promise((resolve,reject)=>{const r=indexedDB.open("synthetic-split-fixture",7);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)});
    window.fixtureDB=db;
    const day="2026-12-15";
    const inputFor=(id,price,number="I-"+id)=>({kind:"invoice",currency:"USD",style:"classic",business:"Fictional Co",customer:"Test Client",number,issueDate:day,dueDate:"2027-01-14",discount:"0",shipping:"0",shippingRate:"0",notes:"",inclusive:false,example:false,allocationMode:"stable-line-id-v1",lines:[{id:"labor",description:"Labor",quantity:"1",price,taxRate:"0"}]});
    window.reserve=async(id,price,revision=null,number)=>{
     const input=inputFor(id,price,number);
     try{const r=await reserveSplitDraft(db,{sourceId:"quote1",expectedQuoteRevision:2,draftId:id,expectedDraftRevision:revision,input,asOf:day});return {ok:true,id:r.id,revision:r.revision}}catch(e){return {ok:false,error:String(e.message)}}
    };
    window.issue=async(id,revision,price,number,confirmed=true)=>{
     const input=inputFor(id,price,number);
     try{const r=await issueSplitDraft(db,{sourceId:"quote1",expectedQuoteRevision:2,draftId:id,expectedDraftRevision:revision,input,asOf:day,confirmed});return {ok:true,id:r.id,revision:r.revision,trackerId:r.trackerId}}catch(e){return {ok:false,error:String(e.message)}}
    };
    window.discard=async(id,revision)=>{
     try{await discardSplitDraft(db,{sourceId:"quote1",expectedQuoteRevision:2,draftId:id,expectedDraftRevision:revision,asOf:day});return {ok:true}}catch(e){return {ok:false,error:String(e.message)}}
    };
    window.discardReceipt=id=>new Promise((resolve,reject)=>{
     const t=db.transaction("workspace","readonly"),r=t.objectStore("workspace").get("splitDiscardedDraft:"+id);
     r.onsuccess=()=>resolve(r.result||null);r.onerror=()=>reject(r.error);
    });
    window.abortDiscard=async(id,revision)=>{
     const previous=IDBObjectStore.prototype.delete;
     IDBObjectStore.prototype.delete=function(key){
      const request=previous.call(this,key);
      if(this.name==="documents"&&key===id)request.addEventListener("success",()=>this.transaction.abort(),{once:true});
      return request;
     };
     try{return await window.discard(id,revision)}finally{IDBObjectStore.prototype.delete=previous}
    };
    window.snapshot=()=>new Promise((resolve,reject)=>{
     const t=db.transaction(["documents","quoteAllocations","invoices"],"readonly"),out={};
     for(const name of ["documents","quoteAllocations","invoices"]){const r=t.objectStore(name).getAll();r.onsuccess=()=>out[name]=r.result}
     t.oncomplete=()=>resolve(out);t.onabort=()=>reject(t.error);
    });
    window.writeFixture=(store,value,key)=>new Promise((resolve,reject)=>{
     const t=db.transaction(store,"readwrite"),s=t.objectStore(store);
     if(value===null)s.delete(key);else if(key!==undefined)s.put(value,key);else s.add(value);
     t.oncomplete=resolve;t.onabort=()=>reject(t.error);
    });
   });
   await Promise.all([install(a),install(b)]);
   const run=(page,...args)=>page.evaluate(args=>window.reserve(...args),args);
   const read=page=>page.evaluate(()=>window.snapshot());
   const write=(page,...args)=>page.evaluate(args=>window.writeFixture(...args),args);
   const both=await Promise.all([run(a,"draftA","700"),run(b,"draftB","600")]);
   assert.equal(both.filter(x=>x.ok).length,1,JSON.stringify(both));
   assert.match(both.find(x=>!x.ok).error,/exceeds available/);
   const winner=both.find(x=>x.ok),loser=winner.id==="draftA"?"draftB":"draftA";
   const fresh=await context.newPage();await fresh.goto(url);await install(fresh);
   let snap=await read(fresh);
   assert.equal(snap.documents.length,2);assert.equal(snap.quoteAllocations.length,1);assert.equal(snap.invoices.length,0);
   assert.equal(snap.quoteAllocations[0].documentId,winner.id);
   const edited=await run(a,winner.id,"400",winner.revision);assert.equal(edited.ok,true,JSON.stringify(edited));
   const stale=await run(b,winner.id,"500",winner.revision);assert.equal(stale.ok,false);assert.match(stale.error,/Draft changed/);
   // Same saved amount and revision is a no-op; stable reservation IDs survive.
   const beforeNoop=await read(fresh);assert.equal((await run(a,winner.id,"400",edited.revision)).ok,true);
   assert.deepEqual(await read(fresh),beforeNoop);
   assert.equal((await run(b,loser,"500")).ok,true);
   snap=await read(fresh);
   assert.deepEqual(snap.quoteAllocations.map(x=>x.amountMinor).sort(),["40000","50000"]);
   assert.equal(snap.invoices.length,0);
   // Reserve writes are queued BEFORE a deliberately colliding workflow key.
   // Native constraint failure must roll back both the new draft and its allocation.
   await write(a,"documents",{id:"collision",rootId:"unrelated",kind:"invoice",workflowKey:JSON.stringify(["quote1","invoice","split","blocked"])});
   const before=await read(fresh);
   const failed=await run(b,"blocked","100");assert.equal(failed.ok,false);assert.match(failed.error,/constraint|key|index|unique/i);
   assert.deepEqual(await read(fresh),before);
   await write(a,"documents",null,"collision");
   assert.equal((await run(b,"exact","100")).ok,true);
   const full=await read(fresh);
   assert.equal(full.quoteAllocations.reduce((sum,x)=>sum+BigInt(x.amountMinor),0n),100000n);
   assert.equal((await run(a,"over","0.01")).ok,false);
   assert.deepEqual(await read(fresh),full);
   const discard=(page,...args)=>page.evaluate(args=>window.discard(...args),args);
   const receipt=(page,id)=>page.evaluate(id=>window.discardReceipt(id),id);
   const exact=full.documents.find(x=>x.id==="exact");
   assert.equal((await discard(a,"exact",exact.revision-1)).ok,false);
   assert.deepEqual(await read(fresh),full);
   // Downstream document blocks deletion even when its own root differs.
   await write(a,"documents",{id:"dependent",rootId:"another-root",kind:"estimate",sourceDocumentId:"exact",workflowKey:"dependent-key"});
   const protectedState=await read(fresh);
   assert.match((await discard(b,"exact",exact.revision)).error,/dependent document/);
   assert.deepEqual(await read(fresh),protectedState);
   assert.equal(await receipt(fresh,"exact"),null);
   await write(a,"documents",null,"dependent");
   // Force the real native transaction to abort after document deletion request
   // succeeds; reservation removal and receipt must both roll back.
   const aborted=await a.evaluate(args=>window.abortDiscard(...args),["exact",exact.revision]);
   assert.equal(aborted.ok,false);
   assert.deepEqual(await read(fresh),full);
   assert.equal(await receipt(fresh,"exact"),null);
   // Independent connections race to edit or discard the same saved revision.
   const race=await Promise.all([discard(a,"exact",exact.revision),run(b,"exact","99",exact.revision)]);
   assert.equal(race.filter(x=>x.ok).length,1,JSON.stringify(race));
   const finalRevision=race[0].ok?exact.revision:race[1].revision;
   if(!race[0].ok)assert.equal((await discard(a,"exact",finalRevision)).ok,true);
   const afterDiscard=await read(fresh);
   assert.equal(afterDiscard.documents.some(x=>x.id==="exact"),false);
   assert.equal(afterDiscard.quoteAllocations.some(x=>x.documentId==="exact"),false);
   assert.equal(afterDiscard.quoteAllocations.reduce((sum,x)=>sum+BigInt(x.amountMinor),0n),90000n);
   const savedReceipt=await receipt(fresh,"exact");
   assert.deepEqual(savedReceipt,{scope:"bds-split-discard",quoteId:"quote1",quoteRevision:2,draftId:"exact",draftRevision:finalRevision});
   assert.equal((await discard(b,"exact",finalRevision)).ok,true);
   assert.deepEqual(await read(fresh),afterDiscard);
   assert.deepEqual(await receipt(fresh,"exact"),savedReceipt);
   assert.match((await run(b,"exact","100")).error,/discarded/); // delayed create cannot resurrect ID
   assert.equal((await run(b,"replacement","100")).ok,true); // released amount usable
   const refilled=await read(fresh);
   assert.equal(refilled.quoteAllocations.reduce((sum,x)=>sum+BigInt(x.amountMinor),0n),100000n);
   assert.equal((await run(a,"over2","0.01")).ok,false);
   assert.deepEqual(await read(fresh),refilled);
   // Fail closed for legacy/unverified paths and a missing activation marker.
   await write(a,"invoices",{id:"legacy-ledger",sourceRoot:"quote1"});
   const legacyBefore=await read(fresh);
   assert.match((await run(b,winner.id,"399",edited.revision)).error,/legacy or unsupported/);
   assert.deepEqual(await read(fresh),legacyBefore);
   await write(a,"invoices",null,"legacy-ledger");
   await write(a,"workspace",null,"splitAllocationGeneration");
   assert.match((await run(b,winner.id,"399",edited.revision)).error,/activation is not verified/);
   assert.deepEqual(await read(fresh),refilled);
   await write(a,"workspace",{generation:7,scope:"bds-split-allocation"},"splitAllocationGeneration");
   assert.match((await run(b,winner.id,"399",edited.revision)).error,/Split ledger activation is not verified/);
   assert.deepEqual(await read(fresh),refilled);
   await write(a,"workspace",{generation:7,scope:"bds-split-allocation",ledgerMode:"split-v1"},"splitAllocationGeneration");
   const issue=(page,...args)=>page.evaluate(args=>window.issue(...args),args);
   // Same saved draft issued by two independent tabs is an exact idempotent
   // retry, not two invoices. Amount, allocation ID and quote root stay intact.
   const active=refilled.documents.find(x=>x.id===winner.id);
   const ownId=refilled.quoteAllocations.find(x=>x.documentId===winner.id).id;
   assert.equal((await issue(a,winner.id,active.revision,"400",undefined,false)).ok,false);
   assert.equal((await issue(a,winner.id,active.revision,"401")).ok,false);
   assert.deepEqual(await read(fresh),refilled);
   const issuedBoth=await Promise.all([issue(a,winner.id,active.revision,"400"),issue(b,winner.id,active.revision,"400")]);
   assert.equal(issuedBoth.every(x=>x.ok),true,JSON.stringify(issuedBoth));
   assert.equal(issuedBoth[0].trackerId,issuedBoth[1].trackerId);
   const issuedState=await read(fresh);
   assert.equal(issuedState.invoices.length,1);
   assert.equal(issuedState.invoices[0].total,"400.00");
   assert.equal(issuedState.invoices[0].sourceRoot,"quote1");
   assert.equal(issuedState.quoteAllocations.find(x=>x.id===ownId).state,"issued");
   assert.equal((await discard(a,winner.id,issuedBoth[0].revision)).ok,false);
   assert.equal((await issue(a,winner.id,active.revision,"399")).ok,false);
   assert.deepEqual(await read(fresh),issuedState);
   // Free existing other reservations, then reproduce V15-06 with actual
   // issued 400, reserve 350, independent reserve 250 and release 350.
   for(const id of [loser,"replacement"]){
    const sibling=issuedState.documents.find(x=>x.id===id);
    assert.equal((await discard(b,id,sibling.revision)).ok,true);
   }
   const part=await run(a,"part350","350");assert.equal(part.ok,true,JSON.stringify(part));
   const extra=await run(b,"part250","250");assert.equal(extra.ok,true,JSON.stringify(extra));
   assert.equal((await run(a,"overIssue","0.01")).ok,false);
   assert.equal((await discard(b,part.id,part.revision)).ok,true);
   assert.equal((await discard(a,extra.id,extra.revision)).ok,true);
   // Duplicate business+number rejected by a real unique index; the draft and
   // its existing reserved rows must remain byte-for-byte unchanged.
   const duplicate=await run(a,"duplicate","100",null,("I-"+winner.id).toLowerCase());
   assert.equal(duplicate.ok,true,JSON.stringify(duplicate));
   const beforeDuplicate=await read(fresh);
   const duplicateIssue=await issue(b,duplicate.id,duplicate.revision,"100",("I-"+winner.id).toLowerCase());
   assert.equal(duplicateIssue.ok,false);assert.match(duplicateIssue.error,/constraint|key|index|unique/i);
   assert.deepEqual(await read(fresh),beforeDuplicate);
   assert.equal((await discard(a,duplicate.id,duplicate.revision)).ok,true);
   const rest=await run(b,"part600","600");assert.equal(rest.ok,true,JSON.stringify(rest));
   const complete=await issue(b,rest.id,rest.revision,"600");assert.equal(complete.ok,true,JSON.stringify(complete));
   const final=await read(fresh);
   assert.equal(final.invoices.length,2);
   assert.deepEqual(final.invoices.map(x=>x.total).sort(),["400.00","600.00"]);
   assert.equal(final.invoices.every(x=>x.sourceRoot==="quote1"&&x.billingMode==="split-v1"),true);
   assert.equal(final.quoteAllocations.every(x=>x.state==="issued"),true);
   assert.equal(final.quoteAllocations.reduce((sum,x)=>sum+BigInt(x.amountMinor),0n),100000n);
   assert.equal((await run(a,"overFinal","0.01")).ok,false);
   assert.deepEqual(await read(fresh),final);
   console.log(name+": native reservation, discard and issue races, exact cap, duplicate-number rollback and activation gate passed");
   await context.close();
  }finally{await browser.close()}
 }
}finally{await new Promise(resolve=>server.close(resolve))}

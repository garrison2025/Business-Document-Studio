// Native, isolated V7 experiment. Uses a loopback origin and fictional records
// only; no existing app workspace, browser profile, deployment or user data.
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {readFile} from "node:fs/promises";
import {chromium,firefox,webkit} from "playwright";
const server=createServer(async(req,res)=>{
 try{
  if(req.url==="/"){res.setHeader("Content-Type","text/html");res.end("<!doctype html><title>Isolated reservation fixture</title>");return}
  if(req.url!=="/src/r51-bridge/core/r51-storage-compat.mjs"&&!/^\/src\/core\/[a-z0-9-]+\.mjs$/.test(req.url))throw Error("Not found");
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
    const {reserveSplitDraft,discardSplitDraft,issueSplitDraft,voidSplitInvoice,cancelSplitAllowance}=await import("/src/core/split-reservation-transaction.mjs");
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
    window.cancel=async(id,amountMinor,reason="Synthetic scope cancellation",confirmed=true)=>{
     try{const receipt=await cancelSplitAllowance(db,{sourceId:"quote1",expectedQuoteRevision:2,operationId:id,confirmed,asOf:day,
      details:{date:day,by:"Synthetic operator",reason},requests:[{kind:"line",lineId:"labor",amountMinor}]});
      return {ok:true,receipt}}catch(e){return {ok:false,error:String(e.message)}}
    };
    window.cancelReceipt=id=>new Promise((resolve,reject)=>{
     const t=db.transaction("workspace","readonly"),r=t.objectStore("workspace").get("splitCancellation:"+id);
     r.onsuccess=()=>resolve(r.result||null);r.onerror=()=>reject(r.error);
    });
    window.abortCancel=async(id,amountMinor)=>{
     const previous=IDBObjectStore.prototype.add;
     IDBObjectStore.prototype.add=function(value,...args){
      const request=previous.call(this,value,...args);
      if(this.name==="workspace"&&args[0]==="splitCancellation:"+id)request.addEventListener("success",()=>this.transaction.abort(),{once:true});
      return request;
     };
     try{return await window.cancel(id,amountMinor)}finally{IDBObjectStore.prototype.add=previous}
    };
    window.voidSplit=async(id,revision,ledgerRevision,reason="Fixture cancellation",confirmed=true)=>{
     try{const r=await voidSplitInvoice(db,{sourceId:"quote1",expectedQuoteRevision:2,draftId:id,expectedDraftRevision:revision,expectedLedgerRevision:ledgerRevision,details:{date:day,by:"Synthetic operator",reason},asOf:day,confirmed});return {ok:true,id:r.id,voidInfo:r.voidInfo}}catch(e){return {ok:false,error:String(e.message)}}
    };
    window.replaceLedger=record=>new Promise((resolve,reject)=>{
     const t=db.transaction("invoices","readwrite");t.objectStore("invoices").put(record);
     t.oncomplete=resolve;t.onabort=()=>reject(t.error);
    });
    window.abortVoid=async(id,revision,ledgerRevision,trackerId)=>{
     const previous=IDBObjectStore.prototype.put;
     IDBObjectStore.prototype.put=function(value,...args){
      const request=previous.call(this,value,...args);
      if(this.name==="invoices"&&value.id===trackerId)request.addEventListener("success",()=>this.transaction.abort(),{once:true});
      return request;
     };
     try{return await window.voidSplit(id,revision,ledgerRevision)}finally{IDBObjectStore.prototype.put=previous}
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
   const voidInvoice=(page,...args)=>page.evaluate(args=>window.voidSplit(...args),args);
   const original=final.documents.find(r=>r.id===winner.id);
   const originalLedger=final.invoices.find(r=>r.id===original.trackerId);
   assert.equal((await voidInvoice(a,original.id,original.revision,0,"Fixture cancellation",false)).ok,false);
   assert.equal((await voidInvoice(a,original.id,original.revision-1,0)).ok,false);
   assert.equal((await voidInvoice(a,original.id,original.revision,1)).ok,false);
   assert.deepEqual(await read(fresh),final);
   // Paid invoice is never voidable. Use the actual existing tracker event
   // engine to construct the fictional payment; restore fixture only.
   const paid=await a.evaluate(async row=>{
    const {addTrackedEvent}=await import("/src/core/tracker.mjs");
    return addTrackedEvent(row,{id:"fixture-payment",kind:"payment",date:"2026-12-15",amount:"1.00",confirmed:true},"2026-12-15");
   },originalLedger);
   await a.evaluate(row=>window.replaceLedger(row),paid);
   const paidState=await read(fresh);
   assert.match((await voidInvoice(b,original.id,original.revision,paid.revision)).error,/transaction history/);
   assert.deepEqual(await read(fresh),paidState);
   await a.evaluate(row=>window.replaceLedger(row),originalLedger);
   // A later linked document blocks void even if outside the source root.
   await write(a,"documents",{id:"later-dependent",rootId:"unrelated",kind:"estimate",sourceDocumentId:original.id,workflowKey:"later-dependent-key"});
   const dependentState=await read(fresh);
   assert.match((await voidInvoice(b,original.id,original.revision,0)).error,/dependent document/);
   assert.deepEqual(await read(fresh),dependentState);
   await write(a,"documents",null,"later-dependent");
   // Real abort after ledger put succeeds rolls back allocation, doc and ledger.
   const abortedVoid=await a.evaluate(args=>window.abortVoid(...args),[original.id,original.revision,0,original.trackerId]);
   assert.equal(abortedVoid.ok,false);
   assert.deepEqual(await read(fresh),final);
   const voidedBoth=await Promise.all([voidInvoice(a,original.id,original.revision,0),voidInvoice(b,original.id,original.revision,0)]);
   assert.equal(voidedBoth.every(x=>x.ok),true,JSON.stringify(voidedBoth));
   const afterVoid=await read(fresh);
   assert.equal(afterVoid.invoices.length,2);
   const voidedLedger=afterVoid.invoices.find(x=>x.id===original.trackerId);
   assert.equal(voidedLedger.status,"void");
   assert.equal(voidedLedger.revision,1);
   assert.equal(voidedLedger.number,originalLedger.number);
   assert.deepEqual(voidedLedger.voidInfo,afterVoid.documents.find(x=>x.id===original.id).voidInfo);
   assert.equal(afterVoid.quoteAllocations.find(x=>x.id===ownId).state,"released");
   assert.equal(afterVoid.quoteAllocations.filter(x=>x.state==="issued").reduce((sum,x)=>sum+BigInt(x.amountMinor),0n),60000n);
   assert.equal((await voidInvoice(a,original.id,original.revision,0,"Different reason")).ok,false);
   assert.match((await issue(a,original.id,active.revision,"400")).error,/voided/);
   assert.deepEqual(await read(fresh),afterVoid);
   // Void retains permanent invoice number; released capacity is reusable
   // without erasing original allocation or ledger history.
   const sameNumber=await run(a,"voidDuplicate","400",null,originalLedger.number);
   assert.equal(sameNumber.ok,true,JSON.stringify(sameNumber));
   const beforeVoidDuplicate=await read(fresh);
   assert.equal((await issue(b,sameNumber.id,sameNumber.revision,"400",originalLedger.number)).ok,false);
   assert.deepEqual(await read(fresh),beforeVoidDuplicate);
   assert.equal((await discard(a,sameNumber.id,sameNumber.revision)).ok,true);
   const reissue=await run(b,"new400","400");
   assert.equal(reissue.ok,true,JSON.stringify(reissue));
   assert.equal((await issue(b,reissue.id,reissue.revision,"400")).ok,true);
   const afterReuse=await read(fresh);
   assert.equal(afterReuse.invoices.length,3);
   assert.deepEqual(afterReuse.invoices.filter(x=>x.status==="issued").map(x=>x.total).sort(),["400.00","600.00"]);
   assert.equal(afterReuse.quoteAllocations.find(x=>x.id===ownId).state,"released");
   assert.equal(afterReuse.quoteAllocations.filter(x=>x.state==="issued").reduce((sum,x)=>sum+BigInt(x.amountMinor),0n),100000n);
   assert.equal((await run(a,"overAfterVoid","0.01")).ok,false);
   assert.deepEqual(await read(fresh),afterReuse);
   // Reproduce V15-10 on this same source using actual void and cancellation.
   // Void the other 600; the new400 invoice remains active.
   const six=afterReuse.documents.find(x=>x.id===rest.id);
   assert.equal((await voidInvoice(a,six.id,six.revision,0)).ok,true);
   const current400=afterReuse.documents.find(x=>x.id==="new400");
   const hold=await run(b,"held100","100");assert.equal(hold.ok,true);
   const cancel=(page,...args)=>page.evaluate(args=>window.cancel(...args),args);
   const readCancel=(page,id)=>page.evaluate(id=>window.cancelReceipt(id),id);
   const beforeCancel=await read(fresh);
   assert.equal((await cancel(a,"notConfirmed","20000","Fixture",false)).ok,false);
   assert.match((await cancel(a,"overCancel","50001")).error,/exceeds available/);
   assert.deepEqual(await read(fresh),beforeCancel);
   const abortedCancel=await a.evaluate(args=>window.abortCancel(...args),["abortCancel","1000"]);
   assert.equal(abortedCancel.ok,false);
   assert.equal(await readCancel(fresh,"abortCancel"),null);
   assert.deepEqual(await read(fresh),beforeCancel);
   const cancels=await Promise.all([cancel(a,"cancel200","20000"),cancel(b,"cancel200","20000")]);
   assert.equal(cancels.every(x=>x.ok),true,JSON.stringify(cancels));
   assert.deepEqual(cancels[0].receipt,cancels[1].receipt);
   const afterCancel=await read(fresh);
   assert.equal(afterCancel.quoteAllocations.filter(x=>x.state==="canceled").length,1);
   assert.equal(afterCancel.quoteAllocations.find(x=>x.state==="canceled").amountMinor,"20000");
   const cancelReceipt=await readCancel(fresh,"cancel200");
   assert.deepEqual(cancelReceipt,cancels[0].receipt);
   assert.equal((await cancel(b,"cancel200","19999")).ok,false);
   assert.match((await run(a,"cancel200","1")).error,/cancellation operation/);
   assert.deepEqual(await read(fresh),afterCancel);
   // Orphaned cancellation evidence blocks writes; restore only fixture.
   await write(a,"workspace",null,"splitCancellation:cancel200");
   assert.match((await run(a,"orphanCheck","1")).error,/Orphaned canceled/);
   assert.deepEqual(await read(fresh),afterCancel);
   await write(a,"workspace",cancelReceipt,"splitCancellation:cancel200");
   assert.equal((await discard(b,hold.id,hold.revision)).ok,true);
   const available400=await run(a,"check400","400");assert.equal(available400.ok,true,JSON.stringify(available400));
   assert.equal((await run(b,"excess400","0.01")).ok,false);
   assert.equal((await discard(a,available400.id,available400.revision)).ok,true);
   assert.equal((await voidInvoice(b,current400.id,current400.revision,0)).ok,true);
   const available800=await run(a,"check800","800");assert.equal(available800.ok,true,JSON.stringify(available800));
   const finalCancel=await read(fresh);
   assert.equal((await run(b,"excess800","0.01")).ok,false);
   assert.deepEqual(await read(fresh),finalCancel);
   assert.equal(finalCancel.quoteAllocations.filter(x=>x.state==="canceled").reduce((sum,x)=>sum+BigInt(x.amountMinor),0n),20000n);
   assert.equal(finalCancel.quoteAllocations.filter(x=>x.state==="reserved").reduce((sum,x)=>sum+BigInt(x.amountMinor),0n),80000n);
   assert.equal(finalCancel.invoices.every(x=>x.status==="void"),true);
   // Export reads all four stores in one readonly transaction, without
   // activating or restoring anything. A concurrent discard may win before
   // or after the snapshot, never between its document and allocation reads.
   const exportEvidence=page=>page.evaluate(async()=>{
    const {readSplitEvidenceArchive}=await import("/src/core/split-reservation-transaction.mjs");
    return JSON.parse(await readSplitEvidenceArchive(window.fixtureDB,{asOf:"2026-12-15"}));
   });
   const exported=await exportEvidence(fresh);
   assert.deepEqual(exported.documents,finalCancel.documents);
   assert.deepEqual(exported.invoices,finalCancel.invoices);
   assert.deepEqual(exported.allocations,finalCancel.quoteAllocations);
   assert.deepEqual(exported.cancellations,[cancelReceipt]);
   assert.equal(exported.discards.some(x=>x.draftId==="held100"),true);
   assert.deepEqual(await read(fresh),finalCancel);
   const [racing,discarded800]=await Promise.all([exportEvidence(fresh),discard(b,available800.id,available800.revision)]);
   assert.equal(discarded800.ok,true);
   const present=racing.documents.some(d=>d.id===available800.id);
   assert.equal(racing.allocations.some(x=>x.documentId===available800.id),present);
   assert.equal(racing.discards.some(x=>x.draftId===available800.id),!present);
   const postRace=await exportEvidence(fresh);
   assert.equal(postRace.documents.some(d=>d.id===available800.id),false);
   assert.equal(postRace.discards.some(x=>x.draftId===available800.id),true);
   assert.equal(postRace.allocations.some(x=>x.documentId===available800.id),false);
   const afterExport=await read(fresh);
   await write(a,"workspace",{fixture:true},"unknownWorkspaceData");
   await assert.rejects(()=>exportEvidence(fresh),/Unsupported workspace evidence/);
   await write(a,"workspace",null,"unknownWorkspaceData");
   await write(a,"workspace",null,"splitCancellation:cancel200");
   await assert.rejects(()=>exportEvidence(fresh),/Orphaned canceled/);
   await write(a,"workspace",cancelReceipt,"splitCancellation:cancel200");
   const forcedReadAbort=await fresh.evaluate(async()=>{
    const {readSplitEvidenceArchive}=await import("/src/core/split-reservation-transaction.mjs");
    const original=IDBObjectStore.prototype.getAll;
    IDBObjectStore.prototype.getAll=function(...args){
     const request=original.apply(this,args);
     if(this.name==="documents")request.addEventListener("success",()=>this.transaction.abort(),{once:true});
     return request;
    };
    try{await readSplitEvidenceArchive(window.fixtureDB,{asOf:"2026-12-15"});return false}catch{return true}
    finally{IDBObjectStore.prototype.getAll=original}
   });
   assert.equal(forcedReadAbort,true);
   assert.deepEqual(await read(fresh),afterExport);
   assert.deepEqual(await exportEvidence(fresh),postRace);
   const bundleProof=await fresh.evaluate(async()=>{
    const {readSplitEvidenceBundle,verifySplitEvidenceBundle}=await import("/src/core/split-evidence-bundle.mjs");
    const raw=await readSplitEvidenceBundle(window.fixtureDB,{asOf:"2026-12-15"}),verified=await verifySplitEvidenceBundle(raw);
    const altered=JSON.parse(raw),payload=JSON.parse(altered.payload);
    payload.cancellations=[];payload.allocations=payload.allocations.filter(x=>x.state!=="canceled");
    altered.payload=JSON.stringify(payload);
    let refused=false;
    try{await verifySplitEvidenceBundle(JSON.stringify(altered))}catch(e){refused=/checksum or byte count/.test(e.message)}
    return {verified,refused};
   });
   assert.deepEqual(bundleProof.verified.archive,postRace);
   assert.equal(bundleProof.verified.manifest.counts.cancellations,1);
   assert.equal(bundleProof.refused,true);
   assert.deepEqual(await read(fresh),afterExport);
   const restoreRaw=await fresh.evaluate(async()=>{
    const {readSplitEvidenceBundle}=await import("/src/core/split-evidence-bundle.mjs");
    return readSplitEvidenceBundle(window.fixtureDB,{asOf:"2026-12-15"});
   });
   const createEmptyRestoreTarget=(page,dbName)=>page.evaluate(async dbName=>{
    const db=await new Promise((resolve,reject)=>{
     const r=indexedDB.open(dbName,7);
     r.onupgradeneeded=()=>{
      const x=r.result,docs=x.createObjectStore("documents",{keyPath:"id"});
      docs.createIndex("workflowKey","workflowKey",{unique:true});
      const ledger=x.createObjectStore("invoices",{keyPath:"id"});
      ledger.createIndex("sourceRoot","sourceRoot");
      ledger.createIndex("sourceDocumentId","sourceDocumentId",{unique:true});
      ledger.createIndex("businessNumber",["businessKey","numberKey"],{unique:true});
      x.createObjectStore("quoteAllocations",{keyPath:"id"});
      x.createObjectStore("workspace").add({generation:7,scope:"bds-split-allocation",ledgerMode:"split-v1"},"splitAllocationGeneration");
     };
     r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);
    });
    db.close();
   },dbName);
   const attemptRestore=(page,dbName,raw,forceAbort=false)=>page.evaluate(async({dbName,raw,forceAbort})=>{
    const {restoreSplitEvidenceBundle}=await import("/src/core/split-evidence-bundle.mjs");
    const db=await new Promise((resolve,reject)=>{const r=indexedDB.open(dbName,7);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)});
    const original=IDBObjectStore.prototype.add;
    if(forceAbort)IDBObjectStore.prototype.add=function(...args){
     const request=original.apply(this,args);
     if(this.name==="quoteAllocations")request.addEventListener("success",()=>this.transaction.abort(),{once:true});
     return request;
    };
    try{
     const receipt=await restoreSplitEvidenceBundle(db,raw,{confirmed:true,expectedSha256:JSON.parse(raw).manifest.sha256});
     return {ok:true,receipt};
    }catch(e){return {ok:false,error:String(e.message)}}
    finally{IDBObjectStore.prototype.add=original;db.close()}
   },{dbName,raw,forceAbort});
   const readRestored=(page,dbName)=>page.evaluate(async dbName=>{
    const {readSplitEvidenceBundle}=await import("/src/core/split-evidence-bundle.mjs");
    const db=await new Promise((resolve,reject)=>{const r=indexedDB.open(dbName,7);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)});
    try{return await readSplitEvidenceBundle(db,{asOf:"2026-12-15"})}finally{db.close()}
   },dbName);
   const countRestoreTarget=(page,dbName)=>page.evaluate(async dbName=>{
    const db=await new Promise((resolve,reject)=>{const r=indexedDB.open(dbName,7);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)});
    try{return await new Promise((resolve,reject)=>{
     const names=["documents","invoices","quoteAllocations","workspace"],t=db.transaction(names,"readonly"),out={};
     for(const n of names){const r=t.objectStore(n).count();r.onsuccess=()=>out[n]=r.result}
     t.oncomplete=()=>resolve(out);t.onabort=()=>reject(t.error);
    })}finally{db.close()}
   },dbName);
   await createEmptyRestoreTarget(a,"synthetic-split-restore-race");
   const restores=await Promise.all([attemptRestore(a,"synthetic-split-restore-race",restoreRaw),attemptRestore(b,"synthetic-split-restore-race",restoreRaw)]);
   assert.equal(restores.filter(x=>x.ok).length,1,JSON.stringify(restores));
   assert.match(restores.find(x=>!x.ok).error,/not empty/);
   assert.deepEqual(JSON.parse(await readRestored(fresh,"synthetic-split-restore-race")),JSON.parse(restoreRaw));
   await createEmptyRestoreTarget(a,"synthetic-split-restore-abort");
   const failedRestore=await attemptRestore(a,"synthetic-split-restore-abort",restoreRaw,true);
   assert.equal(failedRestore.ok,false);
   assert.deepEqual(await countRestoreTarget(fresh,"synthetic-split-restore-abort"),{documents:0,invoices:0,quoteAllocations:0,workspace:1});
   assert.equal((await attemptRestore(b,"synthetic-split-restore-abort",restoreRaw)).ok,true);
   assert.deepEqual(JSON.parse(await readRestored(fresh,"synthetic-split-restore-abort")),JSON.parse(restoreRaw));
   assert.deepEqual(await read(fresh),afterExport);
   // New isolated opener: missing database may not be created, and a
   // stale-positive catalog must not commit an unexpected recreation.
   const fence=await fresh.evaluate(async()=>{
    const {openExistingSplitEvidenceWorkspace:open}=await import("/src/core/split-workspace-fence.mjs");
    let refused=false;
    try{await open("synthetic-split-missing-fence")}catch{refused=true}
    const missing=(await indexedDB.databases()).some(x=>x.name==="synthetic-split-missing-fence");
    const db=await open("synthetic-split-restore-race");
    const v=db.version;db.close();
    return {refused,missing,v};
   });
   assert.deepEqual(fence,{refused:true,missing:false,v:7});
   await createEmptyRestoreTarget(a,"synthetic-split-fence-race");
   await fresh.evaluate(()=>{
    const originalCatalog=indexedDB.databases,originalOpen=indexedDB.open;
    const trace={witness:[],opens:[],upgrades:[],aborts:0,errors:[],successes:0};
    window.splitFenceTrace=trace;
    indexedDB.databases=async function(){
     const list=await originalCatalog.call(this);
     trace.witness=list.filter(x=>x.name==="synthetic-split-fence-race").map(x=>x.version);
     await new Promise(resolve=>{window.releaseFenceCatalog=resolve});
     return list;
    };
    indexedDB.open=function(...args){
     const r=originalOpen.apply(this,args);
     if(args[0]==="synthetic-split-fence-race"){
      trace.opens.push(args[1]??null);
      r.addEventListener("upgradeneeded",e=>{
       trace.upgrades.push({oldVersion:e.oldVersion,stores:Array.from(r.result.objectStoreNames)});
       r.transaction.addEventListener("abort",()=>{trace.aborts++},{once:true});
      });
      r.addEventListener("error",()=>trace.errors.push(r.error?.name));
      r.addEventListener("success",()=>{trace.successes++});
     }
     return r;
    };
    window.fenceResult=import("/src/core/split-workspace-fence.mjs").then(({openExistingSplitEvidenceWorkspace:open})=>open("synthetic-split-fence-race")).then(db=>{db.close();return false},()=>true).finally(()=>{
     indexedDB.databases=originalCatalog;indexedDB.open=originalOpen;
    });
   });
   await fresh.waitForFunction(()=>typeof window.releaseFenceCatalog==="function");
   assert.deepEqual(await fresh.evaluate(()=>window.splitFenceTrace),{witness:[7],opens:[],upgrades:[],aborts:0,errors:[],successes:0});
   await a.evaluate(()=>new Promise((resolve,reject)=>{
    const r=indexedDB.deleteDatabase("synthetic-split-fence-race");r.onsuccess=resolve;r.onerror=()=>reject(r.error);r.onblocked=()=>reject(Error("Synthetic deletion blocked"));
   }));
   await fresh.evaluate(()=>window.releaseFenceCatalog());
   assert.equal(await fresh.evaluate(()=>window.fenceResult),true);
   assert.deepEqual(await fresh.evaluate(()=>window.splitFenceTrace),{witness:[7],opens:[7],upgrades:[{oldVersion:0,stores:[]}],aborts:1,errors:["AbortError"],successes:0});
   // An aborted provisional create may leave version-zero catalog metadata
   // (also covered by the existing R51 guards). A fresh observer must see
   // no positive version, and a native, always-aborted probe must observe
   // oldVersion zero with no stores. Never commit or delete on this probe.
   const observer=await context.newPage();
   try{
    await observer.goto(url);
    const proof=await observer.evaluate(async()=>{
     const n="synthetic-split-fence-race";
     const catalog=async()=>(await indexedDB.databases()).filter(x=>x.name===n).map(x=>x.version);
     const before=await catalog(),events=[];
     const result=await new Promise(resolve=>{
      const r=indexedDB.open(n,7);
      r.onupgradeneeded=e=>{
       events.push({oldVersion:e.oldVersion,stores:Array.from(r.result.objectStoreNames)});
       r.transaction.addEventListener("abort",()=>events.push("abort"),{once:true});
       r.transaction.abort();
      };
      r.onerror=()=>resolve(r.error?.name);
      r.onsuccess=()=>{r.result.close();resolve("unexpected success")};
      r.onblocked=()=>resolve("unexpected blocked");
     });
     return {before,events,result,after:await catalog()};
    });
    for(const observed of [proof.before,proof.after])
     assert.ok(observed.length===0||(observed.length===1&&observed[0]===0),"Unexpected committed catalog version: "+JSON.stringify(proof));
    assert.deepEqual(proof.events,[{oldVersion:0,stores:[]},"abort"],JSON.stringify(proof));
    assert.equal(proof.result,"AbortError",JSON.stringify(proof));
    console.log(name+": stale-catalog native trace and fresh aborted probe establish no committed database; catalog "+JSON.stringify([proof.before,proof.after]));
   }finally{await observer.close()}
   // The real immutable predecessor's compatible opener uses its original
   // fixed database name, but here it exists only on a fresh loopback origin.
   await a.evaluate(async()=>{
    const {workspaceDatabase}=await import("/src/core/r51-storage-compat.mjs");
    const db=await new Promise((resolve,reject)=>{
     const r=indexedDB.open(workspaceDatabase,6);
     r.onupgradeneeded=()=>{
      const d=r.result;d.createObjectStore("documents",{keyPath:"id"});d.createObjectStore("invoices",{keyPath:"id"});
      d.createObjectStore("operations",{keyPath:"id"});d.createObjectStore("entries",{keyPath:"key"});
      const w=d.createObjectStore("workspace");
      w.add({scope:"r51-cleaning-linked-quote",generation:5},"r51Generation");
      w.add({scope:"bds-stable-row-allocation",generation:6},"stableRowGeneration");
      w.add("untouched","fixture-sentinel");
     };
     r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);
    });db.close();
   });
   await a.evaluate(async()=>{
    const {openExistingCompatibleWorkspace}=await import("/src/core/r51-storage-compat.mjs");
    window.oldHandle=await openExistingCompatibleWorkspace();
   });
   // No migration logic here: only a native synthetic version change.
   // Upgrade must wait for the predecessor handle to close.
   const predecessor=await b.evaluate(async()=>{
    const {workspaceDatabase,openExistingCompatibleWorkspace}=await import("/src/core/r51-storage-compat.mjs");
    const db=await new Promise((resolve,reject)=>{
     const r=indexedDB.open(workspaceDatabase,7);
     r.onupgradeneeded=()=>{};r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);
     r.onblocked=()=>reject(Error("Predecessor did not close on versionchange"));
    });
    let sentinel;
    try{sentinel=await new Promise((resolve,reject)=>{
     const t=db.transaction("workspace","readonly"),r=t.objectStore("workspace").get("fixture-sentinel");
     t.oncomplete=()=>resolve(r.result);t.onabort=()=>reject(t.error);
    })}finally{db.close()}
    let refused=false;
    try{const old=await openExistingCompatibleWorkspace();old.close()}catch{refused=true}
    const pinned=await new Promise(resolve=>{
     const r=indexedDB.open(workspaceDatabase,4);
     r.onerror=()=>resolve(r.error.name);r.onsuccess=()=>{r.result.close();resolve("unexpected success")};
    });
    return {sentinel,refused,pinned};
   });
   assert.deepEqual(predecessor,{sentinel:"untouched",refused:true,pinned:"VersionError"});
   const closed=await a.evaluate(()=>{
    try{window.oldHandle.transaction("workspace","readwrite");return false}catch(e){return e.name==="InvalidStateError"}
   });
   assert.equal(closed,true);
   assert.deepEqual(await read(fresh),afterExport);
   // Real V5 recovery bridge uses an unversioned open after a catalog check.
   // Reproduce the race in a completely separate synthetic browser context.
   const legacyContext=await browser.newContext();
   try{
    const v5=await legacyContext.newPage(),stale=await legacyContext.newPage(),upgrader=await legacyContext.newPage();
    await Promise.all([v5.goto(url),stale.goto(url),upgrader.goto(url)]);
    await v5.evaluate(async()=>{
     const {workspaceDatabase,openEnabledCleaningQuoteWorkspace}=await import("/src/r51-bridge/core/r51-storage-compat.mjs");
     const db=await new Promise((resolve,reject)=>{
      const r=indexedDB.open(workspaceDatabase,5);
      r.onupgradeneeded=()=>{
       const d=r.result;d.createObjectStore("documents",{keyPath:"id"});d.createObjectStore("invoices",{keyPath:"id"});
       d.createObjectStore("operations",{keyPath:"id"});d.createObjectStore("entries",{keyPath:"key"});
       const w=d.createObjectStore("workspace");
       w.add({scope:"r51-cleaning-linked-quote",generation:5},"r51Generation");
       w.add("original V5 sentinel","fixture-sentinel");
      };
      r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);
     });db.close();
     window.v5Handle=await openEnabledCleaningQuoteWorkspace();
    });
    await stale.evaluate(async()=>{
     const {workspaceDatabase,openEnabledCleaningQuoteWorkspace}=await import("/src/r51-bridge/core/r51-storage-compat.mjs");
     const originalCatalog=indexedDB.databases,originalOpen=indexedDB.open;
     const observed={calls:0,unversioned:false,openedVersion:null};
     indexedDB.databases=async function(){
      const list=await originalCatalog.call(this);
      await new Promise(resolve=>{window.releaseV5Catalog=resolve});
      return list;
     };
     indexedDB.open=function(...args){
      const r=originalOpen.apply(this,args);
      if(args[0]===workspaceDatabase){
       observed.calls++;observed.unversioned=args.length===1;
       r.addEventListener("success",()=>{observed.openedVersion=r.result.version});
      }
      return r;
     };
     window.staleV5Result=openEnabledCleaningQuoteWorkspace().then(db=>{db.close();return {refused:false,...observed}},()=>({refused:true,...observed})).finally(()=>{
      indexedDB.databases=originalCatalog;indexedDB.open=originalOpen;
     });
    });
    await stale.waitForFunction(()=>typeof window.releaseV5Catalog==="function");
    await upgrader.evaluate(async()=>{
     const {workspaceDatabase}=await import("/src/r51-bridge/core/r51-storage-compat.mjs");
     const db=await new Promise((resolve,reject)=>{
      const r=indexedDB.open(workspaceDatabase,7);
      r.onupgradeneeded=()=>{};r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);
      r.onblocked=()=>reject(Error("V5 recovery handle did not close on versionchange"));
     });db.close();
    });
    await stale.evaluate(()=>window.releaseV5Catalog());
    assert.deepEqual(await stale.evaluate(()=>window.staleV5Result),{refused:true,calls:1,unversioned:true,openedVersion:7});
    assert.equal(await v5.evaluate(()=>{
     try{window.v5Handle.transaction("workspace","readwrite");return false}catch(e){return e.name==="InvalidStateError"}
    }),true);
    const v5Readback=await upgrader.evaluate(async()=>{
     const {workspaceDatabase,openEnabledCleaningQuoteWorkspace}=await import("/src/r51-bridge/core/r51-storage-compat.mjs");
     let refused=false;
     try{const old=await openEnabledCleaningQuoteWorkspace();old.close()}catch{refused=true}
     const db=await new Promise((resolve,reject)=>{
      const r=indexedDB.open(workspaceDatabase,7);
      r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);
     });
     try{return await new Promise((resolve,reject)=>{
      const t=db.transaction(Array.from(db.objectStoreNames),"readonly"),w=t.objectStore("workspace"),sentinel=w.get("fixture-sentinel"),marker=w.get("r51Generation");
      const counts={};for(const n of db.objectStoreNames){const r=t.objectStore(n).count();r.onsuccess=()=>{counts[n]=r.result}}
      t.oncomplete=()=>resolve({refused,version:db.version,sentinel:sentinel.result,marker:marker.result,counts});t.onabort=()=>reject(t.error);
     })}finally{db.close()}
    });
    assert.deepEqual(v5Readback,{refused:true,version:7,sentinel:"original V5 sentinel",marker:{scope:"r51-cleaning-linked-quote",generation:5},counts:{documents:0,invoices:0,operations:0,entries:0,workspace:2}});
    console.log(name+": native historical V5 recovery unversioned stale catalog refusal, closed old handle and original records preserved");
   }finally{await legacyContext.close()}

   // Independent fictional full legacy workspace: seed V6, then add ONLY an
   // empty allocation store in a native upgrade. No app migration is invoked.
   const legacyView=await a.evaluate(async()=>{
    const {newDocument}=await import("/src/core/documents.mjs");
    const {createTrackedInvoice}=await import("/src/core/tracker.mjs");
    const {party}=await import("/src/core/library.mjs");
    const {saveOperationRecord}=await import("/src/core/operation-workflow.mjs");
    const {formatR51RecoverySnapshot}=await import("/src/core/r51-recovery.mjs");
    const day="2026-12-15",dbName="bds-split-preservation-fixture-native";
    const doc=newDocument({kind:"quote",currency:"USD",style:"classic",business:"Fictional Co",customer:"Test Client",number:"Q-preserve",issueDate:day,dueDate:day,discount:"0",shipping:"0",shippingRate:"0",notes:"",inclusive:false,lines:[{description:"Labor",quantity:"1",price:"100",taxRate:"0"}]},"quote-preserve");
    const inv=createTrackedInvoice({kind:"invoice",confirmed:true,number:"INV-preserve",business:"Fictional Co",customer:"Test Client",currency:"USD",total:"100.00",issueDate:day,dueDate:day},"ledger-preserve",day);
    const ledger={...inv,businessKey:inv.business.toLowerCase(),numberKey:inv.number.toLowerCase()};
    const po=saveOperationRecord([],null,{kind:"purchase",number:"PO-preserve",from:"Fictional Co",to:"Test Supplier",date:day,target:day,reference:"Fixture",address:"Warehouse",notes:"",approver:"Test",deliveryTerms:"Ground",currency:"USD",discount:"0",shipping:"0",shippingRate:"0",inclusive:false,lines:[{description:"Widget",quantity:"1",price:"25",taxRate:"0"}]},day,"purchase-preserve");
    const customer=party("customer","Test Client");
    const stores={documents:[[doc.id,doc]],invoices:[[ledger.id,ledger]],operations:[[po.id,po]],entries:[[customer.key,customer]],workspace:[["legacyMigration",1],["r51Generation",{scope:"r51-cleaning-linked-quote",generation:5}],["stableRowGeneration",{scope:"bds-stable-row-allocation",generation:6}],["settings:theme:v1","light"]]};
    const raw=formatR51RecoverySnapshot({generation:6,date:day,stores});
    const db=await new Promise((resolve,reject)=>{
     const r=indexedDB.open(dbName,6);
     r.onupgradeneeded=()=>{
      for(const [n,rows] of Object.entries(stores)){
       const s=n==="workspace"?r.result.createObjectStore(n):r.result.createObjectStore(n,{keyPath:n==="entries"?"key":"id"});
       if(n==="documents"){s.createIndex("workflowKey","workflowKey",{unique:true});s.createIndex("sourceDocumentId","sourceDocumentId")}
       if(n==="invoices"){s.createIndex("businessNumber",["businessKey","numberKey"],{unique:true});s.createIndex("sourceRoot","sourceRoot",{unique:true})}
       for(const [k,v] of rows)n==="workspace"?s.add(v,k):s.add(v);
      }
     };
     r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);
    });
    // Write after backup capture in the original V6 tab, then close.
    await new Promise((resolve,reject)=>{const t=db.transaction("workspace","readwrite");t.objectStore("workspace").put("dark","settings:theme:v1");t.oncomplete=resolve;t.onabort=()=>reject(t.error)});
    db.close();return {raw,dbName,day};
   });
   const rehearsal=await b.evaluate(async({raw,dbName,day})=>{
    const {rehearseInactiveV7Upgrade}=await import("/src/core/legacy-migration-audit.mjs");
    const args={beforeRaw:raw,asOf:day,confirmed:true};
    let staleRefused=false;
    try{await rehearseInactiveV7Upgrade(dbName,args)}catch(e){staleRefused=/records changed/.test(e.message)}
    const db=await new Promise((resolve,reject)=>{const r=indexedDB.open(dbName,6);r.onupgradeneeded=()=>{r.transaction.abort()};r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)});
    let unchanged;
    try{unchanged=await new Promise((resolve,reject)=>{
     const t=db.transaction("workspace","readwrite"),w=t.objectStore("workspace"),r=w.get("settings:theme:v1");
     r.onsuccess=()=>w.put("light","settings:theme:v1");
     t.oncomplete=()=>resolve({version:db.version,storeCount:db.objectStoreNames.length,theme:r.result});t.onabort=()=>reject(t.error);
    })}finally{db.close()}
    const result=await rehearseInactiveV7Upgrade(dbName,args);
    const newer=await new Promise((resolve,reject)=>{const r=indexedDB.open(dbName,7);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)});
    try{
     const schema=await new Promise((resolve,reject)=>{
      const t=newer.transaction(["documents","invoices","quoteAllocations"],"readonly"),d=t.objectStore("documents"),i=t.objectStore("invoices"),q=t.objectStore("quoteAllocations").count();
      const oldIndexes={workflow:d.index("workflowKey").unique,documentSource:d.index("sourceDocumentId").unique,business:i.index("businessNumber").unique,root:i.index("sourceRoot").unique};
      t.oncomplete=()=>resolve({...oldIndexes,allocations:q.result});t.onabort=()=>reject(t.error);
     });
     return {staleRefused,unchanged,committed:result.inactiveUpgradeCommitted,preserved:result.legacyEvidencePreserved,schema};
    }finally{newer.close()}
   },legacyView);
   assert.deepEqual(rehearsal,{staleRefused:true,unchanged:{version:6,storeCount:5,theme:"dark"},committed:true,preserved:true,schema:{workflow:true,documentSource:false,business:true,root:true,allocations:0}});
   console.log(name+": native exclusive V6 rehearsal rejects stale backup without changing version or data, retry preserves all original indexes");
   const preserved=await b.evaluate(async({raw,dbName,day})=>{
    const {verifyInactiveV7LegacyReadback}=await import("/src/core/legacy-migration-audit.mjs");
    const db=await new Promise((resolve,reject)=>{const r=indexedDB.open(dbName,7);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)});
    const write=(store,apply)=>new Promise((resolve,reject)=>{const t=db.transaction(store,"readwrite");apply(t.objectStore(store));t.oncomplete=resolve;t.onabort=()=>reject(t.error)});
    const refused=async()=>{try{await verifyInactiveV7LegacyReadback(db,raw,day);return false}catch{return true}};
    try{
     const proof=await verifyInactiveV7LegacyReadback(db,raw,day);
     await write("workspace",s=>s.put("dark","settings:theme:v1"));
     const changed=await refused();await write("workspace",s=>s.put("light","settings:theme:v1"));
     await write("quoteAllocations",s=>s.add({id:"unexpected"}));const allocated=await refused();await write("quoteAllocations",s=>s.delete("unexpected"));
     const original=IDBObjectStore.prototype.openCursor;
     let didAbort=false;
     IDBObjectStore.prototype.openCursor=function(...args){
      const request=original.apply(this,args);
      if(this.name==="documents")request.addEventListener("success",()=>{if(request.result&&!didAbort){didAbort=true;this.transaction.abort()}});
      return request;
     };
     let aborted;
     try{aborted=await refused()}finally{IDBObjectStore.prototype.openCursor=original}
     const restored=await verifyInactiveV7LegacyReadback(db,raw,day);
     return {preserved:proof.legacyEvidencePreserved,counts:proof.baseline.storeCounts,changed,allocated,aborted,didAbort,retry:restored.legacyEvidencePreserved};
    }finally{db.close()}
   },legacyView);
   assert.deepEqual(preserved,{preserved:true,counts:{documents:1,invoices:1,operations:1,entries:1,workspace:4},changed:true,allocated:true,aborted:true,didAbort:true,retry:true});
   console.log(name+": native inactive V7 preservation readback, changed settings and unexpected allocation refusal, forced readonly abort and retry passed");
   console.log(name+": native V7 no-create opener, stale catalog abort and actual predecessor handle exclusion passed");
   console.log(name+": native marker-only restore race, forced write abort, exact roundtrip and retry passed");
   console.log(name+": native SHA-256 evidence bundle and omitted cancellation refusal passed");
   console.log(name+": native split-only evidence snapshot, concurrent discard, corrupt receipt refusal and forced readonly abort passed");
   console.log(name+": native reserve/discard/issue/void/cancel races, exact V15-10 cap, unique number and forced rollback passed");
   await context.close();
  }finally{await browser.close()}
 }
}finally{await new Promise(resolve=>server.close(resolve))}

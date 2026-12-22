import test from "node:test";
import assert from "node:assert/strict";
import {newDocument,convertDocument,reviseDocument,prepareIssue,archiveRevision} from "../src/core/documents.mjs";
import {transitionQuote} from "../src/core/quote-lifecycle.mjs";
import {createTrackedInvoice,voidTrackedInvoice} from "../src/core/tracker.mjs";
import {cancellationReceipt} from "../src/core/quote-allocation-cancellation.mjs";
import {parseSplitEvidenceArchive as parse} from "../src/core/split-reservation-transaction.mjs";
const day="2026-12-15", event={date:day,by:"Fixture",reference:"Test"};
const input={kind:"quote",currency:"USD",style:"classic",business:"Fictional Co",customer:"Test Client",number:"Q1",issueDate:day,dueDate:"2026-12-20",discount:"0",shipping:"0",shippingRate:"0",notes:"",inclusive:false,example:false,allocationMode:"stable-line-id-v1",lines:[{id:"labor",description:"Labor",quantity:"1",price:"1000",taxRate:"0"}]};
const quote=transitionQuote(transitionQuote(newDocument(input,"quote1"),0,"issued",event,day),1,"accepted",event,day);
function draft(id,price,number="I-"+id){
 const initial=convertDocument(quote,"invoice",id,day);
 const d=reviseDocument(initial,initial.revision,{...initial.document,number,lines:[{...input.lines[0],price}]});
 return {...d,workflowKey:JSON.stringify([quote.rootId,"invoice","split",id])};
}
function row(id,documentId,amountMinor,state,extra={}){
 return {id,quoteId:quote.id,quoteRevision:quote.revision,documentId,currency:"USD",kind:"line",lineId:"labor",amountMinor,state,...extra};
}
function make(){
 const d=draft("d1","400"),c=cancellationReceipt(quote,{operationId:"cancel1",requests:[{kind:"line",lineId:"labor",amountMinor:"20000"}],details:{date:day,by:"Fixture",reason:"Scope removed"},asOf:day});
 return {type:"bds-split-evidence",version:7,asOf:day,documents:[quote,d],invoices:[],allocations:[row("r1",d.id,"40000","reserved"),row("c1","cancel1","20000","canceled",{cancellationId:"cancel1"})],cancellations:[c],discards:[{scope:"bds-split-discard",quoteId:quote.id,quoteRevision:quote.revision,draftId:"discard1",draftRevision:2}]};
}
const read=a=>parse(JSON.stringify(a));
test("exact split-only graph preserves both receipts and allocation identities",()=>{
 const a=make();assert.deepEqual(read(a),JSON.parse(JSON.stringify(a)));
});
test("missing, mismatched and duplicate allocation evidence fails closed",()=>{
 for(const mutate of [a=>a.allocations.shift(),a=>a.allocations.pop(),a=>a.cancellations.pop(),a=>a.allocations[0].amountMinor="40001",a=>a.allocations.push(a.allocations[0]),a=>a.allocations[0].quoteId="missing",a=>a.allocations[0].amountMinor=40000]){
  const a=make();mutate(a);assert.throws(()=>read(a));
 }
});
test("rejects old archive shape and missing receipt collections rather than inferring data",()=>{
 for(const mutate of [a=>a.version=6,a=>delete a.discards,a=>delete a.cancellations,a=>a.extra=[],a=>a.documents=[],a=>a.discards[0].draftId="d1",a=>a.discards[0].draftId="cancel1",a=>a.discards[0].quoteRevision=1]){
  const a=make();mutate(a);assert.throws(()=>read(a));
 }
});
test("issued and unpaid void ledger evidence remains exact with capacity reuse",()=>{
 const a=make(),d=a.documents[1];
 const ledger=createTrackedInvoice(prepareIssue(d,d.revision,d.document),"ledger1",day);
 Object.assign(ledger,{businessKey:ledger.business.normalize("NFKC").toLowerCase(),numberKey:ledger.number.normalize("NFKC").toLowerCase(),sourceRoot:quote.rootId,sourceDocumentId:d.id,billingMode:"split-v1",quoteId:quote.id,quoteRevision:quote.revision});
 let issued={...d,status:"issued",revision:d.revision+1,trackerId:ledger.id,splitIssuedAsOf:day,history:archiveRevision(d)};
 a.documents[1]=issued;a.invoices=[ledger];a.allocations[0].state="issued";
 assert.deepEqual(read(a),JSON.parse(JSON.stringify(a)));
 const voided=voidTrackedInvoice(ledger,0,{date:day,by:"Fixture",reason:"Void"},day);
 issued={...issued,voidInfo:voided.voidInfo,splitVoidAsOf:day};
 a.documents[1]=issued;a.invoices=[voided];a.allocations[0].state="released";
 const replacement=draft("d2","800");a.documents.push(replacement);a.allocations.push(row("r2","d2","80000","reserved"));
 assert.deepEqual(read(a),JSON.parse(JSON.stringify(a)));
 a.allocations[2].amountMinor="80001";assert.throws(()=>read(a));
});
test("orphan ledgers, unsupported documents and cross-source allocation fail closed",()=>{
 for(const mutate of [
  a=>a.invoices.push({id:"orphan",sourceRoot:"unknown",sourceDocumentId:"unknown"}),
  a=>a.documents[1].workflowKey=JSON.stringify([quote.rootId,"invoice"]),
  a=>a.documents[1].sourceRevision=1,
  a=>a.documents[1].document.currency="CAD",
  a=>a.cancellations[0].quoteId="missing",
  a=>a.discards[0].draftRevision=-1
 ]){
  const a=make();mutate(a);assert.throws(()=>read(a));
 }
});

import {readSplitEvidenceArchive} from "../src/core/split-reservation-transaction.mjs";
// Controlled transaction double: checks call scope, sequencing and failure
// handling. The real concurrent IndexedDB proof lives in the native fixture.
function readDouble(a,options={}){
 const names=["documents","invoices","quoteAllocations","workspace"],calls=[];
 const entries=[["splitAllocationGeneration",{generation:7,scope:"bds-split-allocation",ledgerMode:"split-v1"}],
  ...a.cancellations.map(x=>["splitCancellation:"+x.operationId,x]),
  ...a.discards.map(x=>["splitDiscardedDraft:"+x.draftId,x]),...(options.extra||[])];
 if(options.marker)entries[0][1]=options.marker;
 const rows={documents:a.documents,invoices:a.invoices,quoteAllocations:a.allocations};
 const db={version:7,objectStoreNames:{length:names.length,contains:n=>names.includes(n)},
  transaction(scope,mode){
   calls.push([scope,mode]);
   const queue=[],t={
    abort(){t.aborted=true;queueMicrotask(()=>t.onabort())},
    objectStore(name){
     const queueResult=(label,value)=>{
      calls.push(label);const request={result:value};
      queue.push(request);return request;
     };
     return {
      index(name){return {unique:name!=="sourceRoot",multiEntry:false,keyPath:name==="businessNumber"?["businessKey","numberKey"]:name}},
      get:key=>queueResult(name+".get",entries.find(x=>x[0]===key)?.[1]),
      getAllKeys:()=>queueResult(name+".getAllKeys",entries.map(x=>x[0])),
      getAll:()=>queueResult(name+".getAll",name==="workspace"?entries.map(x=>x[1]):rows[name])
     };
    }
   };
   queueMicrotask(()=>{
    if(options.abort){t.abort();return}
    for(const r of queue){r.onsuccess();if(t.aborted)return}
    t.oncomplete();
   });
   return t;
  }};
 return {db,calls};
}
test("readonly export queues one four-store transaction and preserves complete evidence",async()=>{
 const a=make(),{db,calls}=readDouble(a);
 const result=await readSplitEvidenceArchive(db,{asOf:day});
 assert.deepEqual(JSON.parse(result),JSON.parse(JSON.stringify(a)));
 assert.deepEqual(calls,[[["documents","invoices","quoteAllocations","workspace"],"readonly"],
  "workspace.get","documents.getAll","invoices.getAll","quoteAllocations.getAll","workspace.getAllKeys","workspace.getAll"]);
});
test("readonly export refuses abort, unexpected data, mismatched marker, lost receipt or non-JSON data",async()=>{
 for(const options of [{abort:true},{extra:[["unknown",{x:1}]]},{marker:{generation:6,scope:"bds-split-allocation",ledgerMode:"split-v1"}}]){
  await assert.rejects(readSplitEvidenceArchive(readDouble(make(),options).db,{asOf:day}));
 }
 const absent=make();absent.cancellations=[];
 await assert.rejects(readSplitEvidenceArchive(readDouble(absent).db,{asOf:day}),/Orphaned canceled/);
 const unsupported=make();unsupported.documents[1].nonJson=undefined;
 await assert.rejects(readSplitEvidenceArchive(readDouble(unsupported).db,{asOf:day}),/unsupported JSON/);
 const mixed=readDouble(make()).db;mixed.objectStoreNames.length++;
 await assert.rejects(readSplitEvidenceArchive(mixed,{asOf:day}),/isolated/);
});
test("readonly export fails closed at a collection bound instead of truncating",async()=>{
 const a=make();a.documents=Array(1001).fill(a.documents[0]);
 await assert.rejects(readSplitEvidenceArchive(readDouble(a).db,{asOf:day}),/oversized workspace/);
});

import {createSplitEvidenceBundle,verifySplitEvidenceBundle,readSplitEvidenceBundle} from "../src/core/split-evidence-bundle.mjs";
test("manifest preserves exact UTF-8 payload and counts from one consistent snapshot",async()=>{
 const a=make();
 a.cancellations[0].details.reason="范围调整 — café";
 // Cancellation receipt reason is free text and remains linked to the
 // same independent allocation rows.
 const raw=await readSplitEvidenceBundle(readDouble(a).db,{asOf:day}),wrapped=JSON.parse(raw);
 assert.equal(wrapped.payload,JSON.stringify(a));
 assert.equal(wrapped.manifest.payloadBytes,new TextEncoder().encode(wrapped.payload).length);
 assert.equal(wrapped.manifest.counts.cancellations,1);
 assert.equal(wrapped.manifest.counts.discards,1);
 assert.equal(wrapped.manifest.counts.allocations,2);
 assert.deepEqual((await verifySplitEvidenceBundle(raw)).archive,JSON.parse(wrapped.payload));
});
test("old manifest detects deletion of an entire canceled receipt and its row",async()=>{
 const a=make(),bundle=JSON.parse(await createSplitEvidenceBundle(JSON.stringify(a)));
 a.cancellations=[];a.allocations.pop();
 // Structural preflight alone cannot know that the omitted cancellation
 // existed. The recorded checksum detects the changed payload.
 assert.deepEqual(read(a),JSON.parse(JSON.stringify(a)));
 bundle.payload=JSON.stringify(a);
 await assert.rejects(verifySplitEvidenceBundle(JSON.stringify(bundle)),/checksum or byte count/);
});
test("manifest refuses altered bytes, counts, unknown formats and malformed manifests",async()=>{
 const raw=await createSplitEvidenceBundle(JSON.stringify(make()));
 for(const mutate of [b=>b.payload=b.payload.replace("Scope removed","Scope changed"),
  b=>b.manifest.sha256="0".repeat(64),b=>b.manifest.payloadBytes++,b=>b.manifest.counts.discards++,
  b=>b.manifest.algorithm="SHA-1",b=>b.version=2,b=>b.extra=true,b=>delete b.manifest.counts.invoices]){
  const b=JSON.parse(raw);mutate(b);await assert.rejects(verifySplitEvidenceBundle(JSON.stringify(b)));
 }
 await assert.rejects(verifySplitEvidenceBundle(JSON.stringify(make())),/version 1/);
});
test("bundler validates graph before producing any manifest",async()=>{
 const bad=make();bad.allocations.pop();
 await assert.rejects(createSplitEvidenceBundle(JSON.stringify(bad)),/evidence differ/);
});
test("manifest rejects unpaired raw Unicode surrogates rather than silently substituting bytes",async()=>{
 const raw=JSON.stringify(make()).replace("Scope removed","Scope "+String.fromCharCode(0xD800));
 await assert.rejects(createSplitEvidenceBundle(raw),/well-formed Unicode/);
});

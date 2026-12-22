import test from "node:test";
import assert from "node:assert/strict";
import {newDocument,convertDocument,reviseDocument,assertLinkedQuoteIssue} from "../src/core/documents.mjs";
import {transitionQuote} from "../src/core/quote-lifecycle.mjs";
import {reviewStableQuoteAllocation as review} from "../src/core/stable-quote-allocation-review.mjs";
const day="2026-12-15",confirmation={date:day,by:"Fixture",reference:"Confirmed synthetic quote"};
const line=(id,price,taxRate="0")=>({id,description:id,quantity:"1",price,taxRate});
const input={kind:"quote",currency:"USD",style:"classic",business:"Synthetic Co",customer:"Example Customer",number:"Q1",issueDate:day,dueDate:"2026-12-20",discount:"0",shipping:"10",shippingRate:"0",notes:"",inclusive:false,example:false,allocationMode:"stable-line-id-v1",lines:[line("labor","600"),line("parts","400")]};
function source(changes={}){
 const q=newDocument({...input,...changes},"quote1");
 return transitionQuote(transitionQuote(q,0,"issued",confirmation,day),1,"accepted",confirmation,day);
}
function draft(q,changes={}){
 const initial=convertDocument(q,"invoice","draft1",day);
 return reviseDocument(initial,initial.revision,{...initial.document,number:"I1",...changes});
}
const q=source(),d=draft(q,{lines:[line("labor","250")],shipping:"4"});
const entry=(id,documentId,lineId,state,amountMinor,extra={})=>({id,documentId,lineId,state,amountMinor,quoteId:q.id,quoteRevision:q.revision,currency:q.document.currency,kind:"line",...extra});
const call=(changes={})=>review({source:q,draft:d,expectedDraftRevision:d.revision,asOf:day,allocations:[],...changes});
const issued=entry("a1","invoice0","labor","issued",20000n),other=entry("a2","draft2","labor","reserved",10000n),own=entry("a3","draft1","labor","reserved",12000n);
test("derive authorized and requested amounts from actual saved document snapshots",()=>{
 const result=call({allocations:[issued,other,own]});
 assert.equal(result.quoteRevision,2);
 assert.equal(result.draftRevision,d.revision);
 assert.deepEqual(result.lines[0],{lineId:"labor",authorized:60000n,issued:20000n,reserved:10000n,canceled:0n,ownReserved:12000n,available:30000n,unallocated:18000n,remainingAfterRequest:5000n});
 assert.equal(result.lines[1].remainingAfterRequest,40000n);
 assert.equal(result.shipping.remainingAfterRequest,600n);
});
test("aggregate earlier issued and reserved amounts before allowing another partial draft",()=>{
 const next=draft(q,{lines:[line("labor","300.01")],shipping:"0"});
 assert.throws(()=>call({draft:next,expectedDraftRevision:next.revision,allocations:[issued,other]}),/exceeds available/);
 assert.doesNotThrow(()=>assertLinkedQuoteIssue(next,q)); // existing single-invoice cap alone is insufficient
});
test("shipping cannot borrow from unused line allowance or collide with a row called shipping",()=>{
 const shippingQuote=source({lines:[line("shipping","600"),line("parts","400")]});
 const next=draft(shippingQuote,{lines:[line("shipping","1")],shipping:"4"});
 const used=entry("ship1","invoice0",undefined,"issued",700n,{kind:"shipping"});
 assert.throws(()=>call({source:shippingQuote,draft:next,expectedDraftRevision:next.revision,allocations:[used]}),/exceeds available/);
 const corrected=draft(shippingQuote,{lines:[line("shipping","1")],shipping:"3"});
 const result=call({source:shippingQuote,draft:corrected,expectedDraftRevision:corrected.revision,allocations:[used]});
 assert.equal(result.lines[0].remainingAfterRequest,59900n);
 assert.equal(result.shipping.remainingAfterRequest,0n);
});
test("quote revision, draft revision and direct source identity must match exactly",()=>{
 for(const change of [{source:{...q,revision:q.revision+1}},{draft:{...d,sourceRevision:1}},{draft:{...d,sourceDocumentId:"other"}},{draft:{...d,rootId:"other"}},{draft:{...d,id:q.id}},{expectedDraftRevision:d.revision-1}])
  assert.throws(()=>call(change),/Reopen the current linked/);
});
test("other customer, company or currency is rejected",()=>{
 for(const change of [{business:"Other Co"},{customer:"Other Customer"},{currency:"JPY"}]){
  const next=draft(q,change);
  assert.throws(()=>call({draft:next,expectedDraftRevision:next.revision}),/business, customer and currency/);
 }
});
test("refuses legacy rows, unaccepted quote and alternate billing workflows",()=>{
 const legacy=source({allocationMode:undefined,lines:[line("labor","600")]});
 const next=draft(legacy);
 assert.throws(()=>call({source:legacy,draft:next,expectedDraftRevision:next.revision}),/Stable source line IDs/);
 assert.throws(()=>call({source:{...q,quoteLifecycle:undefined}}),/explicitly accepted/);
 assert.throws(()=>call({source:{...q,workOrder:{id:"work1"}}}),/eligible direct/);
 for(const change of [{workOrderId:"work1"},{priorProgressId:"progress1"},{advancePayment:{}},{trackerId:"tracker1"},{industryInput:{}}])
  assert.throws(()=>call({draft:{...d,...change}}),/eligible direct/);
});
test("reject mixed source, revision or currency allocation evidence and cross-kind duplicate IDs",()=>{
 for(const change of [{quoteId:"other"},{quoteRevision:1},{currency:"EUR"}])
  assert.throws(()=>call({allocations:[{...issued,...change}]}),/different quote revision or currency/);
 assert.throws(()=>call({allocations:[issued,{...issued,kind:"shipping",lineId:undefined}]}),/Duplicate or invalid allocation ID/);
 assert.throws(()=>call({allocations:[{...issued,kind:"shipping"}]}),/Invalid line or shipping/);
});
test("real discounted inclusive-tax source and exclusive target match exact KWD minor units",()=>{
 const k=source({currency:"KWD",inclusive:true,discount:"1.10",shipping:"1.10",shippingRate:"10",lines:[line("labor","6.60","10"),line("parts","4.40","10")]});
 const next=draft(k,{inclusive:false,discount:"0",shipping:"1",lines:[line("labor","5.4","10"),line("parts","3.6","10")]});
 const result=call({source:k,draft:next,expectedDraftRevision:next.revision});
 assert.deepEqual(result.lines.map(x=>x.authorized),[5400n,3600n]);
 assert.equal(result.shipping.authorized,1000n);
 assert.deepEqual(result.lines.map(x=>x.remainingAfterRequest),[0n,0n]);
 assert.equal(result.shipping.remainingAfterRequest,0n);
});
test("fails closed if draft changes origin line or source line cap",()=>{
 for(const lines of [[line("new","1")],[line("labor","601"),line("parts","399")]]){
  const next=draft(q,{lines});
  assert.throws(()=>call({draft:next,expectedDraftRevision:next.revision}),/Unknown requested|exceeds available/);
 }
});
test("reject absent, malformed or pre-acceptance business dates",()=>{
 for(const asOf of [undefined,"2026-02-30","2026-12-14"])
  assert.throws(()=>call({asOf}));
});

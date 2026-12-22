import test from "node:test";
import assert from "node:assert/strict";
import {newDocument} from "../src/core/documents.mjs";
import {transitionQuote} from "../src/core/quote-lifecycle.mjs";
import {cancellationReceipt,cancellationCapacity,assertCancellationAvailable,verifyCancellationReceipt} from "../src/core/quote-allocation-cancellation.mjs";
const day="2026-12-15",event={date:day,by:"Fixture",reference:"Synthetic authorization"};
const line=(id,price)=>({id,description:id,quantity:"1",price,taxRate:"0"});
const initial=newDocument({kind:"quote",currency:"USD",style:"classic",business:"Synthetic Co",customer:"Synthetic Client",number:"Q1",issueDate:day,dueDate:"2026-12-20",discount:"0",shipping:"10",shippingRate:"0",notes:"",inclusive:false,example:false,allocationMode:"stable-line-id-v1",lines:[line("labor","1000")]},"quote1");
const quote=transitionQuote(transitionQuote(initial,0,"issued",event,day),1,"accepted",event,day);
const request={operationId:"cancel1",requests:[{kind:"line",lineId:"labor",amountMinor:"20000"}],asOf:day,details:{date:day,by:"Fixture",reason:"Scope no longer needed"}};
const row=(id,documentId,amountMinor,state,extra={})=>({id,documentId,amountMinor,state,kind:"line",lineId:"labor",quoteId:quote.id,quoteRevision:2,currency:"USD",...extra});
const issued=row("issued1","invoice1",40000n,"issued"),reserved=row("reserved1","draft1",35000n,"reserved"),canceled=row("cancelled1","cancel1",20000n,"canceled",{cancellationId:"cancel1"});
test("V15-10: issued 400, canceled 200 leaves 400; void restores 800 without undoing cancellation",()=>{
 const receipt=cancellationReceipt(quote,request);
 assert.equal(assertCancellationAvailable(quote,[issued],receipt,day).lines[0].available,60000n);
 assert.equal(cancellationCapacity(quote,[issued,canceled],day).lines[0].available,40000n);
 assert.equal(cancellationCapacity(quote,[{...issued,state:"released"},canceled],day).lines[0].available,80000n);
});
test("does not consume another draft reservation or borrow from shipping",()=>{
 const receipt=cancellationReceipt(quote,{...request,requests:[{kind:"line",lineId:"labor",amountMinor:"25001"}]});
 assert.throws(()=>assertCancellationAvailable(quote,[issued,reserved],receipt,day),/exceeds available/);
 const shipping=cancellationReceipt(quote,{...request,requests:[{kind:"shipping",amountMinor:"1001"}]});
 assert.throws(()=>assertCancellationAvailable(quote,[],shipping,day),/exceeds available/);
});
test("exact normalized receipt matches independent allocation, but missing, changed or wrong quote rows fail",()=>{
 const r=cancellationReceipt(quote,request);
 assert.deepEqual(verifyCancellationReceipt(quote,r,[canceled],day),r);
 for(const rows of [[],[{...canceled,amountMinor:20001n}],[{...canceled,cancellationId:"other"}],[{...canceled,quoteId:"other"}],[{...canceled,state:"released"}],[canceled,canceled]])
  assert.throws(()=>verifyCancellationReceipt(quote,r,rows,day),/evidence differ/);
});
test("rejects ambiguous amounts, duplicate requests and invalid confirmation details",()=>{
 for(const amountMinor of ["0","-1","1.5","01",1])assert.throws(()=>cancellationReceipt(quote,{...request,requests:[{kind:"line",lineId:"labor",amountMinor}]}));
 assert.throws(()=>cancellationReceipt(quote,{...request,requests:[...request.requests,...request.requests]}),/Duplicate/);
 assert.throws(()=>cancellationReceipt(quote,{...request,details:{...request.details,date:"2026-12-14"}}),/date/);
 assert.throws(()=>cancellationReceipt(quote,{...request,details:{...request.details,reason:" "}}),/evidence/);
 assert.throws(()=>cancellationReceipt(initial,request),/accepted/);
});
test("stored cancellation receipt must bind to exact quote and date",()=>{
 const receipt=cancellationReceipt(quote,request);
 for(const bad of [{...receipt,quoteRevision:1},{...receipt,currency:"KWD"},{...receipt,quoteId:"other"},{...receipt,asOf:"2026-12-16"}]){
  assert.throws(()=>assertCancellationAvailable(quote,[],bad,day));
 }
});

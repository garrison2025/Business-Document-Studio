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

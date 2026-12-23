import test from "node:test";import assert from "node:assert/strict";
import {newDocument,reviseDocument,convertDocument,duplicateDocument,restoreDocumentRevision,assertLinkedQuoteIssue,canDiscardLinkedInvoiceDraft,assertDiscardLinkedInvoiceDraft} from "../src/core/documents.mjs";
import {transitionQuote,validateQuoteLifecycle,quoteTargets} from "../src/core/quote-lifecycle.mjs";
import {makeDocumentBackup,parseDocumentBackup} from "../src/core/document-backup.mjs";
const day="2026-12-15",d={kind:"quote",currency:"USD",style:"classic",business:"Acme",customer:"Client",number:"Q1",issueDate:day,dueDate:"2026-12-20",discount:"0",shipping:"0",shippingRate:"0",notes:"scope",inclusive:false,example:false,lines:[{description:"Labor",quantity:"1",price:"100",taxRate:"0"}]},q=newDocument(d,"q1"),details={date:day,by:"Manager",reference:"Email confirmation"},issued=transitionQuote(q,0,"issued",details,day),accepted=transitionQuote(issued,1,"accepted",details,day);
test("quote issuance and acceptance are explicit immutable revisions",()=>{assert.equal(issued.quoteLifecycle.state,"issued");assert.equal(accepted.quoteLifecycle.state,"accepted");assert.equal(accepted.revision,2);assert.deepEqual(accepted.document,q.document);assert.throws(()=>reviseDocument(issued,1,{...d,notes:"changed"}));assert.throws(()=>restoreDocumentRevision(issued,1,0));assert.throws(()=>transitionQuote(issued,0,"accepted",details,day));});
test("accepted quote conversion preserves lineage without transferring quote state or payment",()=>{assert.throws(()=>convertDocument(issued,"invoice","i1",day));const i=convertDocument(accepted,"invoice","i1",day);assert.equal(i.sourceRevision,2);assert.equal(i.sourceDocumentId,"q1");assert.equal(i.quoteLifecycle,undefined);assert.equal(i.document.number,"");assert.equal(duplicateDocument(accepted,"q2",day).quoteLifecycle,undefined)});
test("reject unconfirmed, future, expired or invalid status sequences",()=>{assert.throws(()=>transitionQuote(q,0,"accepted",details,day));assert.throws(()=>transitionQuote(q,0,"issued",{...details,by:""},day));assert.throws(()=>transitionQuote(issued,1,"accepted",{...details,date:"2026-12-21"},"2026-12-21"));assert.throws(()=>transitionQuote(issued,1,"expired",details,day));assert.ok(quoteTargets(issued,"2026-12-21").includes("expired"));const x=transitionQuote(issued,1,"expired",{...details,date:"2026-12-21"},"2026-12-21");assert.throws(()=>convertDocument(x,"invoice","i1","2026-12-21"));});
test("backup preserves explicit quote evidence, rejects malformed events",()=>{assert.deepEqual(parseDocumentBackup(makeDocumentBackup([accepted],[],day),day).documents,[accepted]);assert.throws(()=>validateQuoteLifecycle({...accepted,quoteLifecycle:{...accepted.quoteLifecycle,issuedRevision:0}},day));assert.throws(()=>makeDocumentBackup([{...accepted,quoteLifecycle:{...accepted.quoteLifecycle,state:"declined"}}],[],day));});

test("accepted quote issue ceiling separates net charges, shipping and tax",()=>{
 const quote=accepted;
 const converted=convertDocument(quote,"invoice","i-cap",day);
 const checked=changes=>assertLinkedQuoteIssue({...converted,document:{...converted.document,...changes}},quote);
 assert.doesNotThrow(()=>checked({lines:[{...d.lines[0],price:"100",taxRate:"10"}]}));
 assert.doesNotThrow(()=>checked({inclusive:true,lines:[{...d.lines[0],price:"110",taxRate:"10"}]}));
 assert.doesNotThrow(()=>checked({lines:[{...d.lines[0],price:"125",lineDiscount:"20"}],discount:"5"}));
 assert.throws(()=>checked({lines:[{...d.lines[0],price:"100.01"}]}),/exceeds/);
 assert.throws(()=>checked({lines:[{...d.lines[0],price:"80"}],shipping:"1"}),/shipping/);
 for(const change of [{currency:"EUR"},{business:"Other"},{customer:"Other"}])assert.throws(()=>checked(change),/business, customer and currency/);
 assert.throws(()=>assertLinkedQuoteIssue(converted,undefined),/source is missing/);
 assert.throws(()=>assertLinkedQuoteIssue(converted,{...quote,quoteLifecycle:{...quote.quoteLifecycle,state:"declined"}}),/not been accepted/);
});
test("accepted quote net shipping has an independent limit and inclusive tax is excluded",()=>{
 const raw=newDocument({...d,inclusive:true,shipping:"11",shippingRate:"10",lines:[{...d.lines[0],price:"110",taxRate:"10"}]},"q-ship");
 const quote=transitionQuote(transitionQuote(raw,0,"issued",details,day),1,"accepted",details,day);
 const converted=convertDocument(quote,"invoice","i-ship",day);
 const checked=changes=>assertLinkedQuoteIssue({...converted,document:{...converted.document,...changes}},quote);
 assert.doesNotThrow(()=>checked({inclusive:false,shipping:"10",lines:[{...d.lines[0],price:"100",taxRate:"10"}]}));
 assert.throws(()=>checked({inclusive:false,shipping:"10.01",lines:[{...d.lines[0],price:"90",taxRate:"10"}]}),/shipping/);
});
test("existing estimate and unconfirmed draft quote paths stay compatible; work invoices retain approved change path",()=>{
 const draft=convertDocument(q,"invoice","i-old",day);
 assert.doesNotThrow(()=>assertLinkedQuoteIssue(draft,q));
 const estimate=newDocument({...d,kind:"estimate"},"estimate-cap");
 assert.doesNotThrow(()=>assertLinkedQuoteIssue(convertDocument(estimate,"invoice","i-est",day),estimate));
 const converted=convertDocument(accepted,"invoice","i-work",day);
 const work={...converted,workOrderId:"w-cap",document:{...converted.document,lines:[{...d.lines[0],price:"125"}]}};
 assert.doesNotThrow(()=>assertLinkedQuoteIssue(work,{...accepted,workOrder:{id:"w-cap",invoiceId:"i-work",status:"invoiced"}}));
 assert.throws(()=>assertLinkedQuoteIssue(work,accepted),/work order/);
});

test("only a safe direct linked draft may release its workflow",()=>{
 const invoice=convertDocument(accepted,"invoice","discard-test",day);
 assert.equal(canDiscardLinkedInvoiceDraft(invoice),true);
 assert.doesNotThrow(()=>assertDiscardLinkedInvoiceDraft(invoice,[accepted,invoice],[]));
 for(const invalid of [{status:"issued"},{advancePayment:{}},{workOrderId:"work"},{trackerId:"tracker"},{priorProgressId:"prior"},{voidInfo:{}},{kind:"quote"},{sourceDocumentId:null}]) {
  const changed={...invoice,...invalid};
  assert.equal(canDiscardLinkedInvoiceDraft(changed),false);
  assert.throws(()=>assertDiscardLinkedInvoiceDraft(changed,[accepted,changed],[]),/cannot be deleted/);
 }
});
test("discard rejects missing sources, dependent records and related ledger history",()=>{
 const invoice=convertDocument(accepted,"invoice","discard-refs",day);
 for(const source of [undefined,{...accepted,revision:0},{...accepted,rootId:"other"},{...accepted,workOrder:{id:"work"}}]){
  assert.throws(()=>assertDiscardLinkedInvoiceDraft(invoice,source?[invoice,source]:[invoice],[]),/source/);
 }
 for(const dependent of [{sourceDocumentId:invoice.id},{priorProgressId:invoice.id},{workOrder:{invoiceId:invoice.id}}])assert.throws(()=>assertDiscardLinkedInvoiceDraft(invoice,[accepted,invoice,dependent],[]),/dependent/);
 for(const ledger of [{sourceRoot:invoice.rootId},{sourceDocumentId:invoice.id},{events:[{advanceDocumentId:invoice.id}]}])assert.throws(()=>assertDiscardLinkedInvoiceDraft(invoice,[accepted,invoice],[ledger]),/ledger/);
});

function stableAccepted(lines,changes={}){
 const raw=newDocument({...d,allocationMode:"stable-line-id-v1",lines,...changes},"stable-quote");
 return transitionQuote(transitionQuote(raw,0,"issued",details,day),1,"accepted",details,day);
}
test("stable direct invoice uses original line IDs rather than row position or overall total",()=>{
 const lines=[{...d.lines[0],id:"labor",price:"60"},{...d.lines[0],id:"parts",description:"Parts",price:"40"}];
 const source=stableAccepted(lines);
 const target=convertDocument(source,"invoice","stable-invoice",day);
 const checked=next=>assertLinkedQuoteIssue({...target,document:{...target.document,...next}},source);
 assert.doesNotThrow(()=>checked({lines:[lines[1],{...lines[0],price:"50",taxRate:"10"}]}));
 assert.doesNotThrow(()=>checked({lines:[lines[0]]}));
 assert.throws(()=>checked({lines:[{...lines[0],price:"70"},{...lines[1],price:"30"}]}),/line 1 exceeds its accepted quote/);
 assert.throws(()=>checked({lines:[{...lines[1],price:"50"},{...lines[0],price:"50"}]}),/line 1 exceeds its accepted quote/);
 assert.throws(()=>checked({lines:[{...lines[0],id:"new",price:"1"}]}),/no matching accepted quote line/);
 assert.throws(()=>checked({allocationMode:undefined,lines:[{...d.lines[0],price:"1"}]}),/stable line IDs/);
 assert.throws(()=>checked({lines:[{...lines[0],price:"10"},{...lines[0],price:"10"}]}),/Duplicate line id/);
});
test("stable row cap uses discounted tax-exclusive amounts and exact currency precision",()=>{
 const lines=[{...d.lines[0],id:"A",price:"6.60",taxRate:"10"},{...d.lines[0],id:"B",price:"4.40",taxRate:"10"}];
 const source=stableAccepted(lines,{inclusive:true,currency:"KWD",discount:"1.10",shipping:"1.10",shippingRate:"10"});
 const target=convertDocument(source,"invoice","stable-precise",day);
 const checked=next=>assertLinkedQuoteIssue({...target,document:{...target.document,...next}},source);
 // Discount is 0.660 / 0.440 in gross terms, then inclusive tax is removed.
 // Allowed net amounts 5.400 and 3.600, independent shipping 1.000.
 assert.doesNotThrow(()=>checked({inclusive:false,discount:"0",shipping:"1",lines:[{...lines[1],price:"3.600"},{...lines[0],price:"5.400"}]}));
 assert.throws(()=>checked({inclusive:false,discount:"0",shipping:"1",lines:[{...lines[0],price:"5.401"},{...lines[1],price:"3.599"}]}),/line 1 exceeds its accepted quote/);
 assert.throws(()=>checked({inclusive:false,discount:"0",shipping:"1.001",lines:[{...lines[0],price:"4"}]}),/shipping/);
});
test("stable work-linked invoices retain approved change path",()=>{
 const source=stableAccepted([{...d.lines[0],id:"base"}]);
 const target=convertDocument(source,"invoice","stable-work",day);
 const work={...target,workOrderId:"work-stable",document:{...target.document,lines:[...target.document.lines,{...d.lines[0],id:"approved-extra",price:"20"}]}};
 assert.doesNotThrow(()=>assertLinkedQuoteIssue(work,{...source,workOrder:{id:"work-stable",invoiceId:"stable-work",status:"invoiced"}}));
});

import {quoteComparison} from "../src/core/documents.mjs";
test("quote comparison exposes a shifted charge even with an unchanged total",()=>{
 const lines=[{...d.lines[0],id:"labor",price:"60"},{...d.lines[0],id:"parts",description:"Parts",price:"40"}];
 const source=stableAccepted(lines),target=convertDocument(source,"invoice","review",day);
 const compare=lines=>quoteComparison({...target,document:{...target.document,lines}},source);
 const result=compare([{...lines[1],price:"30"},{...lines[0],price:"70"}]);
 assert.equal(result.summary[0].direction,"Equal");assert.equal(result.over,true);
 assert.deepEqual(result.lines.map(r=>[r.name,r.direction,r.difference]),[
  ["Invoice 1 · Quote 2 · Parts","Lower","10.00"],["Invoice 2 · Quote 1 · Labor","Over","10.00"]]);
 const partial=compare([lines[1]]);
 assert.match(partial.lines[1].name,/omitted/);assert.equal(partial.lines[1].difference,"60.00");
 assert.equal(partial.over,false);
 assert.throws(()=>compare([{...lines[0],id:"unknown"}]),/no matching/);
});
test("quote comparison separates net, shipping and tax at native currency precision",()=>{
 const lines=[{...d.lines[0],id:"a",price:"6.60",taxRate:"10"},{...d.lines[0],id:"b",price:"4.40",taxRate:"10"}];
 const source=stableAccepted(lines,{currency:"KWD",discount:"1.10",inclusive:true,shipping:"1.10",shippingRate:"10"});
 const target=convertDocument(source,"invoice","kwd",day);
 const review=quoteComparison({...target,document:{...target.document,inclusive:false,discount:"0",shipping:"1.001",lines:[{...lines[0],price:"5.4"}]}},source);
 assert.deepEqual(review.summary.map(r=>r.quote),["9.000","1.000","1.000","11.000"]);
 assert.equal(review.summary[1].difference,"0.001");assert.equal(review.over,true);
 assert.equal(review.lines[0].quote,"5.400");
 const yen=stableAccepted(lines.map(l=>({...l,price:"300"})),{currency:"JPY"});
 assert.equal(quoteComparison(convertDocument(yen,"invoice","yen",day),yen).summary[0].quote,"600");
});
test("legacy quote review avoids invented line matches and excludes work orders",()=>{
 const target=convertDocument(accepted,"invoice","legacy",day);
 const result=quoteComparison({...target,document:{...target.document,lines:[{...d.lines[0],taxRate:"10"}]}},accepted);
 assert.deepEqual(result.lines,[]);assert.equal(result.over,false);
 assert.equal(result.summary[2].direction,"Higher");assert.equal(result.summary[3].invoice,"110.00");
 assert.equal(quoteComparison({...target,workOrderId:"work"},accepted),null);
 assert.equal(quoteComparison(target,{...accepted,id:"other"}),null);
 assert.throws(()=>quoteComparison({...target,document:{...target.document,customer:"Other"}},accepted),/customer/);
});

import {quoteBillingOverview} from "../src/core/documents.mjs";
test("partial draft reserves only saved net charges and shipping, issuance moves each amount once",()=>{
 const source=stableAccepted([{...d.lines[0],id:"labor",price:"60"},{...d.lines[0],id:"parts",price:"40",description:"Parts"}],{shipping:"10"});
 const linked=convertDocument(source,"invoice","partial",day);
 const draft=reviseDocument(linked,0,{...linked.document,shipping:"4",lines:[{...linked.document.lines[1],price:"25",taxRate:"10"}]});
 const status=records=>quoteBillingOverview(source,[source,...records]);
 const saved=status([draft]);
 assert.deepEqual(saved.summary.map(x=>[x.quoted,x.reserved,x.issued,x.remaining]),[["100.00","25.00","0.00","75.00"],["10.00","4.00","0.00","6.00"]]);
 assert.deepEqual(saved.lines.map(x=>x.remaining),["15.00","60.00"]);
 assert.equal(status([]).summary[0].remaining,"100.00");
 assert.equal(status([]).summary[0].reserved,"0.00");
 const billed={...draft,status:"issued",trackerId:"tracker",revision:2};
 const issued=status([billed]);
 assert.deepEqual(issued.summary.map(x=>[x.reserved,x.issued,x.remaining]),[["0.00","25.00","75.00"],["0.00","4.00","6.00"]]);
 assert.equal(status([{...billed,voidInfo:{reason:"Wrong number"}}]).state,"void");
 assert.equal(status([{...billed,voidInfo:{reason:"Wrong number"}}]).summary,undefined);
});
test("overflow stays on its original line and cannot be offset by another item",()=>{
 const source=stableAccepted([{...d.lines[0],id:"a",price:"60"},{...d.lines[0],id:"b",price:"40"}]);
 const invoice=convertDocument(source,"invoice","shift",day);
 const modified=reviseDocument(invoice,0,{...invoice.document,lines:invoice.document.lines.map((line,i)=>({...line,price:i?"30":"70"}))});
 const overview=quoteBillingOverview(source,[modified]);
 assert.equal(overview.over,true);
 assert.deepEqual(overview.lines.map(x=>[x.excess,x.remaining]),[["10.00","0.00"],["0.00","10.00"]]);
});
test("billing overview rejects ambiguous sources and preserves the earlier issued quote revision",()=>{
 const linked=convertDocument(accepted,"invoice","one",day);
 assert.throws(()=>quoteBillingOverview(accepted,[linked,{...linked,id:"two"}]),/Multiple/);
 for(const patch of [{sourceDocumentId:"other"},{sourceRevision:0},{rootId:"other"}])
  assert.throws(()=>quoteBillingOverview(accepted,[{...linked,...patch}]),/cannot be verified/);
 assert.equal(quoteBillingOverview(accepted,[{...linked,sourceRevision:issued.revision}]).state,"draft");
 assert.equal(quoteBillingOverview({...accepted,workOrder:{id:"w"}},[]),null);
 assert.equal(quoteBillingOverview(issued,[]),null);
 assert.deepEqual(quoteBillingOverview(accepted,[linked]).lines,[]);
});

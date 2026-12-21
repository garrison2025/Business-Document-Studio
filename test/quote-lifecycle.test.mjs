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

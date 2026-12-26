import test from "node:test";import assert from "node:assert/strict";
import {newDocument,convertDocument,reviseDocument,calculate} from "../src/core/documents.mjs";
import {transitionQuote} from "../src/core/quote-lifecycle.mjs";
import {workRows,workStatusLabel,startWorkOrder,updateWork,convertWork,checkWorkInvoice,workProjection,validateWorkOrder} from "../src/core/work-workflow.mjs";
import {makeDocumentBackup,parseDocumentBackup} from "../src/core/document-backup.mjs";
const day="2026-12-15",d={kind:"quote",currency:"USD",style:"classic",business:"Acme",customer:"Client",number:"Q1",issueDate:day,dueDate:day,discount:"0",shipping:"0",shippingRate:"0",notes:"scope",inclusive:false,example:false,lines:[{description:"Labor",quantity:"1",price:"100",taxRate:"0"}]},e={date:day,by:"Customer",reference:"Email"},draft=newDocument(d,"q"),issued=transitionQuote(draft,0,"issued",e,day),accepted=transitionQuote(issued,1,"accepted",e,day);
const input={number:"W1",scope:"Install",assignee:"Worker",confirmation:e},w=startWorkOrder(accepted,input,"w",day),q={...accepted,workOrder:w},change={number:"C1",scope:"Extra",confirmation:e,line:{description:"Extra labor",quantity:"2",price:"10",taxRate:"0"}},w1=updateWork(q,0,"change",change,"c",day),q1={...q,workOrder:w1};
test("work needs accepted quote and preserves original quote content",()=>{assert.throws(()=>startWorkOrder(draft,input,"w",day));assert.equal(w.sourceQuoteId,"q");assert.equal(w.sourceRevision,2);assert.deepEqual(q.document,accepted.document);assert.equal(calculate(workProjection(q1,w1)).total,"120.00");assert.equal(w1.changes.length,1)});
test("work changes are revision-checked and cannot repeat identity",()=>{assert.throws(()=>updateWork(q1,0,"change",change,"c2",day));assert.throws(()=>updateWork(q1,1,"change",change,"c2",day));assert.throws(()=>updateWork(q,0,"change",{...change,line:{...change.line,price:"0"}},"c",day));assert.throws(()=>convertWork(q1,1,"i",day));assert.throws(()=>convertDocument(q1,"invoice","i",day));});
test("completed work becomes one linked invoice draft with locked monetary details",()=>{const w2=updateWork(q1,1,"complete",{confirmation:e},"unused",day),q2={...q1,workOrder:w2},n=convertWork(q2,2,"i",day),q3={...q2,workOrder:n.workOrder};checkWorkInvoice(q3,n.invoice);assert.equal(n.invoice.workOrderId,"w");assert.equal(calculate(n.invoice.document).total,"120.00");assert.equal(n.invoice.document.number,"");assert.throws(()=>convertWork(q3,3,"i2",day));assert.throws(()=>reviseDocument(n.invoice,0,{...n.invoice.document,discount:"5"}));assert.equal(reviseDocument(n.invoice,0,{...n.invoice.document,number:"INV1"}).document.number,"INV1");assert.deepEqual(parseDocumentBackup(makeDocumentBackup([q3,n.invoice],[],day),day).documents,[q3,n.invoice]);assert.throws(()=>makeDocumentBackup([q3],[],day));});
test("reject altered source, dates and unlinked invoice backup",()=>{assert.throws(()=>validateWorkOrder(q,{...w,sourceRevision:0},day));assert.throws(()=>validateWorkOrder(q,{...w,started:{...e,date:"2026-12-16"}},day));assert.throws(()=>makeDocumentBackup([q,{...convertDocument(accepted,"invoice","i",day)}],[],day));});

test("a work invoice draft never claims issuance in the editor or Word export",()=>{
 const completed={...q1,workOrder:updateWork(q1,1,"complete",{confirmation:e},"unused",day)};
 const {invoice,workOrder}=convertWork(completed,2,"i",day),quote={...completed,workOrder};
 const status=record=>new Map(workRows(quote,null,record).rows).get("Status");
 assert.equal(status(null),"Completed · Check linked invoice");
 assert.equal(status(invoice),"Invoice draft");
 const numbered=reviseDocument(invoice,0,{...invoice.document,number:"INV-42"});
 assert.equal(status(numbered),"Invoice draft · INV-42");
 assert.equal(status({...numbered,status:"issued"}),"Invoice issued · INV-42");
 assert.equal(status({...numbered,status:"issued",voidInfo:{reason:"Canceled"}}),"Invoice void · INV-42");
 assert.throws(()=>workStatusLabel(quote,{...invoice,id:"other"}),/do not match/);
 assert.throws(()=>status({...invoice,status:"unknown"}),/Unknown invoice/);
});

test("change orders retain their own contract totals after later approvals",()=>{
 const second={...change,number:"C2",line:{...change.line,taxRate:"10"}};
 const later={...q1,workOrder:updateWork(q1,1,"change",second,"c2",day)};
 assert.deepEqual(workRows(later,"c").totals,[
  ["Contract before change","USD 100.00"],["Change in contract total","USD 20.00"],["Contract after change","USD 120.00"]
 ]);
 assert.deepEqual(workRows(later,"c2").totals.map(r=>r[1]),["USD 120.00","USD 22.00","USD 142.00"]);
 assert.throws(()=>workRows(later,"missing"),/Choose an approved change/);
});

test("change amount reflects redistributed discounts, shipping, tax method and currency precision",()=>{
 for(const [currency,inclusive,expected] of [
  ["USD",false,["93.00","21.83","114.83"]],
  ["JPY",true,["93","20","113"]],
  ["KWD",false,["93.000","21.833","114.833"]]
 ]){
  const source={...q,document:{...q.document,currency,inclusive,discount:"10",shipping:"3"}};
  const addition={...change,line:{...change.line,taxRate:"10"}};
  const changed={...source,workOrder:updateWork(source,0,"change",addition,"c",day)};
  assert.deepEqual(workRows(changed,"c").totals.map(r=>r[1]),expected.map(n=>currency+" "+n));
 }
});

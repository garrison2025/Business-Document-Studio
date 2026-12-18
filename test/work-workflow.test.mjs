import test from "node:test";import assert from "node:assert/strict";
import {newDocument,convertDocument,reviseDocument,calculate} from "../src/core/documents.mjs";
import {transitionQuote} from "../src/core/quote-lifecycle.mjs";
import {startWorkOrder,updateWork,convertWork,checkWorkInvoice,workProjection,validateWorkOrder,workRows} from "../src/core/work-workflow.mjs";
import {makeDocumentBackup,parseDocumentBackup} from "../src/core/document-backup.mjs";
const day="2026-12-15",d={kind:"quote",currency:"USD",style:"classic",business:"Acme",customer:"Client",number:"Q1",issueDate:day,dueDate:day,discount:"0",shipping:"0",shippingRate:"0",notes:"scope",inclusive:false,example:false,lines:[{description:"Labor",quantity:"1",price:"100",taxRate:"0"}]},e={date:day,by:"Customer",reference:"Email"},draft=newDocument(d,"q"),issued=transitionQuote(draft,0,"issued",e,day),accepted=transitionQuote(issued,1,"accepted",e,day);
const input={number:"W1",scope:"Install",assignee:"Worker",confirmation:e},w=startWorkOrder(accepted,input,"w",day),q={...accepted,workOrder:w},change={number:"C1",scope:"Extra",confirmation:e,line:{description:"Extra labor",quantity:"2",price:"10",taxRate:"0"}},w1=updateWork(q,0,"change",change,"c",day),q1={...q,workOrder:w1};
test("work needs accepted quote and preserves original quote content",()=>{assert.throws(()=>startWorkOrder(draft,input,"w",day));assert.equal(w.sourceQuoteId,"q");assert.equal(w.sourceRevision,2);assert.deepEqual(q.document,accepted.document);assert.equal(calculate(workProjection(q1,w1)).total,"120.00");assert.equal(w1.changes.length,1)});
test("work changes are revision-checked and cannot repeat identity",()=>{assert.throws(()=>updateWork(q1,0,"change",change,"c2",day));assert.throws(()=>updateWork(q1,1,"change",change,"c2",day));assert.throws(()=>updateWork(q,0,"change",{...change,line:{...change.line,price:"0"}},"c",day));assert.throws(()=>convertWork(q1,1,"i",day));assert.throws(()=>convertDocument(q1,"invoice","i",day));});
test("completed work becomes one linked invoice draft with locked monetary details",()=>{const w2=updateWork(q1,1,"complete",{confirmation:e},"unused",day),q2={...q1,workOrder:w2},n=convertWork(q2,2,"i",day),q3={...q2,workOrder:n.workOrder};checkWorkInvoice(q3,n.invoice);assert.equal(n.invoice.workOrderId,"w");assert.equal(calculate(n.invoice.document).total,"120.00");assert.equal(n.invoice.document.number,"");assert.throws(()=>convertWork(q3,3,"i2",day));assert.throws(()=>reviseDocument(n.invoice,0,{...n.invoice.document,discount:"5"}));assert.equal(reviseDocument(n.invoice,0,{...n.invoice.document,number:"INV1"}).document.number,"INV1");assert.deepEqual(parseDocumentBackup(makeDocumentBackup([q3,n.invoice],[],day),day).documents,[q3,n.invoice]);assert.throws(()=>makeDocumentBackup([q3],[],day));});
test("reject altered source, dates and unlinked invoice backup",()=>{assert.throws(()=>validateWorkOrder(q,{...w,sourceRevision:0},day));assert.throws(()=>validateWorkOrder(q,{...w,started:{...e,date:"2026-12-16"}},day));assert.throws(()=>makeDocumentBackup([q,{...convertDocument(accepted,"invoice","i",day)}],[],day));});

test("approved reductions change only the agreed source item, keep audit history and survive schema 7 backup",()=>{
 const r={number:"R1",scope:"Approved lower unit price",confirmation:e,reduction:{target:0,quantity:"1",price:"75"}};
 const wr=updateWork(q1,1,"change",r,"r1",day),qr={...q1,workOrder:wr};
 assert.equal(calculate(workProjection(qr,wr)).total,"95.00");
 assert.equal(qr.document.lines[0].price,"100");assert.equal(wr.changes[0].line.price,"10");
 assert.deepEqual(workRows(qr,"r1").totals,[["Before change","USD 120.00"],["After change","USD 95.00"]]);
 const done=updateWork(qr,2,"complete",{confirmation:e},"unused",day),n=convertWork({...qr,workOrder:done},3,"i-red",day),final={...qr,workOrder:n.workOrder};
 checkWorkInvoice(final,n.invoice);assert.equal(calculate(n.invoice.document).total,"95.00");
 const raw=makeDocumentBackup([final,n.invoice],[],day);assert.equal(JSON.parse(raw).schemaVersion,7);
 assert.deepEqual(parseDocumentBackup(raw,day).documents,[final,n.invoice]);
 assert.throws(()=>parseDocumentBackup(JSON.stringify({...JSON.parse(raw),schemaVersion:6}),day),/version 7/);
});
test("quantity reduction can cancel a line, but cannot increase either rate or quantity or edit an added line",()=>{
 const change=(target,quantity,price)=>({number:"R2",scope:"Approved scope update",confirmation:e,reduction:{target,quantity,price}});
 const cancel=updateWork(q1,1,"change",change(0,"0","100"),"r2",day);assert.equal(calculate(workProjection(q1,cancel)).total,"20.00");
 for(const args of [[0,"2","10"],[0,"1","101"],[1,"0","10"],[0,"1","100"],[0,"-1","100"]])assert.throws(()=>updateWork(q1,1,"change",change(...args),"r2",day));
 assert.throws(()=>updateWork(q1,1,"change",{...change(0,"0","100"),line:{description:"mixed",quantity:"1",price:"1",taxRate:"0"}},"r2",day),/either/);
 assert.equal(calculate(workProjection(q1,w1)).total,"120.00");
});
test("reduction recalculates taxes without changing the original accepted quote",()=>{
 const taxable={...d,lines:[{description:"Labor",quantity:"2",price:"100",taxRate:"10",discountPercent:"10"}],discount:"10"};
 const start=newDocument(taxable,"taxquote"),issued=transitionQuote(start,0,"issued",e,day),accepted=transitionQuote(issued,1,"accepted",e,day);
 const source={...accepted,workOrder:startWorkOrder(accepted,input,"taxwork",day)};
 const r=updateWork(source,0,"change",{number:"R3",scope:"One unit removed",confirmation:e,reduction:{target:0,quantity:"1",price:"100"}},"taxchange",day);
 assert.equal(calculate(source.document).total,"187.00");
 assert.equal(calculate(workProjection(source,r)).total,"88.00");
 assert.equal(source.document.lines[0].quantity,"2");
 assert.throws(()=>updateWork(source,0,"change",{number:"R4",scope:"Remove everything",confirmation:e,reduction:{target:0,quantity:"0",price:"100"}},"taxchange",day),/Discount exceeds subtotal/);
});

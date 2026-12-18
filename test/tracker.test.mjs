import test from "node:test";import assert from "node:assert/strict";import {createTrackedInvoice,addTrackedEvent,trackerSummary,receiptFor} from "../src/core/tracker.mjs";
const day="2026-12-15",d={kind:"invoice",confirmed:true,business:"A",customer:"B",number:"N1",currency:"USD",total:"1000.00",issueDate:"2026-11-01",dueDate:"2026-12-01"};
const ev=(id,kind,amount,extra={})=>({id,kind,amount,date:day,confirmed:true,...extra});
test("require issued actual invoice",()=>{for(const x of [{...d,example:true},{...d,kind:"quote"},{...d,confirmed:false},{...d,issueDate:"2027-01-01"}])assert.throws(()=>createTrackedInvoice(x,"i1",day));});
test("atomic projection of payment, credit and refund",()=>{let r=createTrackedInvoice(d,"i1",day);r=addTrackedEvent(r,ev("p1","payment","300.00"),day);r=addTrackedEvent(r,ev("c1","credit","200.00"),day);r=addTrackedEvent(r,ev("r1","refund","50.00",{reversesId:"p1"}),day);assert.equal(r.revision,3);assert.deepEqual(trackerSummary([r],day),[{currency:"USD",count:1,total:"1000.00",due:"550.00",overdue:"550.00",overpayment:"0.00",netPaid:"250.00"}]);assert.equal(receiptFor(r,"p1",day).id,"receipt-p1");assert.equal(receiptFor(r,"p1",day).refundedAmount,"50.00");assert.equal(r.events.length,3);});
test("group currencies and reject future transactions",()=>{const r=createTrackedInvoice(d,"i1",day),j=createTrackedInvoice({...d,currency:"JPY",total:"500",number:"N2"},"i2",day);assert.equal(trackerSummary([r,j],day).length,2);assert.throws(()=>addTrackedEvent(r,ev("p1","payment","1.00",{date:"2026-12-16"}),day));});
test("confirmed event required and refunds bounded",()=>{const r=createTrackedInvoice(d,"i1",day);assert.throws(()=>addTrackedEvent(r,ev("p1","payment","10.00",{confirmed:false}),day));const p=addTrackedEvent(r,ev("p1","payment","10.00"),day);assert.throws(()=>addTrackedEvent(p,ev("r1","refund","11.00",{reversesId:"p1"}),day));});

test("credit reference normalization blocks reuse of legacy whitespace and Unicode variants",()=>{
 const r=createTrackedInvoice(d,"i1",day),old=addTrackedEvent(r,ev("c1","credit","100.00",{reference:"  CN-１２３  "}),day);
 assert.throws(()=>addTrackedEvent(old,ev("c2","credit","100.00",{reference:"cn-123",reason:"Duplicate"}),day),/already exists/);
 const next=addTrackedEvent(old,ev("c2","credit","100.00",{reference:"cn-124",reason:"Distinct credit"}),day);
 assert.equal(next.events.length,2);assert.equal(old.events.length,1);
});

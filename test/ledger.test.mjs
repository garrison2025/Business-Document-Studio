import test from "node:test";
import assert from "node:assert/strict";
import {projectLedger,appendEvent,makeReceipt} from "../src/core/ledger.mjs";
const inv={id:"inv1",currency:"USD",total:"1000.00",issueDate:"2026-12-01",dueDate:"2026-12-15",status:"issued"};
const date="2026-12-16",evt=(id,kind,amount,extra={})=>({id,invoiceId:"inv1",currency:"USD",date:"2026-12-10",confirmed:true,kind,amount,...extra});
const pay=evt("p1","payment","300.00"),credit=evt("c1","credit","200.00"),refund=evt("r1","refund","50.00",{reversesId:"p1"});
test("confirmed receipts do not create a second payment",()=>{const events=[pay];const r=makeReceipt(inv,events,"p1","receipt1",date);assert.equal(r.receivedAmount,"300.00");assert.equal(events.length,1);assert.equal(projectLedger(inv,events,date).due,"700.00");});
test("payment plus credit and partial refund",()=>{const r=projectLedger(inv,[pay,credit,refund],date);assert.equal(r.due,"550.00");assert.equal(r.state,"partial");assert.equal(r.overdue,true);});
test("credit reversal",()=>assert.equal(projectLedger(inv,[credit,evt("cr1","credit-reversal","50.00",{reversesId:"c1"})],date).due,"850.00"));
test("overpayment separate from balance",()=>{const r=projectLedger(inv,[evt("p2","payment","1200.00")],date);assert.equal(r.due,"0.00");assert.equal(r.overpayment,"200.00");assert.equal(r.state,"overpaid");assert.equal(r.overdue,false);});
test("due date is not overdue",()=>assert.equal(projectLedger(inv,[],"2026-12-15").overdue,false));
test("immutable append rejects duplicate, excess refunds and mismatches",()=>{const e=[pay];for(const x of [pay,evt("r2","refund","301.00",{reversesId:"p1"}),evt("bad","payment","1.00",{currency:"EUR"}),evt("bad2","payment","1.00",{confirmed:false}),evt("bad3","credit","1000.01")])assert.throws(()=>appendEvent(inv,e,x,date));assert.equal(e.length,1);});
test("no draft or void payment, no fictitious receipt",()=>{assert.throws(()=>projectLedger({...inv,status:"draft"},[pay],date));assert.throws(()=>projectLedger({...inv,status:"void"},[pay],date));assert.throws(()=>makeReceipt(inv,[],"missing","r1",date));});
test("currency-specific precision",()=>{const j={...inv,currency:"JPY",total:"1000"};assert.equal(projectLedger(j,[evt("p3","payment","125",{currency:"JPY"})],date).due,"875");assert.throws(()=>projectLedger(j,[evt("p4","payment","1.5",{currency:"JPY"})],date));});

test("linked receipt formats the original amount like refunds without changing the stored payment",()=>{
 for(const [currency,total,raw,canonical,refundAmount,canonicalRefund] of [
  ["USD","100.00","25","25.00","5","5.00"],
  ["JPY","100","025","25","5","5"],
  ["KWD","100.000","25.1","25.100","5.01","5.010"]
 ]){
  const source={...inv,currency,total};
  const events=[evt("case-payment","payment",raw,{currency}),evt("case-refund","refund",refundAmount,{currency,reversesId:"case-payment"})];
  const before=structuredClone(events);
  const r=makeReceipt(source,events,"case-payment","fixed-reference",date);
  assert.deepEqual([r.receivedAmount,r.refundedAmount,r.id,r.paymentId],[canonical,canonicalRefund,"fixed-reference","case-payment"]);
  assert.deepEqual(events,before);
 }
});

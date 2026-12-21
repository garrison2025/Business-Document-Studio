import test from "node:test";
import assert from "node:assert/strict";
import {depositHeld,receiptFor,createTrackedInvoice,addTrackedEvent,moveDeposit,trackerSummary,depositRemaining} from "../src/core/tracker.mjs";
import {projectLedger} from "../src/core/ledger.mjs";
import {parseBackup} from "../src/core/backup.mjs";
const day="2025-05-12",invoice=id=>createTrackedInvoice({kind:"invoice",confirmed:true,number:id,business:"Studio",customer:"Client",currency:"USD",issueDate:day,dueDate:day,total:"300.00"},id,day);
const source=addTrackedEvent({...invoice("A"),sourceDocumentId:"d",sourceRoot:"d"},{kind:"payment",advanceDocumentId:"d",id:"p",date:day,method:"Bank",reference:"D1",amount:"150.00",confirmed:true},day,{allowAdvance:true});
const target=invoice("B"),request={operationId:"abc",paymentId:"p",value:"50"};
const due=r=>projectLedger(r,r.events,day).due;
const restore=invoices=>parseBackup(JSON.stringify({schemaVersion:1,invoices}),day);
test("V15-08 one deposit, two balances, one receipt, retry and reversal",()=>{
 const rows=moveDeposit(source,target,request,day);
 const [a,b]=restore(rows);
 assert.deepEqual([due(a),due(b)],["200.00","250.00"]);
 assert.equal(trackerSummary([a,b],day)[0].netPaid,"150.00");
 assert.equal([a,b].flatMap(r=>r.events).filter(e=>e.kind==="payment").length,1);
 assert.deepEqual(moveDeposit(a,b,request,day),[a,b]);
 assert.equal(depositRemaining(a,a.events[0]),"100.00");
 assert.throws(()=>moveDeposit(a,b,{...request,value:"100.01",operationId:"two"},day),/exceeds/);
 assert.throws(()=>addTrackedEvent(a,{kind:"refund",date:day,id:"ref",amount:"101",confirmed:true,reversesId:"p"},day),/Refund/);
 const undone=restore(moveDeposit(a,b,{operationId:"undo",undoId:"out-abc"},day));
 assert.deepEqual(undone.map(due),["150.00","300.00"]);
 assert.throws(()=>moveDeposit(...undone,{operationId:"again",undoId:"out-abc"},day));
});
test("allocation backup rejects orphaned or mismatched entries and cross-account transfers",()=>{
 const [a,b]=moveDeposit(source,target,request,day);
 assert.throws(()=>restore([a]),/pair/);
 assert.throws(()=>restore([a,{...b,events:[{...b.events[0],amount:"51.00"}]}]),/pair/);
 for(const changed of [{customer:"Else"},{currency:"EUR"},{business:"Other"},{id:"A"},{status:"void"},{total:"49.99"}])
  assert.throws(()=>moveDeposit(source,{...target,...changed},request,day));
});
test("hold, reapply and refund keep cash separate from the invoice balance across restore",()=>{
 const action=(r,kind,value,id)=>addTrackedEvent(r,{kind,id,amount:value,date:day,confirmed:true,reversesId:"p"},day);
 const [a,b]=moveDeposit(source,target,request,day);
 assert.throws(()=>action(a,"refund","1","f"),/Release/);
 const release=action(a,"deposit-release","40","rel");
 assert.equal(due(release),"240.00");
 assert.equal(depositRemaining(release,source.events[0]),"60.00");
 assert.equal(depositHeld(release,source.events[0]),"40.00");
 assert.equal(trackerSummary([release,b],day)[0].netPaid,"150.00");
 assert.throws(()=>action(release,"deposit-apply","41","bad"),/exceeds/);
 assert.throws(()=>action(release,"refund","41","bad"),/exceeds/);
 assert.throws(()=>moveDeposit(release,b,{...request,operationId:"another",value:"61"},day),/exceeds/);
 const partial=action(release,"deposit-apply","15","reapply");
 const [r,t]=restore([action(partial,"refund","20","refund1"),b]);
 assert.deepEqual([due(r),due(t)],["225.00","250.00"]);
 const summary=trackerSummary([r,t],day)[0];
 assert.equal(summary.netPaid,"130.00");assert.equal(summary.unallocated,"5.00");
 assert.equal(receiptFor(r,"p",day).refundedAmount,"20.00");
 assert.equal(depositRemaining(r,r.events[0]),"75.00");
 assert.throws(()=>action(r,"refund","6","bad"),/exceeds/);
});
test("a historical refund before the first release stays attached to its original payment",()=>{
 const old=addTrackedEvent(source,{kind:"refund",id:"historical",amount:"20",date:day,confirmed:true,reversesId:"p"},day,{allowAdvance:true});
 const [r]=restore([addTrackedEvent(old,{kind:"deposit-release",amount:"30",confirmed:true,id:"rel",date:day,reversesId:"p"},day)]);
 assert.equal(due(r),"200.00");assert.equal(depositHeld(r,r.events[0]),"30.00");
 assert.equal(depositRemaining(r,r.events[0]),"100.00");
});

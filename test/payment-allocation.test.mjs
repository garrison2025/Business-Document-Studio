import test from "node:test";
import assert from "node:assert/strict";
import {createTrackedInvoice,addTrackedEvent,moveDeposit,trackerSummary,depositRemaining} from "../src/core/tracker.mjs";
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

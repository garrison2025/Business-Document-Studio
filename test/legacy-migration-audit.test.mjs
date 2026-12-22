import test from "node:test";
import assert from "node:assert/strict";
import {formatR51RecoverySnapshot} from "../src/core/r51-recovery.mjs";
import {createTrackedInvoice,addTrackedEvent,voidTrackedInvoice} from "../src/core/tracker.mjs";
import {auditLegacyRecoveryForMigration,compareLegacyRecoveryReadback} from "../src/core/legacy-migration-audit.mjs";
const date="2026-12-15",asOf="2026-12-22";
function invoice(id,currency,total){
 const r=createTrackedInvoice({kind:"invoice",confirmed:true,number:"N-"+id,business:"Synthetic Business",customer:"Synthetic Customer",currency,total,issueDate:date,dueDate:date},id,date);
 return {...r,businessKey:r.business.toLowerCase(),numberKey:r.number.toLowerCase()};
}
function event(r,id,kind,amount,reversesId=""){
 return addTrackedEvent(r,{id,kind,amount,date,confirmed:true,reversesId,method:"Test",reference:"Fixture "+id,...(kind==="credit"?{reason:"Correction"}:{})},date);
}
function fixture(){
 let a=invoice("usd","USD","1000.00");
 a=event(a,"p1","payment","400.00");a=event(a,"r1","refund","50.00","p1");a=event(a,"c1","credit","100.00");a=event(a,"c2","credit-reversal","20.00","c1");
 const b=event(invoice("jpy","JPY","1000"),"p2","payment","400");
 const c=event(invoice("kwd","KWD","1.005"),"p3","payment","0.001");
 const d=voidTrackedInvoice(invoice("void1","USD","10.00"),0,{date,by:"Fixture",reason:"Canceled"},date);
 return {generation:6,date,stores:{documents:[],invoices:[a,b,c,d].map(x=>[x.id,x]),operations:[],entries:[],workspace:[
 ["legacyMigration",1],["r51Generation",{scope:"r51-cleaning-linked-quote",generation:5}],["stableRowGeneration",{scope:"bds-stable-row-allocation",generation:6}],["settings:theme:v1","light"]
 ]}};
}
const raw=a=>formatR51RecoverySnapshot(a);
test("migration baseline reconciles receipts, refunds, credits, voids and separate currency balances",async()=>{
 const a=await auditLegacyRecoveryForMigration(raw(fixture()),asOf);
 assert.deepEqual(a.events,{payment:3,refund:1,credit:1,"credit-reversal":1});
 const usd=a.financialSummary.find(x=>x.currency==="USD");
 assert.equal(usd.total,"1000.00");assert.equal(usd.due,"570.00");assert.equal(usd.netPaid,"350.00");
 assert.equal(a.financialSummary.find(x=>x.currency==="JPY").due,"600");
 assert.equal(a.financialSummary.find(x=>x.currency==="KWD").due,"1.004");
 assert.equal(a.currencyCounts.find(x=>x.currency==="USD").void,1);
 assert.equal(a.ledgerReadback.find(x=>x.id==="usd").receipts[0].refundedAmount,"50.00");
 assert.equal(a.ledgerReadback.find(x=>x.id==="usd").credits[0].netCredit,"80.00");
});
test("exact legacy readback permits record/property ordering and a later capture date",async()=>{
 const original=fixture(),next=structuredClone(original);
 next.date=asOf;next.stores.invoices.reverse();next.stores.workspace.reverse();
 next.stores.invoices[0][1]=Object.fromEntries(Object.entries(next.stores.invoices[0][1]).reverse());
 assert.equal((await compareLegacyRecoveryReadback(raw(original),raw(next),asOf)).legacyEvidencePreserved,true);
});
test("comparison rejects missing invoices, altered receipt identity and settings despite equal totals",async()=>{
 const original=fixture();
 for(const mutate of [x=>x.stores.invoices.pop(),x=>x.stores.invoices[0][1].events[0].reference="Changed reference",x=>x.stores.workspace.pop(),x=>x.stores.invoices[0][1].events[0].id="other-payment"]){
  const next=structuredClone(original);mutate(next);
  await assert.rejects(compareLegacyRecoveryReadback(raw(original),raw(next),asOf));
 }
});
test("original recovery validator refuses invalid data before baseline calculation",async()=>{
 const a=fixture();a.stores.invoices[0][1].events[1].amount="401.00";
 await assert.rejects(auditLegacyRecoveryForMigration(raw(a),asOf));
});
import {newIndustry} from "../src/core/industry-workflow.mjs";
import {recordDeposit,depositEvent} from "../src/core/advance-payment.mjs";
import {prepareIssue} from "../src/core/documents.mjs";
test("draft deposits remain separate from issued receipt totals, with original payment IDs",async()=>{
 const a=fixture();
 const input={path:"/invoice/contractor/",number:"CON1",business:"Synthetic Business",customer:"Synthetic Customer",date,target:"2026-12-30",currency:"USD",scope:"Work",notes:"",mode:"items",discount:"0",inclusive:false,progressTax:"0",progress:{},fields:{site:"Project"},lines:[{category:"labor",description:"Labor",quantity:"3",price:"60",taxRate:"0"},{category:"materials",description:"Materials",quantity:"2",price:"45",taxRate:"0"}]};
 const details={date:"2026-12-10",amount:"100",method:"Bank transfer",reference:"DEP1",confirmed:true};
 const d=recordDeposit(newIndustry(input,"draftdep"),0,details,"dep1",date);
 const i=recordDeposit(newIndustry({...input,number:"CON2"},"issueddep"),0,{...details,reference:"DEP2"},"dep2",date);
 let ledger={...createTrackedInvoice(prepareIssue(i,i.revision,i.document),"i2",date),sourceDocumentId:i.id,sourceRoot:i.rootId};
 ledger={...addTrackedEvent(ledger,depositEvent(i,date),date,{allowAdvance:true}),businessKey:ledger.business.toLowerCase(),numberKey:ledger.number.toLowerCase()};
 const issued={...i,status:"issued",revision:i.revision+1,trackerId:ledger.id,history:[]};
 a.stores.documents.push([d.id,d],[issued.id,issued]);a.stores.invoices.push([ledger.id,ledger]);
 const report=await auditLegacyRecoveryForMigration(raw(a),asOf);
 const usd=report.currencyCounts.find(x=>x.currency==="USD");
 assert.equal(usd.draftDeposits,1);assert.equal(usd.issuedDeposits,1);assert.equal(usd.receipts,2);
 assert.deepEqual(report.deposits.map(x=>[x.paymentId,x.status,x.amount]),[["dep1","draft","100.00"],["dep2","issued","100.00"]]);
 assert.equal(report.financialSummary.find(x=>x.currency==="USD").due,"740.00");
 assert.equal(report.financialSummary.find(x=>x.currency==="USD").netPaid,"450.00");
 const after=structuredClone(a);after.stores.documents[0][1].advancePayment.amount="101.00";
 await assert.rejects(compareLegacyRecoveryReadback(raw(a),raw(after),asOf));
});


import {saveOperationRecord,confirmOperation,newLinkedDelivery} from "../src/core/operation-workflow.mjs";
import {party,catalog} from "../src/core/library.mjs";
function fixtureWithOperationsAndLibrary(){
 const a=fixture();
 const purchase={kind:"purchase",number:"PO-1",from:"Synthetic Business",to:"Synthetic Supplier",date,target:"2026-12-30",reference:"Order R1",address:"Synthetic warehouse",notes:"Original purchase notes",approver:"Synthetic approver",deliveryTerms:"Ground",currency:"USD",discount:"0",shipping:"0",shippingRate:"0",inclusive:false,lines:[{description:"Synthetic widget",quantity:"10",price:"25",taxRate:"0"}]};
 const draft=saveOperationRecord([],null,purchase,asOf,"purchase1");
 const approved=confirmOperation([draft],draft,asOf);
 const delivery=newLinkedDelivery([approved],approved,"delivery1",asOf);
 const saved=saveOperationRecord([approved,delivery],delivery,{...delivery.input,number:"DN-1",lines:[{...delivery.input.lines[0],delivered:"4"}]},asOf);
 const dispatched=confirmOperation([approved,saved],saved,asOf);
 a.stores.operations=[approved,dispatched].map(x=>[x.id,x]);
 a.stores.entries=[party("business","Synthetic Business"),party("customer","Synthetic Customer"),catalog({description:"Synthetic widget",price:"25",taxRate:"0"},"USD")].map(x=>[x.key,x]);
 return a;
}
test("legacy reconciliation preserves approved purchase, partial dispatch and reusable library entries",async()=>{
 const original=fixtureWithOperationsAndLibrary(),next=structuredClone(original);
 next.stores.operations.reverse();next.stores.entries.reverse();next.date=asOf;
 const result=await compareLegacyRecoveryReadback(raw(original),raw(next),asOf);
 assert.equal(result.legacyEvidencePreserved,true);
 assert.equal(result.baseline.storeCounts.operations,2);
 assert.equal(result.baseline.storeCounts.entries,3);
 assert.deepEqual(result.baseline.financialSummary,result.readback.financialSummary);
});
test("valid but changed purchase or shipment metadata and library records cannot pass reconciliation",async()=>{
 const original=fixtureWithOperationsAndLibrary(),before=await auditLegacyRecoveryForMigration(raw(original),asOf);
 const cases=[
  ["operations",x=>{x.stores.operations[0][1].input.notes="Changed purchase notes"}],
  ["operations",x=>{x.stores.operations[1][1].input.lines[0].delivered="5"}],
  ["entries",x=>{x.stores.entries[2][1].price="26"}],
  ["entries",x=>{x.stores.entries.splice(1,1)}]
 ];
 for(const [store,mutate] of cases){
  const next=structuredClone(original);mutate(next);
  // Both snapshots must independently validate and retain exact issued balances.
  // Only the preservation check should refuse the change.
  const after=await auditLegacyRecoveryForMigration(raw(next),asOf);
  assert.deepEqual(after.financialSummary,before.financialSummary);
  await assert.rejects(compareLegacyRecoveryReadback(raw(original),raw(next),asOf),new RegExp("Legacy readback record (count differs|differs) in "+store));
 }
});

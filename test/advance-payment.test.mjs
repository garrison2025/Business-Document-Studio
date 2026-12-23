import test from "node:test";import assert from "node:assert/strict";
import {newIndustry,reviseIndustry,deriveIndustry} from "../src/core/industry-workflow.mjs";
import {recordDeposit,depositEvent,depositRows} from "../src/core/advance-payment.mjs";
import {prepareIssue} from "../src/core/documents.mjs";
import {createTrackedInvoice,addTrackedEvent} from "../src/core/tracker.mjs";
import {projectLedger} from "../src/core/ledger.mjs";
import {makeDocumentBackup,parseDocumentBackup} from "../src/core/document-backup.mjs";
import {presetFor} from "../src/core/industry-presets.mjs";
const day="2026-12-15",input={path:"/invoice/contractor/",number:"I1",business:"Business",customer:"Client",date:day,target:"2026-12-30",currency:"USD",scope:"Work",notes:"",mode:"items",discount:"0",inclusive:false,progressTax:"0",progress:{},fields:{site:"Project"},lines:[{category:"labor",description:"Labor",quantity:"3",price:"60",taxRate:"0"},{category:"materials",description:"Materials",quantity:"2",price:"45",taxRate:"0"}]},base=newIndustry(input,"d1"),details={date:"2026-12-10",amount:"100",method:"Bank transfer",reference:"DEP1",confirmed:true};
test("R25 exact gross and outstanding, deposit linked once with original date and ID",()=>{const d=recordDeposit(base,0,details,"dep1",day);assert.equal(d.document.discount,"0");assert.equal(d.advancePayment.amount,"100.00");assert.equal(d.revision,1);assert.throws(()=>recordDeposit(d,1,details,"dep2",day));assert.throws(()=>reviseIndustry(d,1,{...d.industryInput,customer:"Other"}));assert.equal(deriveIndustry(d,"copy","d2",day).advancePayment,undefined);const e=depositEvent(d,day),r={...createTrackedInvoice(prepareIssue(d,1,d.document),"i1",day),sourceDocumentId:d.id,sourceRoot:d.rootId};assert.equal(r.total,"270.00");assert.throws(()=>addTrackedEvent(r,e,day));const t=addTrackedEvent(r,e,day,{allowAdvance:true});assert.equal(projectLedger(t,t.events,day).due,"170.00");assert.equal(t.events[0].id,"dep1");assert.equal(t.events[0].date,"2026-12-10");assert.throws(()=>addTrackedEvent(t,{...e,id:"dep2"},day,{allowAdvance:true}));assert.ok(depositRows(d,r.total).some(x=>x[1]==="USD 170.00"));const issued={...d,status:"issued",revision:2,trackerId:"i1",history:[]};assert.equal(parseDocumentBackup(makeDocumentBackup([issued],[t],day),day).documents[0].advancePayment.id,"dep1");assert.throws(()=>makeDocumentBackup([issued],[r],day));assert.equal(parseDocumentBackup(makeDocumentBackup([d],[],day),day).documents[0].advancePayment.id,"dep1");});
test("deposit rejects unconfirmed, future, excess precision and unrelated routes",()=>{for(const x of [{confirmed:false},{date:"2026-12-16"},{amount:"100.001"},{amount:"0"}])assert.throws(()=>recordDeposit(base,0,{...details,...x},"dep1",day));assert.throws(()=>recordDeposit({...base,industryInput:{...base.industryInput,path:"/invoice/cleaning/"}},0,details,"dep1",day));});
test("merged presets use existing routes",()=>{assert.equal(presetFor("/invoice/contractor/").label,"Subcontractor");assert.equal(presetFor("/invoice/cleaning/").charges[2][0],"extra");assert.equal(presetFor("/invoice/web-development/").label,"Software development");assert.equal(presetFor("/invoice/subcontractor/"),null);});

import {depositConflictCheck} from "../src/core/advance-payment.mjs";
import {mergeDocumentBackup} from "../src/core/document-backup.mjs";
const draft=recordDeposit(base,0,details,"dep1",day);
const regular=createTrackedInvoice({kind:"invoice",confirmed:true,business:"BUSINESS",customer:"Another client",currency:"USD",number:"I2",total:"200.00",issueDate:day,dueDate:day},"i2",day);
const paid=addTrackedEvent(regular,{kind:"payment",confirmed:true,id:"p2",date:day,amount:"17",reference:"  ｄｅｐ１ ",method:"Cash"},day);
const issuedLedger=addTrackedEvent({...createTrackedInvoice(prepareIssue(draft,1,draft.document),"i1",day),sourceDocumentId:draft.id,sourceRoot:draft.rootId},depositEvent(draft,day),day,{allowAdvance:true});
test("deposit reference is protected on draft and issued records, in either order",()=>{
 for(const source of [draft,issuedLedger]){
  assert.throws(()=>depositConflictCheck([paid])(source),/pre-issue deposit/);
  assert.throws(()=>depositConflictCheck([source])(paid),/pre-issue deposit/);
  assert.throws(()=>depositConflictCheck([source,paid]),/pre-issue deposit/);
  assert.throws(()=>depositConflictCheck([paid,source]),/pre-issue deposit/);
 }
});
test("ordinary references can repeat and unrelated businesses and currencies are independent",()=>{
 assert.doesNotThrow(()=>depositConflictCheck([paid,paid]));
 assert.doesNotThrow(()=>depositConflictCheck([draft,{...paid,business:"Other"},{...paid,currency:"CAD"}]));
 assert.equal(depositConflictCheck([regular]),null);
});
test("partial deposit refund changes the balance but does not free the reference",()=>{
 const refunded=addTrackedEvent(issuedLedger,{kind:"refund",confirmed:true,id:"r1",reversesId:"dep1",date:day,amount:"25",reference:"DEP1"},day);
 assert.equal(projectLedger(refunded,refunded.events,day).due,"195.00");
 assert.doesNotThrow(()=>depositConflictCheck([refunded]));
 assert.throws(()=>depositConflictCheck([paid])(refunded),/pre-issue deposit/);
 assert.throws(()=>addTrackedEvent(refunded,{kind:"refund",confirmed:true,id:"r2",reversesId:"dep1",date:day,amount:"75.01"},day),/exceeds/);
});
test("full workspace merge rejects cross-backup conflicts while a real issued deposit restores once",()=>{
 const restore=(documents,invoices)=>parseDocumentBackup(makeDocumentBackup(documents,invoices,day),day);
 assert.throws(()=>mergeDocumentBackup([draft],[],restore([],[paid]),[],day),/pre-issue deposit/);
 assert.throws(()=>mergeDocumentBackup([],[paid],restore([draft],[]),[],day),/pre-issue deposit/);
 const issued={...draft,status:"issued",revision:2,trackerId:"i1",history:[]};
 const restored=mergeDocumentBackup([],[],restore([issued],[issuedLedger]),[],day);
 assert.equal(restored.invoices[0].events.length,1);
});

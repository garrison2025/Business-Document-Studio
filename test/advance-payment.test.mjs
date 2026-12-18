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

test("confirmed deposit reserves its reference, including cross-backup and detached ledger records",async()=>{
 const {assertPaymentReference,assertDepositMerge}=await import("../src/core/deposit-references.mjs");
 const d=recordDeposit(base,0,details,"dep1",day),p=d.advancePayment;
 const ordinary={id:"ordinary",kind:"payment",reference:"  ｄｅｐ１  ",business:"business",currency:"USD"};
 const invoice={id:"other",business:"Business",currency:"USD",events:[ordinary]};
 assert.throws(()=>assertPaymentReference(ordinary,[d],[]),/Payment reference already recorded/);
 assert.throws(()=>assertPaymentReference(p,[],[invoice],{deposit:true}),/Payment reference already recorded/);
 assert.throws(()=>assertDepositMerge([d],[],[],[invoice]),/Payment reference already recorded/);
 assert.throws(()=>assertDepositMerge([],[invoice],[d],[]),/Payment reference already recorded/);
 const detached={...invoice,events:[{...ordinary,id:"dep-other",advanceDocumentId:"detached"}]};
 assert.throws(()=>assertPaymentReference(ordinary,[],[detached]),/Payment reference already recorded/);
 assert.doesNotThrow(()=>assertPaymentReference({...ordinary,reference:"another"},[d],[invoice]));
 assert.doesNotThrow(()=>assertPaymentReference({...ordinary,id:"ordinary2"},[],[invoice])); // shared ordinary remittance
 assert.doesNotThrow(()=>assertPaymentReference({...ordinary,business:"Different business"},[d],[invoice]));
 assert.doesNotThrow(()=>assertPaymentReference({...ordinary,currency:"EUR"},[d],[invoice]));
 assert.doesNotThrow(()=>assertPaymentReference({...ordinary,reference:""},[d],[invoice]));
});

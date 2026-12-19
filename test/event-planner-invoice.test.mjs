import test from "node:test";
import assert from "node:assert/strict";
import {compileIndustry,industryRows} from "../src/core/industry.mjs";
import {eventPlannerInvoiceExample,eventPlannerInvoiceRoute} from "../src/core/event-planner-invoice.mjs";
import {industryTargets,newIndustry,deriveIndustry,reviseIndustry} from "../src/core/industry-workflow.mjs";
import {recordDeposit,depositEvent,supportsAdvancePayment} from "../src/core/advance-payment.mjs";
import {prepareIssue} from "../src/core/documents.mjs";
import {createTrackedInvoice,addTrackedEvent} from "../src/core/tracker.mjs";
import {projectLedger} from "../src/core/ledger.mjs";
import {makeDocumentBackup,parseDocumentBackup} from "../src/core/document-backup.mjs";
import {eventPlannerInvoiceBlank,eventPlannerExampleRows} from "../src/public/event-planner-invoice-page.mjs";

const asOf="2026-12-06",example=eventPlannerInvoiceExample(),deposit={
 date:"2026-12-05",amount:"150",method:"Bank transfer",reference:"QA-DEP-R78",confirmed:true
};
test("R78 separate planning and supplier cost; event date can follow issue",()=>{
 const r=compileIndustry(example),view=industryRows(r);
 assert.equal(r.totals.subtotal,"500.00");assert.equal(r.totals.total,"500.00");
 assert.equal(r.fields.eventDate,"2026-12-20");assert.equal(r.fields.billingStage,"Planning milestone");
 assert.deepEqual(view.items.slice(1).map(row=>[row[1],row[5]]),[["Planning","400.00"],["Vendor cost","100.00"]]);
 const d=eventPlannerExampleRows();assert.deepEqual(d.totals.slice(-2),[["Example confirmed deposit","USD 150.00"],["Balance after deposit","USD 350.00"]]);
 assert.equal(eventPlannerInvoiceBlank().rows.find(([k])=>k==="Event date")[1],"");
 assert.deepEqual(industryTargets(eventPlannerInvoiceRoute.path),[]);
 assert.throws(()=>compileIndustry({...example,fields:{...example.fields,eventName:""}}),/event name/);
 assert.throws(()=>compileIndustry({...example,fields:{...example.fields,eventDate:""}}),/event date/);
 assert.throws(()=>compileIndustry({...example,fields:{...example.fields,billingStage:""}}),/billing stage/);
 assert.throws(()=>compileIndustry({...example,lines:[{...example.lines[0],category:"deposit",price:"-150"}]}),/Invalid industry charge/);
});
test("R78 linked original domestic deposit pays only once; copies and quote state remain independent",()=>{
 const d=newIndustry(example,"document-r78");
 assert.equal(supportsAdvancePayment("/invoice/contractor/"),true);
 assert.equal(supportsAdvancePayment("/invoice/catering/"),false);
 assert.throws(()=>recordDeposit(d,0,{...deposit,confirmed:false},"p-r78",asOf),/confirmed/);
 assert.throws(()=>recordDeposit(d,0,{...deposit,date:"2026-12-07"},"p-r78",asOf),/date differs/);
 const paid=recordDeposit(d,0,deposit,"p-r78",asOf);
 assert.equal(paid.document.discount,"0");assert.equal(paid.advancePayment.amount,"150.00");
 assert.throws(()=>recordDeposit(paid,1,deposit,"retry-r78",asOf));
 assert.throws(()=>reviseIndustry(paid,1,{...paid.industryInput,customer:"Wrong client"}),/parties/);
 assert.equal(deriveIndustry(paid,"copy","fresh-copy",asOf).advancePayment,undefined);
 assert.equal(paid.quoteLifecycle,undefined);
 const i={...createTrackedInvoice(prepareIssue(paid,1,paid.document),"invoice-r78",asOf),sourceDocumentId:d.id,sourceRoot:d.rootId};
 const payment=depositEvent(paid,asOf);assert.throws(()=>addTrackedEvent(i,payment,asOf),/once at issuance/);
 const linked=addTrackedEvent(i,payment,asOf,{allowAdvance:true});assert.equal(linked.events[0].id,"p-r78");
 assert.throws(()=>addTrackedEvent(linked,{...payment,id:"different-id"},asOf,{allowAdvance:true}),/once at issuance/);
 assert.equal(projectLedger(linked,linked.events,asOf).due,"350.00");
 const other=addTrackedEvent(linked,{id:"second-payment",kind:"payment",date:asOf,amount:"25",method:payment.method,reference:payment.reference,confirmed:true},asOf);
 assert.equal(projectLedger(other,other.events,asOf).due,"325.00");
 const issued={...paid,status:"issued",revision:2,trackerId:linked.id,history:[]};
 const backed=parseDocumentBackup(makeDocumentBackup([issued],[linked],asOf),asOf);
 assert.equal(backed.documents[0].advancePayment.id,"p-r78");
 assert.equal(backed.invoices[0].events.filter(x=>x.advanceDocumentId===d.id).length,1);
 assert.throws(()=>makeDocumentBackup([issued],[i],asOf),/Deposit and linked ledger payment differ/);
});

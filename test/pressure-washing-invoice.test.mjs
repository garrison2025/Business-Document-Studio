import test from "node:test";
import assert from "node:assert/strict";
import {compileIndustry,industryRows} from "../src/core/industry.mjs";
import {canonicalIndustry,newIndustry} from "../src/core/industry-workflow.mjs";
import {profiles,industryRoutes,frozenIndustryRoutes} from "../src/core/industry-config.mjs";
import {priorityDocument} from "../src/config/priority-content.mjs";
import {samplePressureWashingInvoice} from "../src/core/pressure-washing-invoice.mjs";
import {pressureWashingInvoicePreviewMetadata,pressureWashingBlank} from "../src/public/pressure-washing-invoice-page.mjs";

test("R79: wash only the completed 500 sq ft; an agreed $50 job fee brings the $150 area charge to $200",()=>{
 const d=compileIndustry(samplePressureWashingInvoice()),table=industryRows(d);
 assert.equal(d.totals.total,"200.00");
 assert.deepEqual(d.lines.map(l=>[l.category,l.quantity,l.unit,l.gross]),[["washed-area","500","sq ft","150.00"],["equipment","1","job","50.00"]]);
 assert.equal(table.rows.find(([key])=>key==="Area not billed (optional)")?.[1],"Side walkway not serviced");
 assert.equal(table.rows.find(([key])=>key==="Approved work order or estimate reference (optional)")?.[1],"EST-W18");
 assert.equal(table.totals.at(-1)[1],"USD 200.00");
 assert.match(table.notice,/No payment recorded/);
 assert.ok(pressureWashingBlank().rows.slice(1).every(([,v])=>v===""));
});
test("P79 reconciles exact measured splits, rejects overlapping area and quantity-multiplied fees",()=>{
 const b=samplePressureWashingInvoice(),[wash,fee]=b.lines;
 const run=(lines,fields={})=>compileIndustry({...b,lines,fields:{...b.fields,...fields}});
 assert.equal(run([{...wash,quantity:"300.125125",source:"manual"},{...wash,quantity:"199.874875",source:"manual"},fee]).totals.total,"200.00");
 assert.throws(()=>run([wash,wash,fee]),/add up to the completed/i);
 assert.throws(()=>run([{...wash,source:"manual",quantity:"499.999999"},fee]),/add up/i);
 assert.throws(()=>run([wash,{...fee,quantity:"2"}]),/one job charge/i);
 assert.throws(()=>run([fee]),/add a completed surface/i);
 assert.throws(()=>run([wash,fee],{completedOn:"2026-12-08"}),/completion cannot be after/i);
 assert.throws(()=>run([wash,fee],{surface:""}),/name the finished surface/i);
 assert.equal(run([wash,fee,{...fee,category:"supplies",price:"12"}]).totals.total,"212.00");
});
test("P58 stays frozen and a P79 local draft preserves approved-scope reference, never an estimate or receipt",()=>{
 const estimate=industryRoutes.find(r=>r.path==="/estimate/pressure-washing/");
 const selected=industryRoutes.find(r=>r.path===pressureWashingInvoicePreviewMetadata.path);
 assert.equal(estimate.industry,"pressure-washing");assert.equal(selected.industry,"pressure-washing-invoice");
 assert.notEqual(profiles[estimate.industry],profiles[selected.industry]);assert.equal(frozenIndustryRoutes.length,49);
 assert.match(priorityDocument(estimate.path,true).notice,/Estimate only/i);
 const input={...samplePressureWashingInvoice(),progressTax:"0",confirmed:true,paid:"200.00",estimateImported:true};
 const {input:clean}=canonicalIndustry(input),rec=newIndustry(input,"qa-p79");
 assert.equal(clean.fields.approvalRef,"EST-W18");assert.equal(clean.fields.completedArea,"500");
 assert.equal(rec.status,"draft");assert.equal(Object.hasOwn(clean,"paid"),false);
 assert.equal(rec.industryInput.path,selected.path);
});

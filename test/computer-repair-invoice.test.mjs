import test from "node:test";
import assert from "node:assert/strict";
import {compileIndustry,industryRows} from "../src/core/industry.mjs";
import {canonicalIndustry,newIndustry,reviseIndustry,cleanIndustryHistory} from "../src/core/industry-workflow.mjs";
import {computerRepairPreviewMetadata,computerRepairBlank} from "../src/public/computer-repair-invoice-page.mjs";
import {sampleComputerRepairInvoice} from "../src/core/computer-repair-invoice.mjs";

test("R77: completed work $40 diagnostics + $65 part + 2 hours at $45, confirmed wording only",()=>{
 const input=sampleComputerRepairInvoice(),d=compileIndustry(input),out=industryRows(d);
 assert.equal(d.totals.total,"195.00");
 assert.deepEqual(d.lines.map(l=>[l.category,l.unit,l.gross]),[["diagnostic","job","40.00"],["part","unit","65.00"],["labor","hour","90.00"]]);
 assert.deepEqual(out.items.slice(1).map(r=>r[0].split(":")[0]),["Diagnostic fee","Replacement part","Repair labor"]);
 assert.equal(out.rows.find(([k])=>k==="Agreed warranty wording (optional)")?.[1],input.fields.warrantyNote);
 assert.ok(!out.rows.some(([k])=>k==="Warranty wording confirmation"));
 assert.equal(out.totals.at(-1)[1],"USD 195.00");
 assert.match(out.notice,/No payment recorded/);assert.equal(computerRepairPreviewMetadata.indexable,false);
 assert.ok(computerRepairBlank().rows.slice(1).every(([,v])=>v===""));
});
test("P77 requires alias and completed record; no confirmation default or unexpected credential fields",()=>{
 const base=sampleComputerRepairInvoice(),change=patch=>compileIndustry({...base,fields:{...base.fields,...patch}});
 for(const value of ["","staff@example.invalid","SENSITIVE".repeat(6)])assert.throws(()=>change({deviceAlias:value}),/short device alias/i);
 assert.throws(()=>change({repairSummary:""}),/work completed/i);
 assert.throws(()=>change({warrantyConfirmed:""}),/confirm the agreed/i);
 assert.throws(()=>change({warrantyConfirmed:"yes"}),/invalid warranty/i);
 assert.throws(()=>change({warrantyNote:""}),/enter the agreed/i);
 const untouched=industryRows(change({warrantyNote:"",warrantyConfirmed:"",password:"NOT-A-PASSWORD",fullSerial:"NOT-A-SERIAL"}));
 assert.ok(!JSON.stringify(untouched).includes("NOT-A-"));
 assert.ok(!untouched.rows.some(([key])=>key.startsWith("Agreed warranty")));
});
test("P77 keeps exact repair and operator-confirmed text in local revisions without recording payment",()=>{
 const source=sampleComputerRepairInvoice(),input={...source,progressTax:"0",fields:{...source.fields,accountSecret:"DO-NOT-COLLECT"},status:"paid",transactions:[{amount:"195"}]};
 const {input:canonical}=canonicalIndustry(input);
 assert.equal(canonical.fields.warrantyNote,source.fields.warrantyNote);
 assert.equal(canonical.fields.warrantyConfirmed,"confirmed");
 assert.equal(Object.hasOwn(canonical.fields,"accountSecret"),false);
 const first=newIndustry(input,"qa-p77");
 const second=reviseIndustry(first,first.revision,{...input,fields:{...input.fields,repairSummary:"Returned after an observed stable charge check."}});
 assert.equal(second.industryInput.fields.repairSummary,"Returned after an observed stable charge check.");
 assert.equal(cleanIndustryHistory(second).at(-1).input.fields.repairSummary,input.fields.repairSummary);
 assert.equal(second.status,"draft");
});

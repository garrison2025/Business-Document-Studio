import test from "node:test";
import assert from "node:assert/strict";
import {propertyManagementRoute,propertyManagementProfile,samplePropertyManagementInvoice,validatePropertyManagementBilling} from "../src/core/property-management-invoice.mjs";
import {compileIndustry,industryRows} from "../src/core/industry.mjs";
import {propertyManagementBlank} from "../src/public/property-management-invoice-page.mjs";
import {firstWaveRoutes} from "../src/config/v14-first-wave.mjs";

test("P72/R72: owner invoice separates approved service and distinct reimbursement",()=>{
 const input=samplePropertyManagementInvoice(), d=compileIndustry(input), r=industryRows(d);
 assert.equal(propertyManagementRoute.path,"/invoice/property-management/");
 assert.equal(firstWaveRoutes.find(r=>r.id==="P72").indexable,false);
 assert.deepEqual(d.lines.map(x=>[x.category,x.gross]),[["management","300.00"],["maintenance","150.00"],["reimbursement","40.00"]]);
 assert.equal(d.totals.total,"490.00");
 assert.equal(d.status,"draft");
 assert.match(d.notice,/No payment recorded/);
 assert.deepEqual(Object.fromEntries(r.rows)["Property ID or alias"],"PM-017");
 assert.equal(Object.fromEntries(r.rows)["Billing period start"],"2026-11-01");
 assert.equal(Object.fromEntries(r.rows)["Billing period end"],"2026-11-30");
 assert.equal(r.items[2][0].includes("WO-102"),true);
 assert.equal(r.items[3][0].includes("EX-229"),true);
 const generic={...input,lines:[{...input.lines[2],description:"Replacement lockset"}]};
 assert.equal(industryRows(compileIndustry(generic)).items[1][0],"Expense reimbursement: Replacement lockset");
 assert.equal(compileIndustry(generic).lines[0].description,"Replacement lockset");
 assert.equal(industryRows(compileIndustry({...generic,lines:[{...generic.lines[0],description:"Expense reimbursement"}]})).items[1][0],"Expense reimbursement");
 assert.throws(()=>compileIndustry({...input,mode:"progress"}),/restricted/);
 for(const category of ["rent","escrow","security-deposit","payment"]){
  assert.throws(()=>compileIndustry({...input,lines:[{...input.lines[0],category}]}),/Invalid industry charge/);
 }
});
test("P72 needs only property reference and a complete valid billing period",()=>{
 const fields={propertyRef:"PM-017",start:"2026-11-01",end:"2026-11-30"};
 assert.doesNotThrow(()=>validatePropertyManagementBilling(fields));
 for(const invalid of [{propertyRef:" "},{start:""},{end:""},{end:"2026-11-31"},{start:"2026-12-01"},{propertyRef:"a".repeat(121)}]){
  assert.throws(()=>validatePropertyManagementBilling({...fields,...invalid}));
 }
 const base=samplePropertyManagementInvoice();
 assert.throws(()=>compileIndustry({...base,fields:{...fields,propertyRef:""}}),/property ID or alias/);
 assert.throws(()=>compileIndustry({...base,fields:{...fields,end:""}}),/billing period dates/);
 assert.deepEqual(propertyManagementProfile.charges.map(row=>row[0]),["management","maintenance","vendor","reimbursement"]);
 const blank=propertyManagementBlank();
 assert.ok(blank.rows.slice(1).every(([,v])=>v===""));
 assert.ok(blank.items.slice(1).flat().every(v=>v===""));
 assert.ok(blank.totals.every(([,v])=>v===""));
});

test("P72 cannot emit negative charges or treat repeated edits as payment",()=>{
 const input=samplePropertyManagementInvoice();
 for(const value of [{price:"-1"},{quantity:"-1"},{taxRate:"-1"}]){
  assert.throws(()=>compileIndustry({...input,lines:[{...input.lines[0],...value}]}));
 }
 const extras={...input,status:"paid",confirmed:true,paid:"490",payments:[{id:"QA-DUPLICATE",amount:"490"},{id:"QA-DUPLICATE",amount:"490"}]};
 const before=compileIndustry(input), repeated=compileIndustry(extras);
 assert.deepEqual(repeated,before);
 assert.equal(compileIndustry(extras).status,"draft");
 assert.equal(Object.hasOwn(repeated,"payments"),false);
});

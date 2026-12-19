import assert from "node:assert/strict";
import test from "node:test";
import {compileIndustry,industryRows} from "../src/core/industry.mjs";
import {canonicalIndustry,newIndustry,reviseIndustry} from "../src/core/industry-workflow.mjs";
import {makeDocumentBackup,parseDocumentBackup} from "../src/core/document-backup.mjs";
import {veterinaryInvoiceExample,veterinaryInvoiceRoute} from "../src/core/veterinary-invoice.mjs";
import {veterinaryInvoiceBlank} from "../src/public/veterinary-invoice-page.mjs";
const fixture=()=>({...veterinaryInvoiceExample(),progressTax:"0"});

test("R76: one completed service and actual products keep separate categories, one visit and exact amounts",()=>{
 const input=fixture(),c=compileIndustry(input),data=industryRows(c);
 assert.equal(veterinaryInvoiceRoute.path,"/invoice/veterinarian/");
 assert.equal(c.totals.total,"140.00");
 assert.equal(c.totals.tax,"0.00");
 assert.equal(c.status,"draft");
 assert.equal(Object.fromEntries(data.rows)["Pet code"],"PET-016");
 assert.equal(Object.fromEntries(data.rows)["Visit or checkout date"],"2026-12-05");
 assert.deepEqual(data.items.slice(1).map(r=>[r[1],r[2],r[5]]),[["Service","1","80.00"],["Product","2","60.00"]]);
 assert.match(data.notice,/No payment recorded/);
 assert.match(data.notice,/Not a prescription, medical record, insurance form/);
 const blank=veterinaryInvoiceBlank();
 assert.ok(blank.rows.slice(1).every(([,v])=>v===""));
 assert.ok(blank.items.slice(1).flat().every(v=>v===""));
 assert.ok(blank.totals.every(([,v])=>v===""));
});
test("P76 rejects missing alias/date, impossible future visit, unknown charge and claim-like data injection",()=>{
 const d=fixture();
 for(const fields of [{petRef:""},{petRef:"Pet Name"},{petRef:"a".repeat(41)},{visitDate:""},{visitDate:"2026-12-07"},{visitDate:"2026-11-31"}]){
  assert.throws(()=>compileIndustry({...d,fields:{...d.fields,...fields}}));
 }
 for(const category of ["insurance-claim","diagnosis","preapproval","prescription","payment","refund"]){
  assert.throws(()=>compileIndustry({...d,lines:[{...d.lines[0],category}]}),/Invalid industry charge/);
 }
 assert.throws(()=>compileIndustry({...d,lines:[{...d.lines[0],price:"-1"}]}));
 const noise={...d,fields:{...d.fields,clinicalNote:"FAKE-DATA",policyNumber:"FAKE-ABC"},status:"paid",payments:[{amount:"140"}],claimStatus:"approved"};
 assert.deepEqual(canonicalIndustry(noise),canonicalIndustry(d));
});
test("P76 local save and revision restore keep the patient alias and category while leaving payment records empty",()=>{
 const d=fixture(),first=newIndustry(d,"QA-R76");
 const newer=reviseIndustry(first,0,{...d,fields:{...d.fields,visitRef:"QA-VISIT-NEW"}});
 const backup=parseDocumentBackup(makeDocumentBackup([newer],[],d.date),d.date);
 assert.equal(backup.invoices.length,0);
 const restored=backup.documents[0];
 assert.equal(restored.industryInput.fields.petRef,"PET-016");
 assert.equal(restored.industryHistory[0].input.fields.visitRef,"EX-VISIT-16");
 assert.deepEqual(restored.industryInput.lines.map(x=>x.category),["service","product"]);
 assert.equal(restored.status,"draft");
});

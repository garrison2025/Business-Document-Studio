import assert from "node:assert/strict";
import test from "node:test";
import {compileIndustry,industryRows} from "../src/core/industry.mjs";
import {canonicalIndustry,newIndustry,reviseIndustry} from "../src/core/industry-workflow.mjs";
import {lawFirmBlank} from "../src/public/law-firm-invoice-page.mjs";
import {lawFirmExample,lawFirmProfile,lawFirmRoute,validateLawFirmBilling} from "../src/core/law-firm-invoice.mjs";
import {validateDeposit} from "../src/core/advance-payment.mjs";
const data=()=>({...lawFirmExample(),progressTax:"0"});

test("R74 keeps the matter code, $400 time and $30 firm-paid cost as different bill rows",()=>{
 const d=compileIndustry(data()),rows=industryRows(d);
 assert.equal(lawFirmRoute.path,"/invoice/law-firm/");
 assert.equal(d.totals.total,"430.00");
 assert.equal(d.status,"draft");
 assert.equal(d.lines[0].description,"Review completed; 2026-11-19 (entry T-07)");
 assert.deepEqual(d.lines.map(l=>[l.category,l.gross]),[["billable-time","400.00"],["firm-paid-expense","30.00"]]);
 assert.equal(Object.fromEntries(rows.rows)["Matter code"],"MAT-014");
 assert.equal(Object.fromEntries(rows.rows)["Billing approval reference (optional)"],"OK-014");
 assert.deepEqual(rows.items.slice(1).map(r=>[r[0].split(":")[0],r[1],r[2],r[5]]),[["Billable time","2.5","hour","400.00"],["Firm-paid expense","1","expense","30.00"]]);
 assert.match(d.notice,/No payment recorded/);
 assert.equal(Object.hasOwn(industryRows(d),"xlsxWrapDescriptions"),false,"P73 print wrapping is not applied to P74");
 const blank=lawFirmBlank();
 assert.ok(blank.rows.slice(1).every(([,v])=>v===""));
 assert.ok(blank.items.slice(1).flat().every(v=>v===""));
 assert.ok(blank.totals.every(([,v])=>v===""));
});
test("P74 refuses trust, unearned funds, deposit modes, invalid code, partial period and multi-expense lines",()=>{
 const d=data();
 assert.deepEqual(lawFirmProfile.charges.map(x=>x[0]),["billable-time","earned-flat-fee","firm-paid-expense"]);
 for(const category of ["trust","retainer","unearned-fee","deposit","payment"]){
  assert.throws(()=>compileIndustry({...d,lines:[{...d.lines[0],category}]}),/Invalid industry charge/);
 }
 for(const matterRef of ["","Too many words","a".repeat(49),"case/17","17+52"]){
  assert.throws(()=>validateLawFirmBilling({...d.fields,matterRef}),/short matter code/);
 }
 assert.doesNotThrow(()=>validateLawFirmBilling({...d.fields,start:"",end:""}));
 assert.throws(()=>compileIndustry({...d,fields:{...d.fields,end:""}}),/both service-period dates/);
 assert.throws(()=>compileIndustry({...d,fields:{...d.fields,end:"2026-11-01"}}),/precede/);
 assert.throws(()=>compileIndustry({...d,lines:[{...d.lines[1],quantity:"2"}]}),/per charge line/);
 assert.throws(()=>compileIndustry({...d,mode:"progress"}),/restricted/);
 const record=newIndustry(d,"P74-QA");
 assert.throws(()=>validateDeposit(record,{confirmed:true,amount:"20",date:"2026-12-04",method:"Cash",reference:"QA-NOT-A-DEPOSIT"},"2026-12-19"),/deposit|invoice/i);
});
test("P74 canonical and revised records retain the matter without importing payment flags",()=>{
 const d=data(),c=canonicalIndustry(d);
 const noise={...d,status:"paid",paymentReference:"FAKE",payments:[{kind:"payment",amount:"430",confirmed:true}],trustBalance:"5000"};
 assert.deepEqual(canonicalIndustry(noise),c);
 const first=newIndustry(noise,"QA-P74");
 const next=reviseIndustry(first,0,{...d,fields:{...d.fields,approvalRef:"OK-NEW"}});
 assert.equal(next.industryInput.fields.matterRef,"MAT-014");
 assert.equal(next.industryHistory[0].input.fields.approvalRef,"OK-014");
 assert.equal(next.status,"draft");
 assert.equal(next.advancePayment,undefined);
});

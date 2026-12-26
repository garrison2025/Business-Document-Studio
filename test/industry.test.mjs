import test from "node:test";import assert from "node:assert/strict";import {profiles,industryRoutes} from "../src/core/industry-config.mjs";import {compileIndustry,industryRows,roofArea,derivedQuantity} from "../src/core/industry.mjs";
const base={"number":"QA-1","business":"QA Business","customer":"QA Customer","date":"2026-12-15","target":"2026-12-30","currency":"USD","fields":{},"scope":"Scope for test","notes":"","mode":"items","discount":"0","inclusive":false};
for(const r of industryRoutes)test("industry "+r.path,()=>{const p=profiles[r.industry],d=compileIndustry({...base,path:r.path,lines:[{category:p.charges[0][0],description:"Test work",quantity:"3",price:"19.99",taxRate:"8.25"}]});assert.equal(d.totals.total,"64.92");assert.equal(d.status,r.kind==="invoice"?"draft":r.kind==="estimate"?"estimated":"proposed");assert.equal(industryRows(d).items.length,2)});
test("roof waste adjusts only the material quantity",()=>{assert.equal(roofArea("1000","10"),"1100");assert.equal(roofArea("0.333333","10"),"0.366667");assert.throws(()=>roofArea("1000","101"));const r=compileIndustry({...base,path:"/estimate/roofing/",fields:{area:"1000",waste:"10"},lines:[{category:"material",description:"Materials",quantity:"1",source:"roof-area",price:"2",taxRate:"0"},{category:"labor",description:"Labor",quantity:"1000",price:"1",taxRate:"0"}]});assert.equal(r.totals.total,"3200.00")});
test("construction progress calculation",()=>{const r=compileIndustry({...base,path:"/invoice/construction/",mode:"progress",progress:{contract:"10000",completion_percent:"50",prior_gross:"2000",retainage_percent:"10",prior_held:"0",release:"0"},progressTax:"0"});assert.equal(r.totals.total,"2700.00");assert.equal(r.progress.gross,"3000.00");assert.equal(r.progress.new_retainage,"300.00");assert.equal(r.progress.held,"300.00")});
test("reject invalid route, categories and estimate scope",()=>{assert.throws(()=>compileIndustry({...base,path:"/invoice/unknown/"}));assert.throws(()=>compileIndustry({...base,path:"/invoice/auto-repair/",lines:[{category:"bogus",description:"x",quantity:"1",price:"1",taxRate:"0"}]}));assert.throws(()=>compileIndustry({...base,path:"/estimate/auto-repair/",scope:"",lines:[{category:"labor",description:"x",quantity:"1",price:"1",taxRate:"0"}]}))});

test("all 59 approved industry routes are covered",()=>{assert.equal(industryRoutes.length,59);assert.equal(new Set(industryRoutes.map(r=>r.path)).size,59);assert.equal(Object.keys(profiles).length,43)});
for(const [industry,category,fields,expected] of [["hotel","room",{"start":"2026-12-10","end":"2026-12-13","rooms":"2"},"6"],["hotel","parking",{"start":"2026-12-10","end":"2026-12-13"},"3"],["rental","rent",{"days":"4","count":"3"},"12"],["catering","meal",{"guests":"50"},"50"],["lawn-care","mow",{"visits":"4"},"4"],["trucking","freight",{"miles":"250.5"},"250.5"],["fence","fence",{"length":"80"},"80"]])test("derived "+industry+" "+category,()=>assert.equal(derivedQuantity(profiles[industry],category,fields),expected));
test("hotel room nights feed exact invoice total",()=>{const d=compileIndustry({...base,path:"/invoice/hotel/",fields:{start:"2026-12-10",end:"2026-12-13",rooms:"2"},lines:[{category:"room",description:"Room nights",source:"profile",quantity:"1",price:"120",taxRate:"0"}]});assert.equal(d.lines[0].quantity,"6");assert.equal(d.totals.total,"720.00")});
test("reject invalid quantity source and reversed rental dates",()=>{assert.throws(()=>derivedQuantity(profiles.hotel,"room",{start:"2026-12-13",end:"2026-12-10",rooms:"2"}));assert.throws(()=>derivedQuantity(profiles.hotel,"food",{}));assert.throws(()=>compileIndustry({...base,path:"/invoice/rental/",fields:{start:"2026-12-20",end:"2026-12-10"},lines:[{category:"rent",description:"Rent",quantity:"1",price:"10",taxRate:"0"}]}))});

test("two periods reconcile gross billing and retainage and reject overbilling or rollback",()=>{
 const p={contract:"10000",completion_percent:"30",retainage_percent:"10",prior_gross:"0",prior_held:"0",release:"0"};
 const run=progress=>compileIndustry({...base,path:"/invoice/construction/",mode:"progress",progress,progressTax:"0"});
 const first=run(p);assert.equal(first.totals.total,"2700.00");
 const next={...p,completion_percent:"60",prior_gross:first.progress.cumulative_gross,prior_held:first.progress.held,release:"100"};
 const second=run(next);assert.equal(second.totals.total,"2800.00");
 assert.equal(second.progress.prior_gross,"3000.00");assert.equal(second.progress.cumulative_gross,"6000.00");
 assert.equal(second.progress.prior_held,"300.00");assert.equal(second.progress.held,"500.00");assert.equal(second.progress.retention_released,"100.00");
 for(const changes of [{completion_percent:"25"},{completion_percent:"101"},{release:"601"},{prior_held:"3001"}])assert.throws(()=>run({...next,...changes}));
});


test("consulting invoice labels reimbursable expenses only in the delivered document",()=>{
 const path="/invoice/consulting/",description="Project support";
 const lines=[{category:"consulting",description,source:"profile",quantity:"1",price:"100",taxRate:"0"},
  {category:"expense",description,quantity:"1",price:"40",taxRate:"0"}];
 const fields={hours:"2.5",period:"Dec 1 to Dec 15, 2026"};
 const d=compileIndustry({...base,path,fields,lines}),rows=industryRows(d);
 assert.equal(d.totals.total,"290.00");
 assert.deepEqual(d.lines.map(x=>x.description),[description,description]);
 assert.ok(rows.rows.some(r=>r[0]==="Billing period"&&r[1]===fields.period));
 assert.deepEqual(rows.items.slice(1),[[description,"2.5","hour","100","0","250.00"],["Approved expense: Project support","1","unit","40","0","40.00"]]);
 for(const explicit of ["Approved expenses — materials","Expense reimbursement: supplies","Reimbursement","Reimbursable expense: travel","Approved expenses for supplies","Approved interview transcription reimbursement","Pending approval: travel","Unapproved materials","Not approved: travel","Travel — approval pending","Travel reimbursement (rejected)","Denied expense: supplies","Unauthorized expense: tools","Not authorised: parking","Client-approved transcription"]){
  const stated=compileIndustry({...base,path,fields,lines:[lines[0],{...lines[1],description:explicit}]});
  assert.deepEqual(industryRows(stated).items[2],[explicit,"1","unit","40","0","40.00"]);
  assert.equal(stated.lines[1].description,explicit);
  assert.equal(stated.totals.total,"290.00");
 }
 const other=compileIndustry({...base,path:"/invoice/appliance-repair/",lines:[{category:profiles["appliance-repair"].charges[0][0],description,quantity:"1",price:"40",taxRate:"0"}]});
 assert.equal(industryRows(other).items[1][0],description);
});

test("painting estimate applies the combined rate to net area once and keeps preparation separate",()=>{
 const lines=[["painting","2.10"],["prep","0.40"]].map(([category,price])=>({
  category,description:category,price,quantity:"7",taxRate:"0",source:"profile"
 }));
 const input={...base,path:"/estimate/painting/",fields:{area:"480",coats:"2"},lines};
 const doc=compileIndustry(input);
 assert.deepEqual(doc.lines.map(l=>[l.quantity,l.gross]),[["480","1008.00"],["480","192.00"]]);
 assert.equal(doc.totals.total,"1200.00");
 assert.equal(compileIndustry({...input,fields:{area:"480",coats:"3"}}).totals.total,"1200.00");
 for(const category of ["labor","materials"]){
  assert.throws(()=>compileIndustry({...input,lines:[{...lines[0],category}]}),/no automatic quantity source/);
 }
});

test("two taxed progress periods carry and release retention",()=>{const run=progress=>compileIndustry({...base,path:"/invoice/construction/",mode:"progress",progress,progressTax:"10"});const p={contract:"1200",completion_percent:"25",retainage_percent:"10",prior_gross:"0",prior_held:"0",release:"0"};const first=run(p);assert.equal(first.totals.total,"297.00");const second=run({...p,completion_percent:"50",prior_gross:first.progress.cumulative_gross,prior_held:first.progress.held,release:"10"});assert.equal(second.progress.prior_gross,"300.00");assert.equal(second.progress.prior_held,"30.00");assert.equal(second.progress.retention_released,"10.00");assert.equal(second.progress.held,"50.00");assert.equal(second.totals.total,"308.00");});

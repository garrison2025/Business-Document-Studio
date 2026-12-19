import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {staffingRoute} from "../src/core/staffing-invoice.mjs";
import {firstWaveRoutes} from "../src/config/v14-first-wave.mjs";
import {frozenIndustryRoutes,industryRoutes} from "../src/core/industry-config.mjs";
import {compileIndustry,industryRows} from "../src/core/industry.mjs";
import {canonicalIndustry,newIndustry,reviseIndustry} from "../src/core/industry-workflow.mjs";
import {makeDocumentBackup,parseDocumentBackup} from "../src/core/document-backup.mjs";
const d={path:staffingRoute.path,mode:"items",number:"QA-STA-001",business:"Example Agency",customer:"Example Client",date:"2026-06-08",target:"2026-07-08",currency:"USD",fields:{assignment:"QA-A1",start:"2026-06-01",end:"2026-06-07",purchaseOrder:"QA-PO405",approval:"QA-TS91"},scope:"",notes:"",inclusive:false,discount:"0",progressTax:"0",progress:{},lines:[
 {category:"approved-hours",description:"Approved hours",workerCode:"W-01",quantity:"37.5",price:"42.40",taxRate:"0"},
 {category:"agreed-premium-hours",description:"Premium hours",workerCode:"W-02",quantity:"2.25",price:"63.60",taxRate:"0"}
]};

test("V15 first-wave invoices are explicit additions, separate from frozen scope",async()=>{
 const old=JSON.parse(await readFile(new URL("../src/config/routes.json",import.meta.url),"utf8"));
 assert.equal(old.length,70);
 assert.equal(frozenIndustryRoutes.length,49);
 assert.deepEqual(industryRoutes.slice(0,49),frozenIndustryRoutes);
 assert.deepEqual(industryRoutes.slice(49).map(r=>r.path),firstWaveRoutes.map(r=>r.path));
 assert.ok(industryRoutes.includes(staffingRoute));
 assert.deepEqual(firstWaveRoutes.map(r=>[r.id,r.path,r.indexable]),[
  ["P71","/invoice/staffing-agency/",false],["P72","/invoice/property-management/",false],["P73","/invoice/bookkeeper/",false],["P74","/invoice/law-firm/",false],["P75","/invoice/commercial-invoice/",false],["P76","/invoice/veterinarian/",false],["P77","/invoice/computer-repair/",false],["P78","/invoice/event-planner/",false],["P79","/invoice/pressure-washing/",false],["P80","/invoice/interior-design/",false]
 ]);
 assert.ok(firstWaveRoutes.every(r=>!old.some(route=>route.path===r.path)));
});
test("staffing hours and agreed client rates retain the exact bill and references",()=>{
 const c=canonicalIndustry(d).compiled;
 assert.equal(c.totals.total,"1733.10");
 assert.deepEqual(c.lines.map(l=>[l.unit,l.gross]),[["hour","1590.00"],["hour","143.10"]]);
 assert.deepEqual(industryRows(c).rows.slice(-5).map(r=>r[1]),["QA-A1","2026-06-01","2026-06-07","QA-PO405","QA-TS91"]);
 assert.match(c.notice,/Draft/);
});
test("placement fees are manually agreed, one unit each; period and assignment are validated",()=>{
 const fee={category:"placement-fee",description:"Agreed direct-hire fee",quantity:"1",price:"1800",taxRate:"0"};
 assert.equal(compileIndustry({...d,fields:{...d.fields,start:d.fields.end,purchaseOrder:""},lines:[fee]}).totals.total,"1800.00");
 assert.throws(()=>compileIndustry({...d,lines:[{...fee,quantity:"2"}]}),/quantity 1/);
 assert.throws(()=>compileIndustry({...d,fields:{...d.fields,assignment:""}}),/assignment/);
 assert.throws(()=>compileIndustry({...d,fields:{...d.fields,end:""}}),/both billing period/);
 assert.throws(()=>compileIndustry({...d,fields:{...d.fields,end:"2026-05-31"}}),/precede/);
 assert.throws(()=>compileIndustry({...d,mode:"progress"}),/restricted to construction/);
});
test("staffing industry draft revision and backup retain client billing data",()=>{
 const initial=newIndustry(d,"qa-staffing");
 const next=reviseIndustry(initial,0,{...d,fields:{...d.fields,approval:"QA-TS92"}});
 const restored=parseDocumentBackup(makeDocumentBackup([next],[],d.date),d.date).documents[0];
 assert.equal(restored.industryInput.fields.approval,"QA-TS92");
 assert.equal(restored.industryHistory[0].input.fields.approval,"QA-TS91");
 assert.equal(canonicalIndustry(restored.industryInput).compiled.totals.total,"1733.10");
});

test("R71 keeps anonymous workers, hours, purchase order and $100 fee separate",()=>{
 const lines=[...d.lines.map(l=>({...l,category:"approved-hours",quantity:"8",price:"25.00"})),{category:"agency-service-fee",description:"Agreed agency service fee",quantity:"1",price:"100.00",taxRate:"0"}];
 const c=canonicalIndustry({...d,lines});
 assert.equal(c.compiled.totals.total,"500.00");
 const rows=industryRows(c.compiled);
 assert.deepEqual(rows.items.map(r=>[r[1],r[2],r[6]]),[["Worker code","Qty","Gross"],["W-01","8","200.00"],["W-02","8","200.00"],["","1","100.00"]]);
 assert.deepEqual(rows.rows.find(r=>r[0].includes("purchase order")),["Client purchase order (optional)","QA-PO405"]);
 assert.throws(()=>canonicalIndustry({...d,lines:[{...lines[0],workerCode:"Jane Realname"}]}),/worker code/);
 assert.throws(()=>canonicalIndustry({...d,lines:[{...lines[2],workerCode:"W-01"}]}),/fixed fee/);
});

import {profiles,industryRoutes} from "../src/core/industry-config.mjs";
import test from "node:test";import assert from "node:assert/strict";import {priorityContent,priorityDocument} from "../src/config/priority-content.mjs";import {structuredDocx} from "../src/preview/structured-export.mjs";
test("priority pages have distinct guidance and blank templates",()=>{assert.equal(Object.keys(priorityContent).length,62);for(const [path,p] of Object.entries(priorityContent)){assert.ok(p.steps.length>=3);assert.ok(p.faq.length>=2);const b=priorityDocument(path),e=priorityDocument(path,true);assert.ok(e.notice.includes("FICTIONAL"));assert.ok(b.items.slice(1).every(row=>row.every(v=>v==="")));const bytes=Buffer.from(structuredDocx(b));assert.equal(bytes.readUInt32LE(0),0x04034b50);assert.ok(!bytes.includes(Buffer.from("EXAMPLE-00")));}});
test("fictional itemized examples use shared exact calculation",()=>{for(const [path,total] of [["/invoice/auto-repair/","355.00"],["/invoice/contractor/","895.00"],["/estimate-generator/","480.00"],["/quote-generator/","620.00"],["/invoice-generator/","220.00"],["/invoice/cleaning/","183.00"]])assert.deepEqual(priorityDocument(path,true).totals.at(-1),["Total","USD "+total]);});

test("additional core pages have real task-specific fictional samples and blank fields",()=>{
 const row=(p,k)=>priorityDocument(p,true).rows.find(r=>r[0]===k)?.[1];
 assert.equal(row("/cash-receipt/","Change returned"),"10.00");
 assert.equal(row("/credit-note/","Remaining creditable amount"),"700.00");
 assert.equal(priorityDocument("/sales-receipt/",true).totals.find(r=>r[0]==="Amount received")[1],"USD 66.00");
 assert.equal(priorityDocument("/delivery-note/",true).items[1].at(-1),"1");
 assert.deepEqual(priorityDocument("/purchase-order/",true).totals.at(-1),["Total","USD 125.00"]);
 assert.deepEqual(priorityDocument("/proforma-invoice/",true).totals.at(-1),["Total","USD 125.00"]);
 for(const path of ["/cash-receipt/","/credit-note/","/sales-receipt/","/delivery-note/","/purchase-order/","/proforma-invoice/"]){const d=priorityDocument(path);assert.ok(d.rows.slice(1).every(r=>r[1]===""));assert.ok(d.totals.every(r=>r[1]===""));}
});

test("22 enriched industry pages preserve profile-specific fields and exact derived quantities",()=>{
 const examples=[["/invoice/catering/","1200.00","40"],["/invoice/consulting/","765.00","6"],["/invoice/electrical/","365.00","3"],["/invoice/hvac/","424.00","1"],["/invoice/plumbing/","283.00","1"],["/invoice/photography/","565.00","3"],["/invoice/roofing/","4680.00","1100"],["/invoice/landscaping/","918.00","6"],["/invoice/lawn-care/","215.00","4"],["/invoice/hourly/","660.00","8"],["/invoice/construction/","3240.00","1"]];
 for(const [path,total,qty] of examples){const d=priorityDocument(path,true);assert.deepEqual(d.totals.at(-1),["Total","USD "+total],path);assert.equal(d.items[1][1],qty,path);assert.ok(priorityDocument(path).rows.slice(1).every(r=>r[1]===""),path);}
 for(const [path,expected] of [["/estimate/roofing/","4680.00"],["/quote/catering/","1200.00"],["/quote/construction/","1690.00"],["/quote/electrical/","365.00"]])assert.deepEqual(priorityDocument(path,true).totals.at(-1),["Total","USD "+expected],path);
 const d=priorityDocument("/invoice/construction/",true);assert.equal(d.rows.find(r=>r[0]==="Current gross billing")[1],"3600.00");assert.equal(d.rows.find(r=>r[0]==="Remaining retainage")[1],"660.00");
});

test("all 49 industry routes have independent content, blank files and valid sample totals",()=>{
 assert.equal(industryRoutes.length,49);
 for(const r of industryRoutes){
  const p=priorityContent[r.path];assert.ok(p,r.path);assert.ok(p.steps.every(s=>typeof s==="string"&&s.trim().length>20),r.path);
  const b=priorityDocument(r.path),d=priorityDocument(r.path,true);assert.ok(d.notice.includes("FICTIONAL"),r.path);
  assert.ok(b.rows.slice(1).every(x=>x[1]===""),r.path);assert.ok(d.totals.at(-1)[1].startsWith("USD "),r.path);
  assert.ok(b.items.length>=2,r.path);assert.equal(b.items[0].length,d.items[0].length,r.path);
 }
});
test("remaining industry examples calculate independent exact amounts and quantities",()=>{
 const cases=[
 ["/invoice/appliance-repair/","300.00","1"],["/invoice/car-rental/","195.00","3"],["/invoice/daycare/","249.00","5"],["/invoice/dj/","505.00","4"],["/invoice/freelance/","345.00","5"],["/invoice/graphic-design/","360.00","2"],["/invoice/handyman/","220.00","3"],["/invoice/hotel/","645.00","6"],["/invoice/moving-company/","625.00","6"],["/invoice/musician/","550.00","2"],["/invoice/painting/","1200.00","400"],["/invoice/pest-control/","275.00","3"],["/invoice/rental/","325.00","6"],["/invoice/towing/","207.00","1"],["/invoice/tree-service/","600.00","3"],["/invoice/trucking/","675.00","250"],["/invoice/videography/","970.00","4"],["/invoice/web-development/","785.00","8"],["/estimate/auto-repair/","355.00","1"],["/estimate/cleaning/","183.00","3"],["/estimate/fence/","3000.00","120"],["/estimate/painting/","1200.00","400"],["/estimate/pressure-washing/","325.00","800"],["/quote/graphic-design/","360.00","2"]];
 for(const [path,total,q] of cases){const d=priorityDocument(path,true);assert.deepEqual(d.totals.at(-1),["Total","USD "+total],path);assert.equal(d.items[1][1],q,path)}
 assert.equal(priorityDocument("/invoice/hotel/",true).items[2][1],"3");
});

test("standalone itemized credit template and fictional example retain exact amounts",async()=>{const {itemizedCreditDocument}=await import("../src/config/additional-content.mjs");const b=itemizedCreditDocument(),d=itemizedCreditDocument(true);assert.ok(b.rows.slice(1).every(x=>x[1]===""));assert.equal(b.items.length,6);assert.ok(b.items.slice(1).every(row=>row.every(x=>x==="")));assert.deepEqual(d.rows.find(x=>x[0]==="Credit amount"),["Credit amount","USD 99.00"]);assert.deepEqual(d.rows.find(x=>x[0]==="Tax credited"),["Tax credited","USD 9.00"]);assert.deepEqual(d.rows.find(x=>x[0]==="Remaining creditable amount"),["Remaining creditable amount","701.00"])});

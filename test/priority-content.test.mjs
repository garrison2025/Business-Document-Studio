import {profiles,industryRoutes} from "../src/core/industry-config.mjs";
import test from "node:test";import assert from "node:assert/strict";import {priorityContent,priorityDocument} from "../src/config/priority-content.mjs";import {structuredDocx} from "../src/preview/structured-export.mjs";
test("priority pages have distinct guidance and blank templates",()=>{assert.equal(Object.keys(priorityContent).length,72);for(const [path,p] of Object.entries(priorityContent)){assert.ok(p.steps.length>=3);assert.ok(p.faq.length>=1);assert.ok(p.faq.every(([q,a])=>q.endsWith("?")&&a.length>20&&!p.steps.includes(a)),path);const b=priorityDocument(path),e=priorityDocument(path,true);assert.ok(e.notice.includes("FICTIONAL"));assert.ok(b.items.slice(1).every(row=>row.every(v=>v==="")));const bytes=Buffer.from(structuredDocx(b));assert.equal(bytes.readUInt32LE(0),0x04034b50);assert.ok(!bytes.includes(Buffer.from("EXAMPLE-00")));}});
test("fictional itemized examples use shared exact calculation",()=>{for(const [path,total] of [["/invoice/auto-repair/","355.00"],["/invoice/contractor/","895.00"],["/estimate-generator/","480.00"],["/quote-generator/","620.00"],["/invoice-generator/","220.00"],["/invoice/cleaning/","183.00"]])assert.deepEqual(priorityDocument(path,true).totals.at(-1),["Total","USD "+total]);});

test("additional core pages have real task-specific fictional samples and blank fields",()=>{
 const row=(p,k)=>priorityDocument(p,true).rows.find(r=>r[0]===k)?.[1];
 assert.equal(row("/cash-receipt/","Change returned"),"10.00");
 assert.equal(row("/credit-note/","Remaining creditable amount"),"700.00");
 assert.equal(row("/sales-receipt/","Amount received"),"USD 66.00");
 assert.equal(priorityDocument("/delivery-note/",true).items[1].at(-1),"1");
 assert.deepEqual(priorityDocument("/purchase-order/",true).totals.at(-1),["Total","USD 274.00"]);
 assert.deepEqual(priorityDocument("/proforma-invoice/",true).totals.at(-1),["Total","USD 258.00"]);
 for(const path of ["/cash-receipt/","/credit-note/","/sales-receipt/","/delivery-note/","/purchase-order/","/proforma-invoice/"]){const d=priorityDocument(path);assert.ok(d.rows.slice(1).every(r=>r[1]===""));assert.ok(d.totals.every(r=>r[1]===""));}
});

test("22 enriched industry pages preserve profile-specific fields and exact derived quantities",()=>{
 const examples=[["/invoice/catering/","634.00","32"],["/invoice/consulting/","765.00","6"],["/invoice/electrical/","365.00","3"],["/invoice/hvac/","424.00","2.5"],["/invoice/plumbing/","240.00","1"],["/invoice/photography/","565.00","5"],["/invoice/roofing/","4680.00","1100"],["/invoice/landscaping/","918.00","4"],["/invoice/lawn-care/","215.00","4"],["/invoice/hourly/","660.00","8"],["/invoice/construction/","3240.00","1"]];
 for(const [path,total,qty] of examples){const d=priorityDocument(path,true);assert.deepEqual(d.totals.at(-1),["Total","USD "+total],path);assert.equal(d.items[1][1],qty,path);assert.ok(priorityDocument(path).rows.slice(1).every(r=>r[1]===""),path);}
 for(const [path,expected] of [["/estimate/roofing/","4680.00"],["/quote/catering/","1578.00"],["/quote/construction/","1690.00"],["/quote/electrical/","365.00"]])assert.deepEqual(priorityDocument(path,true).totals.at(-1),["Total","USD "+expected],path);
 const d=priorityDocument("/invoice/construction/",true);assert.equal(d.rows.find(r=>r[0]==="Current gross billing")[1],"3600.00");assert.equal(d.rows.find(r=>r[0]==="Remaining retainage")[1],"660.00");
});

test("all 59 industry routes have independent content, blank files and valid sample totals",()=>{
 assert.equal(industryRoutes.length,59);
 for(const r of industryRoutes){
  const p=priorityContent[r.path];assert.ok(p,r.path);assert.ok(p.steps.every(s=>typeof s==="string"&&s.trim().length>20),r.path);
  const b=priorityDocument(r.path),d=priorityDocument(r.path,true);assert.ok(d.notice.includes("FICTIONAL"),r.path);
  assert.ok(b.rows.slice(1).every(x=>x[1]===""),r.path);assert.ok(d.totals.at(-1)[1].startsWith("USD "),r.path);
  assert.ok(b.items.length>=2,r.path);assert.equal(b.items[0].length,d.items[0].length,r.path);
 }
});
test("remaining industry examples calculate independent exact amounts and quantities",()=>{
 const cases=[
 ["/invoice/appliance-repair/","300.00","1"],["/invoice/car-rental/","195.00","3"],["/invoice/daycare/","249.00","5"],["/invoice/dj/","505.00","4"],["/invoice/freelance/","345.00","5"],["/invoice/graphic-design/","360.00","2"],["/invoice/handyman/","220.00","3"],["/invoice/hotel/","645.00","6"],["/invoice/moving-company/","625.00","6"],["/invoice/musician/","550.00","2"],["/invoice/painting/","1200.00","320"],["/invoice/pest-control/","275.00","3"],["/invoice/rental/","325.00","6"],["/invoice/towing/","207.00","1"],["/invoice/tree-service/","600.00","3"],["/invoice/trucking/","675.00","250"],["/invoice/videography/","970.00","4"],["/invoice/web-development/","785.00","8"],["/estimate/auto-repair/","355.00","1"],["/estimate/cleaning/","183.00","3"],["/estimate/fence/","3000.00","120"],["/estimate/painting/","1200.00","480"],["/estimate/pressure-washing/","325.00","800"],["/quote/graphic-design/","360.00","2"]];
 for(const [path,total,q] of cases){const d=priorityDocument(path,true);assert.deepEqual(d.totals.at(-1),["Total","USD "+total],path);assert.equal(d.items[1][1],q,path)}
 assert.equal(priorityDocument("/invoice/hotel/",true).items[2][1],"3");
});

test("catering invoice bills completed delivery and quote prices a separate unaccepted event",()=>{
 const invoice="/invoice/catering/",quote="/quote/catering/";
 const delivered=priorityDocument(invoice,true),offered=priorityDocument(quote,true);
 const amounts=d=>d.items.slice(1).map(row=>[row[1],row[2],row[3],row.at(-1)]);
 assert.deepEqual(amounts(delivered),[["32","guest","17","544.00"],["1","trip","48","48.00"],["1.5","hour","28","42.00"]]);
 assert.deepEqual(amounts(offered),[["54","guest","24","1296.00"],["6","hour","32","192.00"],["2","unit","45","90.00"]]);
 assert.deepEqual(delivered.totals.at(-1),["Total","USD 634.00"]);
 assert.deepEqual(offered.totals.at(-1),["Total","USD 1578.00"]);
 assert.ok(delivered.rows.some(([label])=>label==="Due date"));
 assert.deepEqual(offered.rows.find(([label])=>label==="Valid until"),["Valid until","2026-12-20"]);
 assert.match(priorityContent[invoice].faq[0][0],/29 people attended/);
 assert.match(priorityContent[quote].faq[0][0],/six more seats before accepting/);
 assert.match(delivered.notice,/FICTIONAL/);assert.match(offered.notice,/FICTIONAL/);
 for(const path of [invoice,quote])assert.ok(priorityDocument(path).items.slice(1).every(row=>row.every(v=>v==="")));
});


test("plumbing invoice bills completed work, while the separate estimate prices investigation only",()=>{
 const invoice="/invoice/plumbing/",estimate="/estimate/plumbing/";
 const bill=priorityDocument(invoice,true),proposal=priorityDocument(estimate,true);
 const amounts=d=>d.items.slice(1).map(([,quantity,unit,price,,gross])=>[quantity,unit,price,gross]);
 const field=(d,k)=>d.rows.find(([label])=>label===k)?.[1];
 assert.deepEqual(amounts(bill),[["1","visit","50","50.00"],["2","unit","30","60.00"],["2","hour","65","130.00"]]);
 assert.deepEqual(amounts(proposal),[["1","visit","95","95.00"],["1.5","hour","110","165.00"]]);
 assert.deepEqual(bill.totals.at(-1),["Total","USD 240.00"]);
 assert.deepEqual(proposal.totals.at(-1),["Total","USD 260.00"]);
 assert.equal(field(bill,"Due date"),"2026-12-31");
 assert.equal(field(bill,"Valid until"),undefined);
 assert.equal(field(proposal,"Valid until"),"2026-12-15");
 assert.equal(field(proposal,"Due date"),undefined);
 assert.match(field(bill,"Repair scope"),/completed.*replaced two accessible supply fittings/i);
 assert.match(field(proposal,"Assumptions / exclusions"),/alert does not identify the source.*no work has been approved or performed/i);
 assert.match(bill.notice,/Draft billing document\. No payment recorded/);
 assert.match(proposal.notice,/Estimate only.*Not an invoice/);
 assert.match(priorityContent[invoice].faq[0][0],/visit fee.*separately from the repair/i);
 assert.match(priorityContent[estimate].faq[0][0],/investigation when the source is unknown/i);
 for(const path of [invoice,estimate]){
  const d=priorityDocument(path);
  assert.ok(d.rows.slice(1).every(([,value])=>value===""));
  assert.ok(d.items.slice(1).every(row=>row.every(value=>value==="")));
 }
});

test("painting invoice and estimate distinguish completed charges from measured proposed work",()=>{
 const invoice="/invoice/painting/",estimate="/estimate/painting/";
 const bill=priorityDocument(invoice,true),proposal=priorityDocument(estimate,true);
 const charges=d=>d.items.slice(1).map(([,qty,unit,price,,gross])=>[qty,unit,price,gross]);
 assert.deepEqual(charges(bill),[["320","sq ft","3.50","1120.00"],["1","hour","80","80.00"]]);
 assert.deepEqual(charges(proposal),[["480","sq ft","2.10","1008.00"],["480","sq ft","0.40","192.00"]]);
 assert.ok(bill.rows.some(([label])=>label==="Due date"));
 assert.ok(proposal.rows.some(([label])=>label==="Valid until"));
 assert.match(priorityContent[invoice].faq[0][0],/double the billable area/);
 assert.match(priorityContent[estimate].faq[0][0],/both proposed lines use 480 sq ft/);
 for(const p of [invoice,estimate])assert.ok(priorityDocument(p).items.slice(1).every(row=>row.every(v=>v==="")));
});

test("dispatch, seller offer and buyer order use separate records and parties",()=>{
 const docs=["delivery-note","proforma-invoice","purchase-order"].map(slug=>priorityDocument("/"+slug+"/",true));
 const rows=docs.map(d=>Object.fromEntries(d.rows));
 assert.equal(new Set(rows.map(x=>x.Number)).size,3);
 assert.equal(rows[0].Reference,"PO-883");
 assert.deepEqual(docs[0].items[1].slice(1),["10","3","6","1"]);
 assert.equal(rows[2].Supplier,"Example Bin Supply");
 assert.notEqual(rows[2].Supplier,rows[2].Buyer);
 assert.equal(Object.fromEntries(docs[1].totals).Shipping,"18");
 assert.equal(docs[2].items.length,3);
});

test("sales discount and imported document example reconcile separately",()=>{
 const receipt=priorityDocument("/sales-receipt/",true);
 assert.equal(receipt.items.length,3);
 const fields=Object.fromEntries(receipt.rows);
 assert.deepEqual([fields.Subtotal,fields.Discount,fields.Tax,fields["Sale total"]],["70.00","10","6.00","66.00"]);
 const path="/invoice-templates/google-docs/",doc=priorityDocument(path,true);
 assert.match(doc.rows[2][1],/Suite 410/);
 assert.equal(doc.totals.at(-1)[1],"USD 165.00");
 assert.equal(doc.items[1][1]*doc.items[1][2],165);
 assert.ok(priorityDocument(path).rows.slice(1).every(([key,v])=>v===(key==="Currency"?"USD":"")));
});

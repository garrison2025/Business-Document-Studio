import test from "node:test";import assert from "node:assert/strict";import {priorityContent,priorityDocument} from "../src/config/priority-content.mjs";import {structuredDocx} from "../src/preview/structured-export.mjs";
test("priority pages have distinct guidance and blank templates",()=>{assert.equal(Object.keys(priorityContent).length,16);for(const [path,p] of Object.entries(priorityContent)){assert.ok(p.steps.length>=3);assert.ok(p.faq.length>=2);const b=priorityDocument(path),e=priorityDocument(path,true);assert.ok(e.notice.includes("FICTIONAL"));assert.ok(b.items.slice(1).every(row=>row.every(v=>v==="")));const bytes=Buffer.from(structuredDocx(b));assert.equal(bytes.readUInt32LE(0),0x04034b50);assert.ok(!bytes.includes(Buffer.from("EXAMPLE-00")));}});
test("fictional itemized examples use shared exact calculation",()=>{for(const [path,total] of [["/invoice/auto-repair/","355.00"],["/invoice/contractor/","895.00"],["/estimate-generator/","480.00"],["/quote-generator/","620.00"],["/invoice-generator/","220.00"],["/invoice/cleaning/","183.00"]])assert.deepEqual(priorityDocument(path,true).totals.at(-1),["Total","USD "+total]);});

test("additional core pages have real task-specific fictional samples and blank fields",()=>{
 const row=(p,k)=>priorityDocument(p,true).rows.find(r=>r[0]===k)?.[1];
 assert.equal(row("/cash-receipt/","Change returned"),"10.00");
 assert.equal(row("/credit-note/","Remaining creditable amount"),"700.00");
 assert.equal(row("/sales-receipt/","Amount received"),"USD 66.00");
 assert.equal(priorityDocument("/delivery-note/",true).items[1].at(-1),"1");
 assert.deepEqual(priorityDocument("/purchase-order/",true).totals.at(-1),["Total","USD 125.00"]);
 assert.deepEqual(priorityDocument("/proforma-invoice/",true).totals.at(-1),["Total","USD 125.00"]);
 for(const path of ["/cash-receipt/","/credit-note/","/sales-receipt/","/delivery-note/","/purchase-order/","/proforma-invoice/"]){const d=priorityDocument(path);assert.ok(d.rows.slice(1).every(r=>r[1]===""));assert.ok(d.totals.every(r=>r[1]===""));}
});

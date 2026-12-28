import test from "node:test";
import assert from "node:assert/strict";
import {age,aging,statement,nextDate} from "../src/core/receivables.mjs";
import {createTrackedInvoice,addTrackedEvent,voidTrackedInvoice} from "../src/core/tracker.mjs";
import {reportPdf} from "../src/preview/report-pdf.mjs";
const today="2026-05-30";
const invoice=(currency="USD",total="100")=>createTrackedInvoice({business:"Issuer",customer:"Customer",kind:"invoice",confirmed:true,number:"I1",issueDate:"2026-01-01",dueDate:"2026-01-31",currency,total},"i1",today);
const event=(r,kind,amount,date,id,reversesId="")=>addTrackedEvent(r,{kind,amount,date,id,reversesId,confirmed:true},today);
test("statement replays by calendar date including credits, reversals and refunds",()=>{
 let r=event(invoice(),"payment","40","2026-01-15","p");
 r=event(r,"refund","5","2026-02-03","f","p");
 r=event(r,"credit","15","2026-02-10","c");
 r=event(r,"credit-reversal","2","2026-02-11","v","c");
 r=event(r,"payment","52","2026-03-01","last");
 const report=statement([r],"2026-02-01","2026-02-28");
 const totals=Object.fromEntries(report.rows);
 assert.equal(totals["Opening balance"],"60.00");assert.equal(totals["Closing balance"],"52.00");
 assert.equal(report.items.at(-1)[3],"52.00");
 assert.equal(new TextDecoder().decode(reportPdf(report).slice(0,5)),"%PDF-");
});
test("void is effective from its recorded date and overpayments remain signed",()=>{
 const r=voidTrackedInvoice(invoice(),0,{date:"2026-02-11",by:"Issuer",reason:"Duplicate"},today);
 assert.equal(statement([r],"2026-01-01","2026-02-10").rows.at(-1)[1],"100.00");
 assert.equal(statement([r],"2026-02-11",today).rows.at(-1)[1],"0.00");
 const p=event(invoice("KWD"),"payment","100.001",today,"paid");
 assert.equal(statement([p],"2026-01-01",today).rows.at(-1)[1],"-0.001");
 assert.throws(()=>statement([p,invoice()],"2026-01-01",today));
 assert.throws(()=>statement([p],today,"2026-01-01"));
});
test("aging boundaries and currency separation",()=>{
 assert.deepEqual([0,1,30,31,60,61,90,91].map(n=>age({dueDate:new Date(Date.parse(today)-86400000*n).toISOString().slice(0,10)},today)),[0,1,1,2,2,3,3,4]);
 assert.deepEqual(aging([invoice("JPY"),invoice("KWD","1.005")],today).map(([c,list])=>[c,list[4]]),[["JPY","100"],["KWD","1.005"]]);
});
test("repeat anchor survives February and year transitions",()=>{
 assert.equal(nextDate("2024-01-31","monthly",1),"2024-02-29");
 assert.equal(nextDate("2024-01-31","monthly",2),"2024-03-31");
 assert.equal(nextDate("2025-11-30","quarterly",1),"2026-02-28");
 assert.equal(nextDate("2025-12-31","weekly",1),"2026-01-07");
});

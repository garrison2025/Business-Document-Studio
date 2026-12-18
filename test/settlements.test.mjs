import test from "node:test";import assert from "node:assert/strict";import {compileSettlement,settlementRows} from "../src/core/settlements.mjs";
const day="2026-12-15",base={number:"R1",from:"Business",to:"Customer",date:day,currency:"USD",amount:"100.00",reference:"INV1",notes:"",method:"Bank transfer",purpose:"Services",confirmed:true,tendered:"120",property:"Unit 1",periodStart:"2026-12-01",periodEnd:"2026-12-31",rentDue:"150",originalDate:"2026-12-01",originalTotal:"300",priorCredit:"100",reason:"Returned item",discount:"0",inclusive:false,lines:[{description:"Sale",quantity:"2",price:"50",taxRate:"0"}]};
test("actual payment receipt must be confirmed and positive",()=>{const r=compileSettlement({...base,kind:"receipt"},day);assert.equal(r.amount,"100.00");assert.match(r.notice,/does not process payments/);for(const x of [{confirmed:false},{amount:"0"},{date:"2026-12-16"},{amount:"100.001"}])assert.throws(()=>compileSettlement({...base,kind:"receipt",...x},day))});
test("cash receipt records actual tender and change",()=>{const r=compileSettlement({...base,kind:"cash"},day);assert.equal(r.method,"Cash");assert.equal(r.change,"20.00");assert.deepEqual(settlementRows(r).rows.find(x=>x[0]==="Payment for"),["Payment for","Services"]);assert.throws(()=>compileSettlement({...base,kind:"cash",purpose:""},day));assert.throws(()=>compileSettlement({...base,kind:"cash",tendered:"99"},day))});
test("rent receipt period, partial payment and remaining balance",()=>{const r=compileSettlement({...base,kind:"rent"},day);assert.equal(r.remaining,"50.00");assert.throws(()=>compileSettlement({...base,kind:"rent",periodEnd:"2026-11-30"},day));assert.throws(()=>compileSettlement({...base,kind:"rent",rentDue:"90"},day))});
test("sales receipt exact total and confirmed full payment",()=>{const r=compileSettlement({...base,kind:"sales",amount:"64.92",lines:[{description:"Parts",quantity:"3",price:"19.99",taxRate:"8.25"}]},day);assert.equal(r.tax,"4.95");assert.equal(r.total,"64.92");assert.equal(settlementRows(r).items.length,2);assert.throws(()=>compileSettlement({...base,kind:"sales",amount:"90"},day))});
test("credit note is not cash and cannot exceed invoice",()=>{const r=compileSettlement({...base,kind:"credit"},day);assert.equal(r.remainingCreditable,"100.00");assert.ok(!settlementRows(r).rows.some(a=>a[0]==="Amount received"));assert.throws(()=>compileSettlement({...base,kind:"credit",priorCredit:"201"},day));assert.throws(()=>compileSettlement({...base,kind:"credit",reference:""},day))});
test("currency precision",()=>{assert.equal(compileSettlement({...base,kind:"cash",currency:"JPY",amount:"100",tendered:"120"},day).change,"20");assert.equal(compileSettlement({...base,kind:"cash",currency:"KWD",amount:"1.001",tendered:"1.500"},day).change,"0.499")});

test("itemized credit uses exact tax and discount totals, not an untrusted manual amount",()=>{
 const lines=[{description:"Returned parts",quantity:"2",price:"50",taxRate:"10"},{description:"Untaxed service",quantity:"1",price:"50",taxRate:"0"}];
 const d={...base,kind:"credit",creditMode:"itemized",amount:"1",discount:"15",lines},r=compileSettlement(d,day);
 assert.equal(r.amount,"144.00");assert.equal(r.tax,"9.00");assert.equal(r.remainingCreditable,"56.00");assert.equal(r.lines.length,2);
 assert.ok(settlementRows(r).rows.some(x=>x[0]==="Tax credited"&&x[1]==="USD 9.00"));
 assert.equal(settlementRows(r).items.length,3);
 const incl=compileSettlement({...d,inclusive:true},day);assert.equal(incl.amount,"135.00");assert.equal(incl.tax,"8.18");
 assert.throws(()=>compileSettlement({...d,priorCredit:"157"},day),/exceeds/);
 assert.throws(()=>compileSettlement({...d,confirmed:false},day),/Confirm/);
 assert.throws(()=>compileSettlement({...d,lines:[]},day),/Enter credit items/);
 assert.throws(()=>compileSettlement({...d,discount:"151"},day));
 assert.throws(()=>compileSettlement({...d,creditMode:"invalid"},day));
 assert.equal(compileSettlement({...d,creditMode:"amount",amount:"20"},day).amount,"20.00");
});

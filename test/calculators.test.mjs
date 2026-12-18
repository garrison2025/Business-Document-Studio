import test from "node:test";import assert from "node:assert/strict";import {invoiceCalculator,dateCalculator,markupCalculator} from "../src/core/calculators.mjs";
const input={"currency":"USD","lines":[["1","100","10"],["1","50","0"]],"discount":"15","shipping":"0","shippingRate":"0","inclusive":false,"credit":"4","paid":"100","refund":"10"};
test("invoice calculator shares discount, tax and balance engine",()=>{const r=invoiceCalculator(input);assert.equal(r.total,"144.00");assert.equal(r.tax,"9.00");assert.equal(r.due,"50.00");assert.deepEqual(r.discount_allocations,["10.00","5.00"])});
test("invoice inclusive tax and overpayment",()=>{const r=invoiceCalculator({...input,lines:[["1","110","10"]],discount:"0",inclusive:true,paid:"120",credit:"0",refund:"0"});assert.equal(r.total,"110.00");assert.equal(r.tax,"10.00");assert.equal(r.overpayment,"10.00")});
test("invoice rejects invalid refund and currency",()=>{assert.throws(()=>invoiceCalculator({...input,refund:"101"}));assert.throws(()=>invoiceCalculator({...input,currency:"XYZ"}))});
test("calendar due dates cover leap day, year rollover and zero days",()=>{assert.equal(dateCalculator({date:"2028-02-28",days:"1"}).date,"2028-02-29");assert.equal(dateCalculator({date:"2026-12-15",days:"30"}).date,"2027-01-14");assert.equal(dateCalculator({date:"2026-12-31",days:"0"}).date,"2026-12-31")});
test("invalid dates and custom terms",()=>{for(const days of ["-1","1.5","36501",""])assert.throws(()=>dateCalculator({date:"2026-12-15",days}));assert.throws(()=>dateCalculator({date:"2026-02-30",days:"30"}))});
test("markup versus margin",()=>{for(const [mode,rate] of [["markup","25"],["margin","20"]]){const r=markupCalculator({cost:"80",mode,rate,currency:"USD"});assert.equal(r.sale,"100.00");assert.equal(r.profit,"20.00");assert.equal(r.actualMarkup,"25.00");assert.equal(r.actualMargin,"20.00")}});
test("markup currency precision and zero denominators",()=>{assert.equal(markupCalculator({cost:"100",mode:"markup",rate:"12.5",currency:"JPY"}).sale,"113");assert.equal(markupCalculator({cost:"0",mode:"markup",rate:"25",currency:"USD"}).actualMarkup,null);assert.throws(()=>markupCalculator({cost:"80",mode:"margin",rate:"100",currency:"USD"}))});
test("markup from an explicitly known selling price and exact signed ratios",()=>{
 const known=(cost,price,currency="USD")=>markupCalculator({mode:"known-price",cost,price,currency});
 const values=({cost,sale,profit,actualMarkup,actualMargin})=>[cost,sale,profit,actualMarkup,actualMargin];
 assert.deepEqual(values(known("80","100")),["80.00","100.00","20.00","25.00","20.00"]);
 assert.deepEqual(values(known("80","70")),["80.00","70.00","-10.00","-12.50","-14.29"]);
 assert.deepEqual(values(known("80","79.99")),["80.00","79.99","-0.01","-0.01","-0.01"]);
 assert.deepEqual(values(known("0.0054","0.0025","KWD")),["0.005","0.003","-0.002","-40.00","-66.67"]);
 assert.deepEqual(values(known("100.5","103.5","JPY")),["101","104","3","2.97","2.88"]);
});
test("known price safely handles zero denominators, bounds and invalid inputs",()=>{
 const known=(cost,price)=>markupCalculator({mode:"known-price",cost,price,currency:"USD"});
 assert.deepEqual([known("0","100").actualMarkup,known("0","100").actualMargin],[null,"100.00"]);
 assert.deepEqual([known("80","0").actualMarkup,known("80","0").actualMargin],["-100.00",null]);
 assert.deepEqual([known("0","0").actualMarkup,known("0","0").actualMargin],[null,null]);
 for(const price of ["","-0.01","NaN","Infinity","10000000000"])assert.throws(()=>known("80",price));
 assert.throws(()=>markupCalculator({mode:"margin",cost:"80",rate:"100",currency:"USD"}));
});

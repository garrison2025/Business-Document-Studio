import test from "node:test";import assert from "node:assert/strict";import {invoiceCalculator,dateCalculator,markupCalculator} from "../src/core/calculators.mjs";
const input={"currency":"USD","lines":[["1","100","10"],["1","50","0"]],"discount":"15","shipping":"0","shippingRate":"0","inclusive":false,"credit":"4","paid":"100","refund":"10"};
test("invoice calculator shares discount, tax and balance engine",()=>{const r=invoiceCalculator(input);assert.equal(r.total,"144.00");assert.equal(r.tax,"9.00");assert.equal(r.due,"50.00");assert.deepEqual(r.discount_allocations,["10.00","5.00"])});
test("invoice inclusive tax and overpayment",()=>{const r=invoiceCalculator({...input,lines:[["1","110","10"]],discount:"0",inclusive:true,paid:"120",credit:"0",refund:"0"});assert.equal(r.total,"110.00");assert.equal(r.tax,"10.00");assert.equal(r.overpayment,"10.00")});
test("invoice rejects invalid refund and currency",()=>{assert.throws(()=>invoiceCalculator({...input,refund:"101"}));assert.throws(()=>invoiceCalculator({...input,currency:"XYZ"}))});
test("calendar due dates cover leap day, year rollover and zero days",()=>{assert.equal(dateCalculator({date:"2028-02-28",days:"1"}).date,"2028-02-29");assert.equal(dateCalculator({date:"2026-12-15",days:"30"}).date,"2027-01-14");assert.equal(dateCalculator({date:"2026-12-31",days:"0"}).date,"2026-12-31")});
test("invalid dates and custom terms",()=>{for(const days of ["-1","1.5","36501",""])assert.throws(()=>dateCalculator({date:"2026-12-15",days}));assert.throws(()=>dateCalculator({date:"2026-02-30",days:"30"}))});
test("markup versus margin",()=>{for(const [mode,rate] of [["markup","25"],["margin","20"]]){const r=markupCalculator({cost:"80",mode,rate,currency:"USD"});assert.equal(r.sale,"100.00");assert.equal(r.profit,"20.00");assert.equal(r.actualMarkup,"25.00");assert.equal(r.actualMargin,"20.00")}});
test("markup currency precision and zero denominators",()=>{assert.equal(markupCalculator({cost:"100",mode:"markup",rate:"12.5",currency:"JPY"}).sale,"113");assert.equal(markupCalculator({cost:"0",mode:"markup",rate:"25",currency:"USD"}).actualMarkup,null);assert.throws(()=>markupCalculator({cost:"80",mode:"margin",rate:"100",currency:"USD"}))});
test("known selling price provides realized profit, markup and margin",()=>{
 const compare=(cost,sale,currency="USD")=>markupCalculator({cost,sale,mode:"sale",currency});
 assert.deepEqual(compare("80","100"),{cost:"80.00",sale:"100.00",profit:"20.00",actualMarkup:"25.00",actualMargin:"20.00",currency:"USD"});
 assert.deepEqual(compare("100","99.99"),{cost:"100.00",sale:"99.99",profit:"-0.01",actualMarkup:"-0.01",actualMargin:"-0.01",currency:"USD"});
 assert.deepEqual(compare("100","80"),{cost:"100.00",sale:"80.00",profit:"-20.00",actualMarkup:"-20.00",actualMargin:"-25.00",currency:"USD"});
 assert.deepEqual(compare("0","100"),{cost:"0.00",sale:"100.00",profit:"100.00",actualMarkup:null,actualMargin:"100.00",currency:"USD"});
 assert.deepEqual(compare("80","0"),{cost:"80.00",sale:"0.00",profit:"-80.00",actualMarkup:"-100.00",actualMargin:null,currency:"USD"});
 assert.deepEqual(compare("0","0"),{cost:"0.00",sale:"0.00",profit:"0.00",actualMarkup:null,actualMargin:null,currency:"USD"});
 assert.deepEqual(compare("100.5","125.5","JPY"),{cost:"101",sale:"126",profit:"25",actualMarkup:"24.75",actualMargin:"19.84",currency:"JPY"});
 assert.deepEqual(compare("80.0004","100.0005","KWD"),{cost:"80.000",sale:"100.001",profit:"20.001",actualMarkup:"25.00",actualMargin:"20.00",currency:"KWD"});
 assert.equal(compare("200","199.99").actualMarkup,"-0.01"); // negative half-up tie
 assert.equal(compare("201","200.99").actualMarkup,"0.00"); // no negative zero
});
test("markup errors identify the input containing malformed or out-of-range amounts or rates",()=>{
 const calc=(overrides)=>markupCalculator({cost:"80",sale:"100",rate:"25",mode:"sale",currency:"USD",...overrides});
 for(const val of ["","-1","Infinity","1e3","1.1234567","10000000000"]){
  assert.throws(()=>calc({cost:val}),{field:"cost"});
  assert.throws(()=>calc({sale:val}),{field:"sale"});
 }
 assert.throws(()=>calc({mode:"margin",rate:"100"}),{field:"rate",message:"Margin must be less than 100"});
 assert.throws(()=>calc({mode:"margin",rate:"101"}),{field:"rate",message:"Percentage exceeds 100"});
 assert.throws(()=>calc({mode:"markup",rate:"Infinity"}),{field:"rate"});
 assert.equal(calc({mode:"markup",rate:"100",sale:"Infinity"}).sale,"160.00");
 assert.equal(calc({rate:"Infinity"}).sale,"100.00");
 assert.throws(()=>calc({currency:"XYZ"}),/Unsupported currency/);
});

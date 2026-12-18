import test from "node:test";import assert from "node:assert/strict";
import {originalCreditLines,planLinkedCredit,replayLinkedCredits} from "../src/core/linked-credit.mjs";
const record=(overrides={})=>({id:"original",status:"issued",kind:"invoice",document:{currency:"USD",inclusive:false,discount:"1",shipping:"0",shippingRate:"0",lines:[{id:"a",description:"Parts",quantity:"3",price:"10",taxRate:"10",lineDiscount:"1"},{id:"b",description:"Services",quantity:"1",price:"20",taxRate:"0"}],...overrides}});
test("all credited items reproduce original tax and discounted invoice total",()=>{
 for(const inclusive of [false,true]){
  const r=record({inclusive}),original=originalCreditLines(r),all=planLinkedCredit(r,[{id:"a",quantity:"3"},{id:"b",quantity:"1"}]);
  assert.equal(all.amount,original.total);assert.equal(all.currency,"USD");assert.equal(all.items[0].unitPrice,"10");
  assert.equal(all.items[0].tax,original.lines[0].tax);
 }
});
test("successive quantities reconcile rounding and prevent over-crediting",()=>{
 const r=record(),full=planLinkedCredit(r,[{id:"a",quantity:"3"}]);let prior=[],sum=0,tax=0;
 for(let i=0;i<3;i++){const v=planLinkedCredit(r,[{id:"a",quantity:"1"}],prior);sum+=Math.round(Number(v.amount)*100);tax+=Math.round(Number(v.tax)*100);prior=v.prior;}
 assert.equal(sum,Math.round(Number(full.amount)*100));assert.equal(tax,Math.round(Number(full.tax)*100));
 assert.throws(()=>planLinkedCredit(r,[{id:"a",quantity:".01"}],prior),/exceeds/);
});
test("reject invalid line requests and unsafe originals",()=>{
 const r=record();for(const items of [[],[{id:"missing",quantity:"1"}],[{id:"a",quantity:"0"}],[{id:"a",quantity:"1"},{id:"a",quantity:"1"}],[{id:"a",quantity:"4"}]])assert.throws(()=>planLinkedCredit(r,items));
 for(const x of [{...r,status:"draft"},{...r,voidInfo:{}},{...r,industryInput:{mode:"progress"}}])assert.throws(()=>planLinkedCredit(x,[{id:"a",quantity:"1"}]));
});
test("JPY and KWD fractional quantities retain original currency minor units; shipping excluded",()=>{
 for(const currency of ["JPY","KWD"]){
  const r=record({currency,discount:"0",shipping:"25",shippingRate:"10",lines:[{description:"Item",quantity:"1.5",price:"20",taxRate:"10"}]});
  const first=planLinkedCredit(r,[{id:"0000",quantity:".5"}]),last=planLinkedCredit(r,[{id:"0000",quantity:"1"}],first.prior);
  assert.equal(Number(first.amount)+Number(last.amount),33);assert.equal(last.prior[0].quantity,"1.5");
  assert.ok(Number(originalCreditLines(r).total)>33);
 }
});

test("credit replay rejects altered amounts, mixed manual credits and non-LIFO partial reversals",()=>{
 const r=record(),first=planLinkedCredit(r,[{id:"a",quantity:"1"}]),second=planLinkedCredit(r,[{id:"a",quantity:"2"}],first.prior);
 const event=(id,plan,quantity)=>({id,kind:"credit",currency:"USD",confirmed:true,amount:plan.amount,linkedItems:[{id:"a",quantity}]});
 const a=event("c1",first,"1"),b=event("c2",second,"2"),rev={id:"r",kind:"credit-reversal",confirmed:true,reversesId:"c2",amount:second.amount};
 assert.deepEqual(replayLinkedCredits(r,[a,b,rev]).prior,first.prior);
 assert.throws(()=>replayLinkedCredits(r,[a,{...b,amount:"1.00"}]),/differs/);
 assert.throws(()=>replayLinkedCredits(r,[a,b,{...rev,reversesId:"c1"}]),/latest/);
 assert.throws(()=>replayLinkedCredits(r,[a,b,{...rev,amount:"1.00"}]),/in full/);
 const manual={id:"manual",kind:"credit",amount:"1.00"};
 assert.throws(()=>replayLinkedCredits(r,[manual,a]),/mix/);assert.throws(()=>replayLinkedCredits(r,[a,manual]),/mix/);
 assert.throws(()=>replayLinkedCredits(r,[a,{...b,id:"c1"}]),/Duplicate/);
});

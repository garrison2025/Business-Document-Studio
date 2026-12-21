import test from "node:test";
import assert from "node:assert/strict";
import {cancelQuoteAmounts,quoteBudget,reserveQuoteParts,convertDocument,newDocument,reviseDocument,calculate,prepareIssue} from "../src/core/documents.mjs";
import {transitionQuote} from "../src/core/quote-lifecycle.mjs";
import {makeDocumentBackup,parseDocumentBackup} from "../src/core/document-backup.mjs";
import {createTrackedInvoice,voidTrackedInvoice} from "../src/core/tracker.mjs";
const day="2025-04-01";
function quote(id,price,extra={}){
 let q=newDocument({kind:"quote",number:id,business:"Trade",customer:"Client",style:"classic",currency:"USD",issueDate:day,dueDate:day,discount:"0",shipping:"0",shippingRate:"0",notes:"",inclusive:false,lines:[{description:"Labor",quantity:"1",price,taxRate:"0"}],...extra},id);
 for(const state of ["issued","accepted"])q=transitionQuote(q,q.revision,state,{date:day,by:"Client",reference:"Email"},day);
 return q;
}
const part=(sourceId,value,line=0)=>({sourceId,value,line,revision:2});
const reserve=(rows,parts,id)=>reserveQuoteParts(rows,parts,id,day,new Map());
test("V15-06 split amounts survive issue, reservation, restore, discard and void",()=>{
 const q=quote("Q","1000"),first=reserve([q],[part("Q","400")],"first");
 const numbered=reviseDocument(first,0,{...first.document,number:"I1"});
 const tracker=createTrackedInvoice(prepareIssue(numbered,1,numbered.document),"bill",day);
 const issued={...numbered,revision:2,status:"issued",trackerId:"bill"};
 const second=reserve([q,issued],[part("Q","350")],"second");
 const raw=makeDocumentBackup([q,issued,second],[{...tracker,sourceRoot:"first",sourceDocumentId:"first"}],day);
 assert.equal(JSON.parse(raw).schemaVersion,7);
 const restored=parseDocumentBackup(raw,day).documents;
 const budget=rows=>quoteBudget(rows).get("Q").rows[0];
 assert.equal(budget(restored).left,25000n);
 assert.equal(budget([q,issued]).left,60000n);
 assert.equal(budget([q,{...issued,voidInfo:{}}]).left,100000n);
 assert.throws(()=>reserve(restored,[part("Q","250.01")],"extra"),/exceeds/);
 assert.throws(()=>reviseDocument(second,0,{...second.document,discount:"10"}),/locked/);
 const bad=JSON.parse(raw);bad.documents[2].quoteParts[0].value="1";
 assert.throws(()=>parseDocumentBackup(JSON.stringify(bad),day),/differs/);
});
test("V15-07/11 combine once and reject changed parties, versions or duplicate sources",()=>{
 const a=quote("A","300"),b=quote("B","450"),parts=[part("A","300"),part("B","450")];
 const draft=reserve([a,b],parts,"combined");
 assert.equal(calculate(draft.document).total,"750.00");
 assert.equal(reserve([a,b,draft],parts,"combined"),draft);
 assert.throws(()=>reserve([a,b,draft],parts,"repeat"),/exceeds/);
 assert.throws(()=>reserve([a,quote("B","450",{customer:"X"})],parts,"bad"),/same business/);
 assert.throws(()=>reserve([a,b],[part("A","1"),part("A","1")],"dup"),/Duplicate/);
 assert.throws(()=>reserve([a],[{...part("A","10"),revision:1}],"stale"),/changed/);
 assert.throws(()=>reserveQuoteParts([a],[parts[0]],"expired","2025-04-02",new Map()),/Reconfirm/);
});
test("discounted line net and separate shipping preserve tax rates",()=>{
 const q=quote("Q","100",{discount:"10",shipping:"5",shippingRate:"10",lines:[{description:"Parts",quantity:"1",price:"100",lineDiscount:"10",taxRate:"5"}]});
 const d=reserve([q],[part("Q","80"),part("Q","5",1)],"all");
 assert.equal(calculate(d.document).total,"89.50");
 assert.throws(()=>reserve([q],[part("Q","81")],"bad"),/exceeds/);
});
test("V15-10 cancellation remains deducted when a separate issued invoice is voided",()=>{
 const q=quote("Q","1000"),first=reserve([q],[part("Q","400")],"first");
 const numbered=reviseDocument(first,0,{...first.document,number:"I1"});
 const bill={...createTrackedInvoice(prepareIssue(numbered,1,numbered.document),"bill",day),sourceRoot:"first",sourceDocumentId:"first"};
 const issued={...numbered,revision:2,status:"issued",trackerId:"bill"};
 const canceledParts=[part("Q","200")];
 const [updated]=cancelQuoteAmounts([q,issued],canceledParts,"cancel",day,"Client removed optional work");
 assert.equal(cancelQuoteAmounts([updated,issued],canceledParts,"cancel",day,"Client removed optional work")[0],updated);
 assert.equal(quoteBudget([updated,issued]).get("Q").rows[0].left,40000n);
 assert.throws(()=>cancelQuoteAmounts([updated,issued],[part("Q","401")],"extra",day,"too much"),/exceeds/);
 const v=voidTrackedInvoice(bill,0,{date:day,by:"Manager",reason:"Invoice corrected before payment"},day);
 const docs=[updated,{...issued,voidInfo:v.voidInfo}];
 const raw=makeDocumentBackup(docs,[v],day);
 const restored=parseDocumentBackup(raw,day).documents;
 assert.equal(quoteBudget(restored).get("Q").rows[0].left,80000n);
 assert.equal(quoteBudget(restored).get("Q").rows[0].canceled,20000n);
 assert.equal(calculate(reserve(restored,[part("Q","800")],"replacement").document).total,"800.00");
 assert.throws(()=>reserve(restored,[part("Q","800.01")],"bad"),/exceeds/);
 const changed=JSON.parse(raw);changed.documents[0].quoteCancellations[0].date="2099-01-01";
 assert.throws(()=>parseDocumentBackup(JSON.stringify(changed),day),/cancellation evidence/);
});

test("tax-inclusive discounted quote splits preserve the exact gross cap and source tax mode",()=>{
 const q=quote("Q","120",{inclusive:true,discount:"10",shipping:"11",shippingRate:"10",lines:[{description:"Parts",quantity:"1",price:"120",lineDiscount:"10",taxRate:"10"}]});
 const original=calculate(q.document);
 assert.equal(original.total,"111.00");assert.equal(original.tax,"10.09");
 const a=reserve([q],[part("Q","30"),part("Q","11",1)],"a");
 const b=reserve([q,a],[part("Q","70")],"b");
 assert.equal(a.document.inclusive,true);assert.equal(b.document.inclusive,true);
 assert.deepEqual([calculate(a.document).total,calculate(b.document).total],["41.00","70.00"]);
 const restored=parseDocumentBackup(makeDocumentBackup([q,a,b],[],day),day).documents;
 const [parts,shipping]=quoteBudget(restored).get("Q").rows;
 assert.deepEqual([parts.left,shipping.left],[0n,0n]);
 assert.throws(()=>reserve(restored,[part("Q","0.01")],"over"),/exceeds/);
 assert.throws(()=>reviseDocument(a,0,{...a.document,inclusive:false}),/locked/);
 const e=quote("E","100");
 assert.throws(()=>reserve([q,e],[part("Q","10"),part("E","10")],"mixed"),/tax mode/);
});
test("per-invoice rounding is visible and does not consume extra inclusive quote value",()=>{
 const q=quote("Q","0.14",{inclusive:true,lines:[{description:"Small charge",quantity:"1",price:"0.14",taxRate:"7.5"}]});
 const a=reserve([q],[part("Q","0.07")],"a"),b=reserve([q,a],[part("Q","0.07")],"b");
 const row=quoteBudget([q,a,b]).get("Q").rows[0];
 assert.equal(row.originalTax,"0.01");
 assert.equal(row.billedTax,0n);assert.equal(row.left,0n);
 assert.equal(calculate(a.document).total,"0.07");assert.equal(calculate(b.document).total,"0.07");
});
test("tax included with zero and three decimal currencies preserves each currency cap",()=>{
 for(const [currency,total,split,remain] of [["JPY","110","55","55"],["KWD","1.101","0.001","1.100"]]){
  const q=quote("Q",total,{currency,inclusive:true,lines:[{description:"Goods",quantity:"1",price:total,taxRate:"10"}]});
  const a=reserve([q],[part("Q",split)],"a"),b=reserve([q,a],[part("Q",remain)],"b");
  assert.equal(quoteBudget([q,a,b]).get("Q").rows[0].left,0n);
  assert.equal(calculate(a.document).total,split);assert.equal(calculate(b.document).total,remain);
 }
});

test("estimate-derived accepted quote uses its own lines but shares the original workflow exclusion",()=>{
 const e=newDocument({...quote("sample","100").document,kind:"estimate",number:"E1"},"estimate");
 let q=convertDocument(e,"quote","Q",day);
 q=reviseDocument(q,0,{...q.document,number:"Q1",dueDate:day});
 for(const state of ["issued","accepted"])q=transitionQuote(q,q.revision,state,{date:day,by:"Client",reference:"Email"},day);
 const p={...part(q.id,"60"),revision:q.revision},a=reserve([e,q],[p],"split");
 assert.equal(a.rootId,a.id);
 assert.equal(quoteBudget([e,q,a]).get(q.id).rows[0].left,4000n);
 assert.equal(quoteBudget([q]).size,0);
 const direct=convertDocument(e,"invoice","direct",day);
 assert.equal(quoteBudget([e,q,direct]).size,0);
 assert.throws(()=>quoteBudget([e,q,a,direct]),/unavailable/);
 assert.throws(()=>quoteBudget([e,{...q,workOrder:{}},a]),/unavailable/);
 const restored=parseDocumentBackup(makeDocumentBackup([e,q,a],[],day),day).documents;
 assert.equal(quoteBudget(restored).get(q.id).rows[0].left,4000n);
 const [canceled]=cancelQuoteAmounts(restored,[{...p,value:"10"}],"cancel",day,"Scope reduced");
 assert.equal(quoteBudget([e,canceled,a]).get(q.id).rows[0].left,3000n);
 assert.throws(()=>makeDocumentBackup([e,canceled,a,direct],[],day),/unavailable/);
});

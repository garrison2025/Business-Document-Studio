import test from "node:test";
import assert from "node:assert/strict";
import {quoteBudget,reserveQuoteParts,newDocument,reviseDocument,calculate,prepareIssue} from "../src/core/documents.mjs";
import {transitionQuote} from "../src/core/quote-lifecycle.mjs";
import {makeDocumentBackup,parseDocumentBackup} from "../src/core/document-backup.mjs";
import {createTrackedInvoice} from "../src/core/tracker.mjs";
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

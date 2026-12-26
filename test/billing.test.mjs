import test from "node:test";
import assert from "node:assert/strict";
import {newDocument,calculate,reviseDocument} from "../src/core/documents.mjs";
import {newIndustry} from "../src/core/industry-workflow.mjs";
import {available,buildInvoice,quantityShare,validateBilling} from "../src/core/billing.mjs";
import {recoverDraftCopies,makeDocumentBackup,parseDocumentBackup} from "../src/core/document-backup.mjs";
import {startWorkOrder,updateWork} from "../src/core/work-workflow.mjs";
import {progress} from "../src/core/calculations.mjs";
import {transitionQuote} from "../src/core/quote-lifecycle.mjs";
const day="2026-12-15",event={date:day,by:"Buyer",reference:"Approval"};
const doc={kind:"quote",currency:"USD",style:"classic",business:"Supplier",customer:"Customer",number:"Q1",issueDate:day,dueDate:day,discount:"0",shipping:"0",shippingRate:"0",notes:"",inclusive:false,lines:[{description:"Services",quantity:"1",price:"1000",taxRate:"0"}]};
const accept=r=>transitionQuote(transitionQuote(r,0,"issued",event,day),1,"accepted",event,day);
const q=accept(newDocument(doc,"q"));
const part=(value,x=q)=>({source:x.id,revision:x.revision,workRevision:x.workOrder?.revision??null,entries:[{key:"0",value}],deposit:"0"});
const draft=(value,x=q,id="draft")=>buildInvoice([x],[part(value,x)],id,day);
test("reserve, issue, cancel and void affect independent balances",()=>{
 const source={...q,cancellations:[{key:"0",value:"200",reason:"Scope reduced",date:day}]};
 const issued={...draft("400"),status:"issued"};
 assert.equal(available(source,[issued]).rows[0].left,40000n);
 assert.equal(available(source,[{...issued,voidInfo:{}}]).rows[0].left,80000n);
 assert.throws(()=>available(source,[issued,draft("401",q,"d2")]),/remaining/);
 assert.throws(()=>reviseDocument(issued,0,{...issued.document,discount:"1"}));
});
test("quantity allocation gives the rounding residual to the last share",()=>{
 const source=accept(newDocument({...doc,discount:"2",lines:[{...doc.lines[0],quantity:"3",price:"4"}]},"q"));
 const records=[];
 for(const expected of ["3.33","3.33","3.34"]){
  const row=available(source,records).rows[0];
  const value=quantityShare(row,"1",2);
  assert.equal(value,expected);
  const link=part(value,source);link.entries[0].quantity="1";
  records.push(buildInvoice([source],[link],"d"+records.length,day));
 }
 assert.equal(available(source,records).rows[0].left,0n);
});
test("merge checks counterparties, revision, currency, and tax basis; restored links cannot inflate a line",()=>{
 const d=draft("200");
 const raw=makeDocumentBackup([q,d],[],day);
 assert.deepEqual(parseDocumentBackup(raw,day).documents,[q,d]);
 const changed=JSON.parse(raw);changed.documents[1].billing[0].entries[0].value="201";
 assert.throws(()=>parseDocumentBackup(JSON.stringify(changed),day),/no longer matches/);
 for(const edit of [{business:"B"},{customer:"C"},{currency:"CAD"},{inclusive:true}]){
  const other=accept(newDocument({...doc,...edit},"other"));
  assert.throws(()=>buildInvoice([q,other],[part("10"),part("10",other)],"i",day));
 }
 assert.throws(()=>buildInvoice([q],[{...part("5"),revision:1}],"i",day));
 assert.throws(()=>validateBilling([q,d,{...draft("20"),id:"i",rootId:q.id}],[],day));
});
test("unallocated refunds and draft deposits share one payment ceiling",()=>{
 const source={...q,fund:{id:"fund",amount:"150",reference:"Ref",method:"Cash",date:day,refunds:[{value:"50",date:day,reference:"Return"}]}};
 const link={...part("200"),deposit:"100",fundId:"fund"};
 const d=buildInvoice([source],[link],"i",day);
 validateBilling([source,d],[],day);
 assert.equal(available(source,[d]).funds,0n);
 source.fund.refunds[0].value="51";
 assert.throws(()=>validateBilling([source,d],[],day),/exceeds/);
});
test("work orders and direct billing consume the same source; industry orders can split",()=>{
 const input={number:"W",assignee:"Crew",scope:"Job",confirmation:event};
 const industry=accept(newIndustry({path:"/quote/roofing/",number:"R",business:"Shop",customer:"Buyer",date:day,target:day,currency:"USD",scope:"Roof",notes:"",mode:"items",discount:"0",inclusive:false,progressTax:"0",progress:{},fields:{},lines:[{category:"material",description:"Roof",quantity:"1",price:"100",taxRate:"0",source:"manual"}]},"roof"));
 const prior=draft("60",industry);
 const open={...industry,workOrder:startWorkOrder(industry,input,"work",day)};
 const done={...open,workOrder:updateWork(open,0,"complete",{confirmation:event},"unused",day)};
 assert.throws(()=>validateBilling([done,prior,draft("50",done,"second")],[],day),/remaining/);
 validateBilling([done,prior,draft("40",done,"second")],[],day);
});
test("cumulative retainage carries exact rounding through rate changes and releases",()=>{
 const run=(rounding,align="0")=>{
  let carry="0",prior_gross="0",prior_held="0";
  return ["33.33","66.66","100"].map(completion_percent=>{
   const x=progress({contract:"100",retainage_percent:"10",completion_percent,rounding,carry,prior_gross,prior_held,details:true,align:completion_percent==="100"?align:"0"});
   ({carry,held:prior_held,cumulative_gross:prior_gross}=x);return x;
  });
 };
 assert.equal(run("period").at(-1).held,"9.99");
 assert.equal(run("period","1").at(-1).adjustment,"0.01");
 assert.deepEqual(run("cumulative").map(x=>x.new_retainage),["3.33","3.34","3.33"]);
 const calc=(rate,release)=>progress({contract:"1500",prior_gross:"1000",prior_held:"100",completion_percent:"100",retainage_percent:rate,release,rounding:"cumulative"});
 assert.equal(calc("5","0").held,"125.00");
 assert.equal(calc("10","60").net,"510.00");assert.equal(calc("10","60").held,"90.00");
});
test("independent recovery assigns a new identity and excludes posted or linked activity",()=>{
 const original=newDocument(doc,"old"),linked=draft("25");
 const copies=recoverDraftCopies({documents:[original,q,linked],invoices:[]},()=>"new");
 assert.equal(copies.length,1);
 assert.equal(copies[0].document.number,"");
 assert.equal(original.document.number,"Q1");
 assert.deepEqual(parseDocumentBackup(makeDocumentBackup(copies,[],day),day).documents,copies);
});

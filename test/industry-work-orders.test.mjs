
import assert from "node:assert/strict";
import test from "node:test";
import {calculate} from "../src/core/documents.mjs";
import {makeDocumentBackup,parseDocumentBackup} from "../src/core/document-backup.mjs";
import {profiles,industryRoutes} from "../src/core/industry-config.mjs";
import {canonicalIndustry,deriveIndustry,newIndustry,reviseIndustry} from "../src/core/industry-workflow.mjs";
import {transitionQuote} from "../src/core/quote-lifecycle.mjs";
import {checkWorkInvoice,convertWork,industryInvoiceTarget,startWorkOrder,updateWork,workProjection,workRows} from "../src/core/work-workflow.mjs";

const day="2026-12-19",approval={date:day,by:"Fictional client",reference:"Fixture approval A"};
const base={path:"/quote/roofing/",mode:"items",number:"Q-ROOF-QA",business:"Synthetic roofs",customer:"Synthetic tenant",date:day,target:day,currency:"USD",fields:{area:"1000",waste:"10"},scope:"Install standard roof",notes:"Fictional QA fixture",discount:"20",inclusive:false,progress:{},progressTax:"0",lines:[{category:"material",description:"Material",quantity:"1",price:"2",taxRate:"10",source:"roof-area"}]};
const start={number:"W-ROOF-QA",scope:"Install approved roofing",assignee:"Synthetic roofer",confirmation:approval};
const change={number:"CO-1-QA",scope:"Replace two flashings",category:"labor",currency:"USD",confirmation:approval,line:{description:"Additional flashing labor",quantity:"2",price:"20",taxRate:"10"}};
const accept=d=>transitionQuote(transitionQuote(d,0,"issued",approval,day),1,"accepted",approval,day);
const draft=newIndustry(base,"qa-quote"), signed=accept(draft);
const withWork={...signed,workOrder:startWorkOrder(signed,start,"qa-work",day)};
const amended={...withWork,workOrder:updateWork(withWork,0,"change",change,"qa-change",day)};
const completed={...amended,workOrder:updateWork(amended,1,"complete",{confirmation:approval},"unused",day)};

test("accepted industry quote stays signed; a completed work order creates one same-profile itemized draft",()=>{
 assert.throws(()=>startWorkOrder(draft,start,"bad-work",day),/accepted quote/);
 assert.throws(()=>startWorkOrder(withWork,start,"repeat-work",day),/already exists/);
 assert.throws(()=>deriveIndustry(withWork,"/invoice/roofing/","skip-work",day),/completed work order/);
 assert.throws(()=>convertWork(amended,1,"too-early",day),/completed work/);
 assert.throws(()=>updateWork(completed,2,"change",change,"closed-change",day),/read-only/);
 const projected=workProjection(amended,amended.workOrder);
 assert.equal(calculate(signed.document).total,"2398.00");
 assert.equal(calculate(projected).total,"2442.00");
 assert.deepEqual(amended.document,signed.document);
 assert.deepEqual(amended.industryInput,signed.industryInput);
 const {invoice,workOrder}=convertWork(completed,2,"qa-invoice",day),done={...completed,workOrder};
 assert.equal(invoice.industryInput.path,"/invoice/roofing/");
 assert.equal(invoice.industryInput.mode,"items");
 assert.equal(invoice.document.number,"");
 assert.equal(invoice.status,"draft");
 assert.deepEqual(invoice.document.lines.map(l=>[l.description,l.quantity]),[["Material","1100"],["Additional flashing labor","2"]]);
 assert.deepEqual(invoice.industryInput.lines.map(l=>[l.category,l.source,l.quantity]),[["material","roof-area","1"],["labor","manual","2"]]);
 assert.equal(invoice.sourceDocumentId,signed.id);assert.equal(invoice.sourceRevision,signed.revision);
 assert.equal(invoice.workOrderId,withWork.workOrder.id);assert.equal(invoice.workRevision,2);assert.equal(workOrder.invoiceId,invoice.id);
 assert.equal(calculate(invoice.document).total,"2442.00");
 checkWorkInvoice(done,invoice);
 assert.throws(()=>checkWorkInvoice(done,reviseIndustry(invoice,0,{...invoice.industryInput,date:"2026-12-18"})),/precede work completion/);
 assert.throws(()=>convertWork(done,3,"duplicate-invoice",day),/completed work/);
 assert.throws(()=>reviseIndustry(invoice,0,{...invoice.industryInput,scope:"unapproved replacement"}),/locked/);
 const named=reviseIndustry(invoice,0,{...invoice.industryInput,number:"I-ROOF-QA"});
 assert.equal(named.document.number,"I-ROOF-QA");assert.equal(calculate(named.document).total,"2442.00");
 assert.ok(workRows(done).totals.some(([label,value])=>label==="Revised contract total"&&value==="USD 2442.00"));
 assert.ok(workRows(done,"qa-change").items.some(row=>row[0]==="Additional flashing labor"));
});

test("industry changes reject wrong categories, foreign currency, zero-value approval, stale revisions and duplicate changes",()=>{
 for(const [bad,error] of [[{...change,category:"foreign-category"},/charge category/],[{...change,currency:"EUR"},/quote currency/],[{...change,line:{...change.line,quantity:"0.000001",price:"0.01"}},/positive/],[{...change,line:{...change.line,price:"0"}},/positive/],[{...change,confirmation:{...approval,date:"2026-12-18"}},/confirmation date/]]){
  assert.throws(()=>updateWork(withWork,0,"change",bad,"bad-change",day),error);
 }
 assert.throws(()=>updateWork(amended,0,"change",change,"stale-change",day),/another tab/);
 assert.throws(()=>updateWork(amended,1,"change",{...change,number:"co-1-qa"},"repeat-change",day),/identity/);
});

test("a validated backup preserves both industry snapshots; editing industry-only scope or routing during restore is rejected",()=>{
 const {invoice,workOrder}=convertWork(completed,2,"qa-invoice",day),done={...completed,workOrder};
 const restored=parseDocumentBackup(makeDocumentBackup([done,invoice],[],day),day);
 assert.deepEqual(restored.documents,[done,invoice]);assert.deepEqual(restored.invoices,[]);
 assert.throws(()=>makeDocumentBackup([done],[],day),/Missing work invoice/);
 // Altered scope is not part of Quick Create's generic projection; the industry fingerprint must still catch it.
 for(const data of [{...invoice.industryInput,scope:"Tampered scope"},{...invoice.industryInput,fields:{...invoice.industryInput.fields,waste:"10",area:"1500"}},{...invoice.industryInput,path:"/invoice/contractor/",fields:{},lines:[{category:"labor",description:"Other",quantity:"1",price:"100",taxRate:"0"}]}]){
  const invalid=canonicalIndustry(data);
  assert.throws(()=>makeDocumentBackup([done,{...invoice,industryInput:invalid.input,document:invalid.projection}],[],day),/differs from|do not match/);
 }
});

for(const r of industryRoutes.filter(x=>x.kind==="quote")){
 const [category]=profiles[r.industry].charges[0];
 test(r.path+" creates only a same-profile work invoice, keeping quote and change charges",()=>{
  const q=accept(newIndustry({...base,path:r.path,fields:{},discount:"0",lines:[{category,description:"Base work",quantity:"1",price:"10",taxRate:"0"}]},"profile-quote"));
  assert.equal(industryInvoiceTarget(q).industry,r.industry);
  const startRecord={...q,workOrder:startWorkOrder(q,start,"profile-work",day)};
  const revised={...startRecord,workOrder:updateWork(startRecord,0,"change",{...change,category,line:{...change.line,quantity:"1",price:"1",taxRate:"0"}},"profile-change",day)};
  const end={...revised,workOrder:updateWork(revised,1,"complete",{confirmation:approval},"unused",day)};
  const result=convertWork(end,2,"profile-invoice",day);
  assert.equal(result.invoice.industryInput.path,"/invoice/"+r.industry+"/");
  assert.equal(calculate(result.invoice.document).total,"11.00");
 });
}

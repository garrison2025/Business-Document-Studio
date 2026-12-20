import test from "node:test";import assert from "node:assert/strict";
import {v14IndustrySamples} from "../src/config/v14-industry-content.mjs";
import {industryContentDocument} from "../src/config/industry-content.mjs";
import {compileIndustry,industryRows} from "../src/core/industry.mjs";
import {newIndustry,reviseIndustry,deriveIndustry} from "../src/core/industry-workflow.mjs";
import {recordDeposit,depositEvent,depositRows} from "../src/core/advance-payment.mjs";
import {prepareIssue} from "../src/core/documents.mjs";
import {createTrackedInvoice,addTrackedEvent} from "../src/core/tracker.mjs";
import {projectLedger} from "../src/core/ledger.mjs";
import {makeDocumentBackup,parseDocumentBackup} from "../src/core/document-backup.mjs";
const day="2026-12-19";
const input=(slug)=>{const path="/invoice/"+slug+"/",s=v14IndustrySamples[path];return {path,number:"QA-V14-"+slug,business:"Synthetic Company",customer:"Synthetic Client",date:day,target:"2026-12-31",currency:"USD",fields:s.fields,scope:s.scope,notes:"",mode:"items",discount:"0",inclusive:false,lines:s.lines,progress:{},progressTax:"0"}};
const cases=[["staffing-agency","500.00"],["property-management","490.00"],["bookkeeper","370.00"],["law-firm","430.00"],["commercial-invoice","225.00"],["veterinarian","140.00"],["computer-repair","195.00"],["event-planner","500.00"],["pressure-washing","200.00"],["interior-design","800.00"]];
for(const [i,[slug,total]] of cases.entries()){
 test("R"+(71+i)+" "+slug+" calculation, structured rows, and backup",()=>{
  const d=input(slug),c=compileIndustry(d),rows=industryRows(c);
  assert.equal(c.totals.total,total);assert.deepEqual(rows.totals.at(-1),["Total","USD "+total]);
  const r=newIndustry(d,"qa-"+slug),roundtrip=parseDocumentBackup(makeDocumentBackup([r],[],day),day).documents[0];
  assert.deepEqual(roundtrip.industryInput.fields,r.industryInput.fields);
  assert.equal(compileIndustry(roundtrip.industryInput).totals.total,total);
  assert.deepEqual(industryContentDocument(d.path,true).totals.at(-1),["Total","USD "+total]);
  const blank=industryContentDocument(d.path,false);assert.ok(blank.rows.slice(1).every(r=>r[1]===""));assert.ok(blank.items.slice(1).every(r=>r.every(v=>v==="")));
 });
}
test("R75 validates shipment weight and package quantities without guessing classifications",()=>{
 const d=input("commercial-invoice");
 assert.throws(()=>compileIndustry({...d,fields:{...d.fields,netWeight:"13"}}),/Net weight/);
 assert.throws(()=>compileIndustry({...d,fields:{...d.fields,weightUnit:""}}),/kg or lb/);
 assert.throws(()=>compileIndustry({...d,fields:{...d.fields,packages:"1.5"}}),/whole number/);
 const c=compileIndustry(d);assert.equal(c.fields.hs,d.fields.hs);assert.equal(c.fields.origin,d.fields.origin);assert.equal(c.fields.incoterms,d.fields.incoterms);
});
test("R78 confirmed deposit counts once, survives backup and never changes gross",()=>{
 const d=input("event-planner"),r=newIndustry(d,"event-d1");
 const details={date:"2026-12-18",amount:"150",method:"Bank transfer",reference:"QA-DEP-R78",confirmed:true};
 assert.throws(()=>recordDeposit(r,0,{...details,confirmed:false},"bad",day));
 const paid=recordDeposit(r,0,details,"dep-r78",day);
 assert.throws(()=>recordDeposit(paid,1,details,"second",day));
 assert.throws(()=>reviseIndustry(paid,1,{...d,customer:"Other customer"}));
 assert.equal(deriveIndustry(paid,"copy","event-copy",day).advancePayment,undefined);
 const tracker={...createTrackedInvoice(prepareIssue(paid,1,paid.document),"event-i1",day),sourceDocumentId:paid.id,sourceRoot:paid.rootId};
 assert.equal(tracker.total,"500.00");
 const event=depositEvent(paid,day);
 const tracked=addTrackedEvent(tracker,event,day,{allowAdvance:true});
 assert.equal(projectLedger(tracked,tracked.events,day).due,"350.00");
 assert.throws(()=>addTrackedEvent(tracked,{...event,id:"second"},day,{allowAdvance:true}));
 assert.ok(depositRows(paid,tracker.total).some(x=>x[1]==="USD 350.00"));
 const issued={...paid,status:"issued",revision:2,trackerId:"event-i1",history:[]};
 assert.equal(parseDocumentBackup(makeDocumentBackup([issued],[tracked],day),day).documents[0].advancePayment.id,event.id);
 assert.throws(()=>makeDocumentBackup([issued],[tracker],day));
});
import {readFileSync} from "node:fs";
import {approvedScope,v14Additions} from "../src/config/v14-scope.mjs";
test("V14 scope audit includes all 84 routes and rejects unapproved routes",()=>{
 const routes=JSON.parse(readFileSync(new URL("../src/config/routes.json",import.meta.url),"utf8"));
 const scope=approvedScope(routes);assert.equal(scope.length,84);
 assert.deepEqual(scope.filter(x=>!routes.some(r=>r.id===x.id)).map(x=>x.id),[]);
 assert.equal(v14Additions.length,14);
 assert.throws(()=>approvedScope([...routes,{id:"P85",path:"/unapproved/"}]));
 assert.throws(()=>approvedScope(routes.map(r=>r.id==="P71"?{...r,path:"/renamed/"}:r)));
});

test("R75 mixed goods preserve text codes, item references and original amounts through backup and exports",async()=>{
 const {structuredDocx,structuredXlsx}=await import("../src/preview/structured-export.mjs");
 const d=input("commercial-invoice");
 d.fields={...d.fields,origin:"",hs:""};
 const [goods,freight]=d.lines;
 d.lines=[{...goods,description:"First item",quantity:"6",goodsOrigin:"Origin A",goodsHS:"0012.34"},freight,{...goods,description:"Other item",quantity:"4",goodsOrigin:"Origin B",goodsHS:"000099"}];
 const r=newIndustry(d,"mixed-shipment"),copy=parseDocumentBackup(makeDocumentBackup([r],[],day),day).documents[0];
 assert.deepEqual(copy.industryInput,r.industryInput);
 const out=industryRows(compileIndustry(copy.industryInput));
 assert.deepEqual(out.totals.at(-1),["Total","USD 225.00"]);
 assert.equal(out.items[3][0],"3. Other item");
 assert.ok(!out.rows.some(row=>row[0].startsWith("Item 2 ")));
 for(const bytes of [structuredDocx(out),structuredXlsx(out)]){
  for(const value of ["Item 1 origin","Origin A","0012.34","Item 3 HS code","000099","Origin B","225.00"])assert.ok(Buffer.from(bytes).includes(value),value);
 }
 assert.throws(()=>newIndustry({...d,lines:[{...freight,goodsHS:"123"}]},"invalid"),/goods/);
});

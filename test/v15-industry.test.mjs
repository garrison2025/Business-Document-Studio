import test from "node:test";
import assert from "node:assert/strict";
import {priorityDocument} from "../src/config/priority-content.mjs";
import {structuredDocx,structuredXlsx} from "../src/preview/structured-export.mjs";
import {compileIndustry} from "../src/core/industry.mjs";
import {newIndustry} from "../src/core/industry-workflow.mjs";
import {recordDeposit,depositRows,depositEvent} from "../src/core/advance-payment.mjs";
import {prepareIssue} from "../src/core/documents.mjs";
import {createTrackedInvoice,addTrackedEvent} from "../src/core/tracker.mjs";
import {projectLedger} from "../src/core/ledger.mjs";
import {makeDocumentBackup,parseDocumentBackup} from "../src/core/document-backup.mjs";

const cases=[
 ["staffing-agency",500,"PO-42","W17 regular shift","W23 regular shift"],
 ["property-management",490,"BLD-4 / 2B","Replacement hardware R-31"],
 ["bookkeeper",370,"2026-11-30","October uncategorized entries"],
 ["law-firm",430,"M-108","Copy service RC-15"],
 ["commercial-invoice",225,"0901.21","FCA Example Depot","Canada"],
 ["veterinarian",140,"PET-42","Care supplies PK-2"],
 ["computer-repair",195,"PC-12","See signed parts terms T-84"],
 ["event-planner",500,"2026-11-28","Projector hire AV-17"],
 ["pressure-washing",200,"Example courtyard","sq ft","Surface cleaner rental"],
 ["interior-design",800,"Reading room","Sample boards SW-9"]
];
for(const [slug,total,...terms] of cases)test(slug+" preserves billing detail in both Office files",()=>{
 const path="/invoice/"+slug+"/",doc=priorityDocument(path,true);
 assert.deepEqual(doc.totals.at(-1),["Total","USD "+total+".00"]);
 for(const encode of [structuredDocx,structuredXlsx]){
  const bytes=Buffer.from(encode(doc));
  for(const t of [...terms,total+".00"])assert.ok(bytes.includes(Buffer.from(t)),t);
  assert.ok(!Buffer.from(encode(priorityDocument(path,false))).includes(Buffer.from(terms[0])));
 }
});

const day="2026-12-15";
const line=(category,price)=>({category,description:category,quantity:"1",price,taxRate:"0"});
const input={path:"/invoice/event-planner/",number:"EV-9",date:day,target:day,business:"Planner",customer:"Client",currency:"USD",fields:{event:day},scope:"Planning",mode:"items",discount:"0",inclusive:false,progress:{},progressTax:"0",notes:"",lines:[line("planning","400"),line("vendor","100")]};
test("R78 restored event invoice applies one confirmed deposit without reducing gross",()=>{
 const details={date:day,amount:"150",method:"Transfer",reference:"DEP-7",confirmed:true};
 const draft=newIndustry(input,"draft1");
 assert.throws(()=>recordDeposit(draft,0,{...details,confirmed:false},"dep",day));
 const paid=recordDeposit(draft,0,details,"dep",day);
 const [saved]=parseDocumentBackup(makeDocumentBackup([paid],[],day),day).documents;
 assert.throws(()=>recordDeposit(saved,1,details,"dep2",day));
 const tracker={...createTrackedInvoice(prepareIssue(saved,1,saved.document),"i1",day),sourceDocumentId:saved.id,sourceRoot:saved.rootId};
 const event=depositEvent(saved,day),tracked=addTrackedEvent(tracker,event,day,{allowAdvance:true});
 assert.equal(tracker.total,"500.00");
 assert.equal(projectLedger(tracked,tracked.events,day).due,"350.00");
 assert.ok(depositRows(saved,tracker.total).some(x=>x[1]==="USD 350.00"));
 assert.throws(()=>addTrackedEvent(tracked,{...event,id:"dup"},day,{allowAdvance:true}));
});
test("commercial shipment checks package counts and compares exact weights",()=>{
 const build=fields=>compileIndustry({...input,path:"/invoice/commercial-invoice/",fields,lines:[line("goods","20")]});
 for(const packages of ["0","2.5"])assert.throws(()=>build({packages}),/Package count/);
 assert.throws(()=>build({net:"10.000001",gross:"10"}),/Gross weight/);
 assert.equal(build({packages:"2",net:"10",gross:"11",hs:"0012.00"}).fields.hs,"0012.00");
});

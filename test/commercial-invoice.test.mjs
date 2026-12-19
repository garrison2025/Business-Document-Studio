import assert from "node:assert/strict";
import test from "node:test";
import {compileIndustry,industryRows} from "../src/core/industry.mjs";
import {canonicalIndustry,newIndustry,reviseIndustry} from "../src/core/industry-workflow.mjs";
import {makeDocumentBackup,parseDocumentBackup} from "../src/core/document-backup.mjs";
import {commercialInvoiceBlank} from "../src/public/commercial-invoice-page.mjs";
import {commercialInvoiceExample,commercialInvoiceRoute,commercialInvoiceText} from "../src/core/commercial-invoice.mjs";
const fresh=()=>({...commercialInvoiceExample(),progressTax:"0"});

test("R75 preserves exact entered HS, origin, Incoterms, package count and weight, without freight commodity metadata",()=>{
 const input=fresh(),compiled=compileIndustry(input),d=industryRows(compiled);
 assert.equal(commercialInvoiceRoute.path,"/invoice/commercial-invoice/");
 assert.equal(compiled.totals.tax,"0.00");
 assert.equal(compiled.totals.total,"225.00");
 assert.equal(compiled.status,"draft");
 assert.deepEqual(compiled.lines.map(l=>[l.category,l.gross]),[["goods","200.00"],["freight","25.00"]]);
 assert.deepEqual(d.items.slice(1).map(r=>r.slice(1,6)),[["Example Origin","0000.00","10","20.00","200.00"],["","","1","25.00","25.00"]]);
 const rows=Object.fromEntries(d.rows);
 assert.equal(rows["Total net weight (kg, optional)"],"8.50");
 assert.equal(rows["Total gross weight (kg, optional)"],"10.00");
 assert.equal(rows["Number of packages (optional)"],"2");
 assert.equal(rows["Agreed Incoterms text"],input.fields.incoterms);
 assert.match(d.notice,/No customs filing/);
 assert.equal(industryRows(compileIndustry({...input,lines:[input.lines[0],{...input.lines[1],description:"Freight QA-75"}]})).items[2][0],"Freight QA-75");
 const blank=commercialInvoiceBlank();
 assert.ok(blank.rows.slice(1).every(([,v])=>v===""));
 assert.ok(blank.items.slice(1).flat().every(v=>v===""));
 assert.ok(blank.totals.every(([,v])=>v===""));
});
test("P75 keeps different per-item metadata, literal Unicode/text, leading zeros and historical revisions",()=>{
 const d=fresh();
 const fields={...d.fields,incoterms:"FCA  Dépôt 17, Incoterms 2020"};
 const lines=[{...d.lines[0],hsCode:"0012.34 56",origin:"Synthetic Origin-A"},{...d.lines[0],quantity:"4",hsCode:"000009871",origin:"Synthetic Origin-B"},d.lines[1]];
 const value={...d,fields,lines},original=newIndustry(value,"QA-P75");
 const changed=reviseIndustry(original,0,{...value,lines:[{...lines[0],hsCode:"0012.34-56"},lines[1],lines[2]]});
 const r=parseDocumentBackup(makeDocumentBackup([changed],[],d.date),d.date).documents[0];
 assert.equal(r.industryInput.fields.incoterms,"FCA  Dépôt 17, Incoterms 2020");
 assert.deepEqual(r.industryHistory[0].input.lines.slice(0,2).map(o=>[o.hsCode,o.origin]),[["0012.34 56","Synthetic Origin-A"],["000009871","Synthetic Origin-B"]]);
 assert.deepEqual(canonicalIndustry(r.industryInput).compiled.lines.map(l=>l.hsCode),["0012.34-56","000009871",undefined]);
 assert.equal(r.status,"draft");
});
test("P75 rejects impossible shipment dimensions and category misuse but does not infer missing customs information",()=>{
 const d=fresh();
 for(const fields of [{grossKg:""},{netKg:"12.30"},{netKg:"-1"},{packageCount:"0"},{packageCount:"1.5"}]){
  assert.throws(()=>compileIndustry({...d,fields:{...d.fields,...fields}}));
 }
 assert.throws(()=>compileIndustry({...d,lines:[d.lines[1]]}),/goods line/);
 assert.throws(()=>compileIndustry({...d,lines:[d.lines[0],{...d.lines[1],quantity:"2"}]}),/as one charge/);
 assert.throws(()=>canonicalIndustry({...d,lines:[d.lines[0],{...d.lines[1],hsCode:"0000.00"}]}),/not freight/);
 assert.throws(()=>commercialInvoiceText("out\nside",100,"label"),/one line/);
 const nonDerivative=compileIndustry({...d,fields:{shipmentRef:"REF-00"},lines:[{...d.lines[0],origin:"",hsCode:""},d.lines[1]],payments:[{amount:"225"}],customsApproved:true});
 assert.equal(nonDerivative.lines[0].origin,"");
 assert.equal(nonDerivative.lines[0].hsCode,"");
 assert.equal(nonDerivative.fields.incoterms,"");
 assert.equal(nonDerivative.status,"draft");
 assert.equal(Object.hasOwn(nonDerivative,"customsApproved"),false);
});

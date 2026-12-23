import test from "node:test";
import assert from "node:assert/strict";
import {example,empty,calculate,documentData} from "../src/preview/bol-data.mjs";
import {file,previewSvg} from "../src/preview/bol-files.mjs";
const [first,last]=example.cargoLines;
test("R84: shipment terms stay independent from payments",()=>{
 const r=calculate({...example,paid:900,invoiceId:"ignored"});
 assert.deepEqual(r.data,example);
 assert.deepEqual(r.groups,[["Box","7"]]);
 assert.deepEqual(r.totals,[["lb","290"]]);
 assert.deepEqual(r.amounts,["200","90"]);
 assert.match(previewSvg(example),/290/);
 for(const fmt of ["pdf","docx","xlsx"]){
  const b=Buffer.from(file(example,fmt,"sample"));
  for(const word of ["EXAMPLE-007","Prepaid","290","FICTIONAL EXAMPLE"])assert.ok(b.includes(word),fmt+" "+word);
  const blank=Buffer.from(file(example,fmt,"blank"));
  assert.ok(!blank.includes("EXAMPLE-007"));
  if(fmt==="xlsx"){assert.ok(b.includes("SUMIF("));assert.ok(blank.includes("CHECK INPUT"))}
 }
});
test("grouped units, single line weights and decimal precision",()=>{
 const d=calculate({...example,cargoLines:[{...first,weight:"0.123"},{...last,basis:"Line total",weight:"1.238"},{...last,pack:"Pallet",unit:"kg",weight:"25.085"}]});
 assert.deepEqual(d.totals,[["lb","1.73"],["kg","75.255"]]);
 assert.deepEqual(d.groups,[["Box","7"],["Pallet","3"]]);
 assert.deepEqual(d.amounts,["0.492","1.238","75.255"]);
});
test("incomplete drafts stay editable, invalid freight cannot be exported",()=>{
 assert.deepEqual(calculate(empty(),true).data,empty());
 for(const change of [{date:"2026-02-29"},{number:" "},{carrier:""},{received:"2026-10-01"},{freight:"Paid"},{cargoLines:[]},{cargoLines:Array(101).fill(first)}])assert.throws(()=>documentData({...example,...change}));
 for(const change of [{weight:"-1"},{weight:"0.0001"},{weight:"NaN"},{count:"2.3"},{count:"0"},{count:"100000"},{basis:"Both"},{pack:"Unknown"},{unit:"ton"}])assert.throws(()=>calculate({...example,cargoLines:[{...first,...change}]}));
});
test("long lists paginate with repeated headings, arbitrary text stays inert in workbooks",()=>{
 const d={...example,cargoLines:Array.from({length:100},(_,i)=>({...first,description:"=A1+"+i+" "+("Long words ".repeat(9))}))};
 const pdf=Buffer.from(file(d,"pdf")).toString("latin1");
 const pages=pdf.match(/\/Type \/Page /g).length;
 assert.ok(pages>1);
 assert.equal((pdf.match(/GOODS \/ REF/g)||[]).length,pages);
 assert.ok(pdf.includes("=A1+99"));
 const sheet=Buffer.from(file(d,"xlsx")).toString();
 assert.ok(sheet.includes(">=A1+99 "));
 assert.ok(!sheet.includes("<f>=A1"));
});

import test from "node:test";
import assert from "node:assert/strict";
import {bolExample,calculateBol,normalizeBol,bolDocument} from "../src/core/bill-of-lading.mjs";
test("R84 independently specified shipment: 7 boxes and 290 lb; no money keys",()=>{
 const d=bolExample(),r=calculateBol(d);
 assert.deepEqual(r.packageTotals,[{packaging:"box",count:"7"}]);
 assert.deepEqual(r.weightTotals,[{unit:"lb",weight:"290"}]);
 assert.deepEqual(r.lines.map(x=>x.lineWeight),["200","90"]);
 assert.equal(r.doc.freightTerms,"prepaid");
 assert.equal(Object.hasOwn(r.doc,"payment"),false);
 assert.equal(Object.hasOwn(r.doc,"amount"),false);
 assert.match(bolDocument(d).notice,/not proof of payment/);
});
test("mixed packaging, units, and weight modes do not silently merge or double multiply",()=>{
 const d=bolExample();d.cargoLines[1]={...d.cargoLines[1],packaging:"pallet",weight:"12.345",weightUnit:"kg",weightMode:"line-total"};
 const r=calculateBol(d);
 assert.deepEqual(r.packageTotals,[{packaging:"box",count:"4"},{packaging:"pallet",count:"3"}]);
 assert.deepEqual(r.weightTotals,[{unit:"lb",weight:"200"},{unit:"kg",weight:"12.345"}]);
 assert.equal(r.mixedWeightUnits,true);
 assert.equal(r.lines[1].lineWeight,"12.345");
});
test("exact arithmetic with decimal weight and large whole quantities",()=>{
 const d=bolExample();d.cargoLines=[{...d.cargoLines[0],quantity:"999999",weight:"9999999.999"}]; 
 assert.equal(calculateBol(d).lines[0].lineWeight,"9999989999000.001");
});
test("invalid cargo and invalid dates are blocked before document creation",()=>{
 for(const [key,value] of [["quantity","0"],["quantity","1.5"],["quantity","-1"],["quantity","1e3"],["weight","0"],["weight","NaN"],["weight","0.0001"],["weight","-2"],["weightUnit","oz"],["weightMode","both"],["packaging","other"],["description",""]]){
  const d=bolExample();d.cargoLines[0][key]=value;assert.throws(()=>bolDocument(d),/cargoLines/);
 }
 const d=bolExample();d.date="2026-02-30";assert.throws(()=>normalizeBol(d),/invalid date/);
});
test("normalized snapshots are independent and ignore financial fields",()=>{
 const d=bolExample();d.amount=500;d.cargoLines[0].price="20";const n=normalizeBol(d);d.shipperSnapshot.name="Changed";
 assert.equal(n.shipperSnapshot.name,"Example Supply");assert.equal(n.amount,undefined);assert.equal(n.cargoLines[0].price,undefined);
});

import {bolPdf,bolDocx,bolXlsx} from "../src/preview/bol-export.mjs";
import {crc32} from "../src/preview/exports.mjs";
function inspectZip(bytes){
 const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),parts={},decoder=new TextDecoder();let p=0;
 while(view.getUint32(p,true)===0x04034b50){
  const size=view.getUint32(p+18,true),n=view.getUint16(p+26,true),extra=view.getUint16(p+28,true),start=p+30+n+extra;
  const data=bytes.slice(start,start+size),name=decoder.decode(bytes.slice(p+30,p+30+n));assert.equal(crc32(data),view.getUint32(p+14,true));parts[name]=decoder.decode(data);p=start+size;
 }return parts;
}
test("R84 PDF, DOCX and XLSX output use actual files and consistent calculated values",()=>{
 const d=bolExample(),pdf=new TextDecoder("latin1").decode(bolPdf(d)),word=inspectZip(bolDocx(d))["word/document.xml"],sheet=inspectZip(bolXlsx(d))["xl/worksheets/sheet1.xml"];
 assert.match(pdf,/^%PDF-1\.4/);assert.ok(pdf.includes("Weight total \\(lb\\): 290"));assert.match(pdf,/\/MediaBox \[0 0 612 792\]/);
 assert.ok(word.includes("290"));assert.match(word,/<w:tblHeader\/>/);
 assert.match(sheet,/<f>ROUND\(IF\(/);assert.match(sheet,/SUMPRODUCT\(--EXACT/);assert.match(sheet,/<v>290<\/v>/);
});
test("spreadsheet formula-looking user text is literal; custom package labels do not collide",()=>{
 const d=bolExample();d.cargoLines[0].description="=1+2";d.cargoLines[1].packaging="other";d.cargoLines[1].customPackaging="box";
 const sheet=inspectZip(bolXlsx(d))["xl/worksheets/sheet1.xml"];
 assert.match(sheet,/<t xml:space="preserve">=1\+2<\/t>/);
 assert.match(sheet,/>other: box<\/t>/);assert.equal(calculateBol(d).packageTotals.length,2);
});
test("long documents paginate, invalid inputs never produce exports, Excel precision is guarded",()=>{
 const d=bolExample();d.cargoLines=Array.from({length:80},(_,i)=>({...d.cargoLines[i%2],description:"Cargo row "+(i+1)}));
 const text=new TextDecoder("latin1").decode(bolPdf(d));assert.match(text,/Cargo row 80/);assert.match(text,/\/Count [2-9]/);
 d.cargoLines[0].weight="0";for(const fn of [bolPdf,bolDocx,bolXlsx])assert.throws(()=>fn(d),/weight/);
 d.cargoLines=[{...bolExample().cargoLines[0],quantity:"999999",weight:"9999999.999"}];assert.throws(()=>bolXlsx(d),/precise spreadsheet range/);
});

import {blankBolDocument,blankBolXlsx,publicBolExample} from "../src/preview/bol-export.mjs";
import {makeStructuredBlankPdf} from "../src/preview/structured-pdf.mjs";
import {structuredDocx} from "../src/preview/structured-export.mjs";
test("P84 direct blank files are unfilled, printable and use real freight formulas",()=>{
 const blank=blankBolDocument();
 assert.ok(blank.rows.slice(1).every(x=>x[1]===""));
 const pdf=new TextDecoder("latin1").decode(makeStructuredBlankPdf(blank,{compactFields:true,caption:"BLANK PRINTABLE TEMPLATE - ROAD FREIGHT",footer:blank.notice})),word=inspectZip(structuredDocx(blank))["word/document.xml"],sheet=inspectZip(blankBolXlsx())["xl/worksheets/sheet1.xml"];
 assert.match(pdf,/BLANK PRINTABLE TEMPLATE - ROAD FREIGHT/);assert.match(pdf,/\/MediaBox \[0 0 612 792\]/);
 assert.match(word,/Shipper signature/);assert.equal((sheet.match(/<f>/g)||[]).length,17);
 assert.match(sheet,/COUNTIF/);assert.match(sheet,/SUMPRODUCT/);assert.match(sheet,/line-total/);
 for(const v of [pdf,word,sheet])assert.doesNotMatch(v,/DEMO-BOL-084|Example Supply/);
});
test("all directly downloaded examples are marked fictional within the document",()=>{
 const d=publicBolExample();
 const pdf=new TextDecoder("latin1").decode(bolPdf(d)),word=inspectZip(bolDocx(d))["word/document.xml"],sheet=inspectZip(bolXlsx(d))["xl/worksheets/sheet1.xml"];
 for(const v of [pdf,word,sheet])assert.match(v,/FICTIONAL EXAMPLE - NOT FOR SHIPMENT/);
});

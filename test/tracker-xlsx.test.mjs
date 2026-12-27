import test from "node:test";import assert from "node:assert/strict";
import {makeTrackerXlsx,trackerFormulas} from "../src/preview/tracker-xlsx.mjs";
test("blank tracker contains 100 rows, formulas, fixed USD and no sample records",()=>{const b=Buffer.from(makeTrackerXlsx());assert.equal(b.readUInt32LE(0),0x04034b50);const s=b.toString();assert.match(s,/A6:O106/);assert.match(s,/r="N106"/);assert.doesNotMatch(s,/EXAMPLE-001/);assert.ok(s.includes("SUMPRODUCT"));assert.ok(s.includes("fullCalcOnLoad"));assert.ok(s.includes("CHECK INPUT"));assert.ok(s.includes("TODAY()"));});
test("row formulas compute cents, separate overpayment, reject invalid input, and avoid cross-row references",()=>{for(const i of [7,106]){const f=trackerFormulas(i);assert.ok(f.K.includes("ROUND(G"+i+"*100,0)"));assert.ok(f.K.includes("ROUND(J"+i+"*100,0)"));assert.ok(f.L.includes("MAX(0,"));assert.ok(f.M.includes("MAX(0,-"));assert.ok(f.N.includes("SUMPRODUCT"));assert.ok(f.N.includes("CHECK INPUT"));assert.ok(f.N.includes("D"+i+"<$B$3"));assert.ok(f.N.includes("OVERPAID"));assert.ok(f.N.includes("OVERDUE"));assert.ok(!f.N.includes("L"+i+","));}});

test("tracker rejects impossible Excel dates and sub-cent amounts before summarizing",()=>{
 const workbook=Buffer.from(makeTrackerXlsx()).toString();
 for(const i of [7,106]){
  const {N}=trackerFormulas(i);
  for(const ref of ["$B$3","C"+i,"D"+i]){
   for(const condition of ["<1",">2958465","=60","<>INT("+ref+")"]){
    assert.ok(N.includes(ref+condition+","),ref+condition);
   }
  }
  for(const c of "EFGHIJ"){
   const ref=c+i;
   assert.ok(N.includes("N("+ref+")<>ROUND(N("+ref+"),2)"));
  }
 }
 for(const c of "LMK"){
  assert.ok(workbook.includes('IF(COUNTIF(N7:N106,&quot;CHECK INPUT&quot;)&gt;0,&quot;CHECK INPUT&quot;,SUM('+c+'7:'+c+'106))'));
 }
});

test("tracker prints the complete ledger across one page width with headings repeated",()=>{
 const xml=Buffer.from(makeTrackerXlsx()).toString();
 assert.ok(xml.includes('<pageSetUpPr fitToPage="1"/>'));
 assert.ok(xml.includes('orientation="landscape" fitToWidth="1" fitToHeight="2"'));
 assert.ok(xml.includes('_xlnm.Print_Titles')&&xml.includes('!$1:$6'));
 assert.ok(xml.includes('_xlnm.Print_Area')&&xml.includes('!$A$1:$O$106'));
 assert.ok(xml.includes('gridLines="1"'));
 assert.ok(xml.includes('wrapText="1"'));
});

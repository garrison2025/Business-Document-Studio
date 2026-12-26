import test from "node:test";import assert from "node:assert/strict";
import {pdfPaths,xlsxPaths} from "../src/config/format-demand.mjs";
import {priorityDocument} from "../src/config/priority-content.mjs";
import {makeStructuredBlankPdf} from "../src/preview/structured-pdf.mjs";
import {structuredXlsx} from "../src/preview/structured-export.mjs";
test("format demand files retain approved task-specific fields and blank data",()=>{assert.equal(pdfPaths.length,18);assert.ok(pdfPaths.includes("/invoice/hvac/"));assert.equal(xlsxPaths.length,4);for(const path of pdfPaths){const blank=priorityDocument(path);for(const paper of ["a4","letter"]){const b=Buffer.from(makeStructuredBlankPdf(blank,{paper}));assert.equal(b.subarray(0,8).toString(),"%PDF-1.4");assert.ok(b.includes(Buffer.from("/ToUnicode")));assert.ok(!b.includes(Buffer.from("/AcroForm")));assert.ok(!b.includes(Buffer.from("EXAMPLE-")));}assert.throws(()=>makeStructuredBlankPdf(priorityDocument(path,true)))}for(const path of xlsxPaths){const b=Buffer.from(structuredXlsx(priorityDocument(path)));assert.equal(b.readUInt32LE(0),0x04034b50);assert.ok(!b.includes(Buffer.from("EXAMPLE-")))}});
test("HVAC invoice compact blank has one page in both paper sizes",()=>{
 const blank=priorityDocument("/invoice/hvac/");
 for(const paper of ["a4","letter"]){
  const pdf=Buffer.from(makeStructuredBlankPdf(blank,{paper,compactFields:true})).toString("latin1");
  assert.match(pdf,/\/Type \/Pages \/Count 1\b/);
  assert.match(pdf,/\(Equipment serial \/ reference\)/);
  assert.match(pdf,/\(Total\)/);
  assert.match(pdf,/\(Notes \/ terms\)/);
 }
});
test("Industry printable forms fit both paper sizes with a complete summary",()=>{
 for(const path of pdfPaths.filter(path=>/^\/(invoice|estimate|quote)\//.test(path))){
  const blank=priorityDocument(path);
  for(const paper of ["a4","letter"]){
   const pdf=Buffer.from(makeStructuredBlankPdf(blank,{paper,compactFields:true,towingForm:path==="/invoice/towing/",compactFieldGap:path==="/invoice/towing/"?15:7})).toString("latin1");
   assert.match(pdf,/\/Type \/Pages \/Count 1\b/,path+paper);
   if(path==="/invoice/towing/"){
    const width=paper==="a4"?249.5:258;
    assert.equal(pdf.split(" "+width+" 20 re S").length-1,12);
   }
   for(const [key] of blank.totals)assert.ok(pdf.includes("("+key+")"),key);
  }
 }
});

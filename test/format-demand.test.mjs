import test from "node:test";import assert from "node:assert/strict";
import {pdfPaths,xlsxPaths} from "../src/config/format-demand.mjs";
import {priorityDocument} from "../src/config/priority-content.mjs";
import {makeStructuredBlankPdf} from "../src/preview/structured-pdf.mjs";
import {structuredXlsx} from "../src/preview/structured-export.mjs";
test("format demand files retain approved task-specific fields and blank data",()=>{assert.equal(pdfPaths.length,21);assert.ok(pdfPaths.includes("/invoice/hvac/"));assert.equal(xlsxPaths.length,6);for(const path of pdfPaths){const blank=priorityDocument(path);for(const paper of ["a4","letter"]){const b=Buffer.from(makeStructuredBlankPdf(blank,{paper}));assert.equal(b.subarray(0,8).toString(),"%PDF-1.4");assert.ok(b.includes(Buffer.from("/ToUnicode")));assert.ok(!b.includes(Buffer.from("/AcroForm")));assert.ok(!b.includes(Buffer.from("EXAMPLE-")));}assert.throws(()=>makeStructuredBlankPdf(priorityDocument(path,true)))}for(const path of xlsxPaths){const b=Buffer.from(structuredXlsx(priorityDocument(path)));assert.equal(b.readUInt32LE(0),0x04034b50);assert.ok(!b.includes(Buffer.from("EXAMPLE-")))}});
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

test("delivery note files include unsigned acknowledgment and no fabricated receipt",()=>{const blank=priorityDocument("/delivery-note/"),example=priorityDocument("/delivery-note/",true);for(const label of ["Receiver name (after delivery)","Receiver signature (after delivery)","Actual receipt date"]){assert.ok(blank.totals.some(r=>r[0]===label&&r[1]===""));assert.ok(example.totals.some(r=>r[0]===label&&r[1]==="____________________"));}for(const paper of ["a4","letter"]){const pdf=Buffer.from(makeStructuredBlankPdf(blank,{paper,compactFields:true,compactFieldGap:15,totalsGap:12})).toString("latin1");assert.match(pdf,/\/Type \/Pages \/Count 1\b/)}assert.match(Buffer.from(structuredXlsx(blank)).toString(),/Receiver signature/)});

test("cash receipt blank files have an explicit purpose and unsigned signature field",()=>{const d=priorityDocument("/cash-receipt/");assert.ok(d.rows.some(r=>r[0]==="Payment for"&&r[1]===""));assert.ok(d.rows.some(r=>r[0]==="Receiver signature (optional)"&&r[1]===""));for(const paper of ["a4","letter"]){const pdf=Buffer.from(makeStructuredBlankPdf(d,{paper,compactFields:true,compactFieldGap:15})).toString("latin1");assert.match(pdf,/\/Type \/Pages \/Count 1\b/)}});

test("sales receipt PDF and manual Excel preserve item and payment fields without fictional data",()=>{const d=priorityDocument("/sales-receipt/");assert.equal(d.items.length,6);assert.ok(d.totals.some(r=>r[0]==="Amount received"&&r[1]===""));for(const paper of ["a4","letter"]){const pdf=Buffer.from(makeStructuredBlankPdf(d,{paper,compactFields:true,compactFieldGap:15})).toString("latin1");assert.match(pdf,/\/Type \/Pages \/Count 1\b/);assert.match(pdf,/\(Amount received\)/);assert.match(pdf,/\(Unit price\)/);}assert.match(Buffer.from(structuredXlsx(d)).toString(),/Amount received/)});
test("rent receipt signature is optional and unsigned",()=>{const d=priorityDocument("/rent-receipt/"),e=priorityDocument("/rent-receipt/",true);assert.deepEqual(d.totals.find(r=>r[0].includes("signature")),["Landlord / agent signature (optional)",""]);assert.match(e.totals.find(r=>r[0].includes("signature"))[1],/^_+$/);for(const paper of ["a4","letter"]){const pdf=Buffer.from(makeStructuredBlankPdf(d,{paper})).toString("latin1");assert.match(pdf,/\/Type \/Pages \/Count 1\b/);assert.match(pdf,/Landlord \/ agent signature/);}});

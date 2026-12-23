import test from "node:test";
import assert from "node:assert/strict";
import {spanishInvoiceExample,changeInvoiceLanguage,invoiceSnapshot} from "../src/core/invoice-es.mjs";
import {newDocument,reviseDocument} from "../src/core/documents.mjs";
import {makeDocumentBackup,parseDocumentBackup} from "../src/core/document-backup.mjs";
import {makeDocx,makeXlsx,makeFormulaXlsx} from "../src/preview/es-exports.mjs";
import {crc32} from "../src/preview/exports.mjs";
import {makePdf} from "../src/preview/es-exports.mjs";
const d=spanishInvoiceExample(),s=invoiceSnapshot(d);
function zipParts(bytes){const p={},view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),dec=new TextDecoder();let i=0;while(view.getUint32(i,true)===0x04034b50){const size=view.getUint32(i+18,true),n=view.getUint16(i+26,true),extra=view.getUint16(i+28,true),pos=i+30+n+extra,data=bytes.slice(pos,pos+size);assert.equal(crc32(data),view.getUint32(i+14,true));p[dec.decode(bytes.slice(i+30,i+30+n))]=dec.decode(data);i=pos+size}return p}
test("R81 exact calculation and language switch retains document identity, accents and history",()=>{
 assert.equal(s.subtotal,"59.97");assert.equal(s.tax,"4.95");assert.equal(s.total,"64.92");
 const r=newDocument(d,"es-invoice"),e=reviseDocument(r,r.revision,changeInvoiceLanguage(d,"en-US"));
 assert.equal(e.id,r.id);assert.equal(e.document.number,r.document.number);assert.equal(e.document.customer,r.document.customer);assert.equal(e.document.language,"en-US");assert.equal(e.history[0].document.language,"es-US");assert.deepEqual(invoiceSnapshot(e.document),s);
 assert.deepEqual(parseDocumentBackup(makeDocumentBackup([e],[],"2026-12-20"),"2026-12-20").documents,[e]);
});
test("Spanish actual Word, snapshot and formula workbook translate document labels but not entered text",()=>{
 const word=zipParts(makeDocx(d,s))["word/document.xml"],xlsx=zipParts(makeXlsx(d,s))["xl/worksheets/sheet1.xml"],formula=zipParts(makeFormulaXlsx(d,s))["xl/worksheets/sheet1.xml"];
 for(const t of [word,xlsx,formula]){assert.match(t,/FACTURA/);assert.match(t,/Descripción/);assert.match(t,/Revisión y ajuste/);assert.match(t,/64\.92/);assert.doesNotMatch(t,/>Description<|>Unit price</)}
 assert.match(formula,/<f>/);assert.match(formula,/Verifique los importes/);
 const eng=zipParts(makeDocx(changeInvoiceLanguage(d,"en-US"),s))["word/document.xml"];assert.match(eng,/INVOICE/);assert.match(eng,/Revisión y ajuste/);
});
test("Spanish directly generated PDF is selectable Latin text, Letter and A4; invalid language blocked",()=>{
 for(const paper of ["letter","a4"]){const pdf=new TextDecoder("latin1").decode(makePdf(d,s,{paper}));assert.match(pdf,/FACTURA/);assert.match(pdf,/64\.92/);assert.match(pdf,/Revisi\\363n y ajuste/);assert.match(pdf,paper==="letter"?/\/MediaBox \[0 0 612 792\]/:/\/MediaBox \[0 0 595 842\]/)}
 assert.throws(()=>changeInvoiceLanguage(d,"fr-FR"),/Invalid document language/);
});

import {invoiceLanding,invoiceFiles,esPath} from "../src/public/invoice-es-landing.mjs";
test("P81 links exactly eight files with no sample details in reusable forms",()=>{
 const files=invoiceFiles(),html=invoiceLanding("",""),links=[...html.matchAll(/download href="([^"]+)"/g)].map(m=>m[1]);
 assert.equal(links.length,8);assert.deepEqual(links.sort(),Object.keys(files).map(f=>esPath+f).sort());
 for(const [name,data] of Object.entries(files)){
  const sample=name.startsWith("example");
  const text=name.endsWith("pdf")?new TextDecoder("latin1").decode(data):Object.values(zipParts(data)).join("");
  assert.match(text,/FACTURA/);assert.equal(text.includes("DEMO-ES-081"),sample);assert.equal(text.includes("64.92"),sample);
  if(name.endsWith("xlsx"))assert.match(text,/<f>/);
 }
});

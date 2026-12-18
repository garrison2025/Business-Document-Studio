import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {deflateSync} from "node:zlib";
import {makeDocumentBackup,parseDocumentBackup} from "../src/core/document-backup.mjs";
import {cleanDocument,newDocument} from "../src/core/documents.mjs";
import {templates} from "../src/core/templates.mjs";
import {stylesForDocument,documentStyle,makeInvoiceStyleCss,invoiceStyles} from "../src/core/invoice-styles.mjs";
import {makeDocx,makeXlsx,crc32} from "../src/preview/exports.mjs";
import {makePdf} from "../src/preview/pdf.mjs";
const d={kind:"invoice",style:"classic",number:"STYLE-QA-01",business:"Renée & García",customer:"Zurich Customer",issueDate:"2026-12-15",dueDate:"2027-01-14",currency:"USD",lines:[{description:"Services & matériel",quantity:"1",price:"93.50",taxRate:"0"}],discount:"0",shipping:"0",shippingRate:"0",inclusive:false,notes:"Valid document, synthetic test."};
const amounts={gross:["93.50"],subtotal:"93.50",tax:"0.00",total:"93.50"};
const expected=["classic","modern","minimal","corporate","elegant","professional","contractor","service","compact","letterhead","itemized","print-friendly"];
const hash=b=>createHash("sha256").update(b).digest("hex");
function chunk(name,data){const key=Buffer.from(name),part=Buffer.concat([key,data]),size=Buffer.alloc(4),checksum=Buffer.alloc(4);size.writeUInt32BE(data.length);checksum.writeUInt32BE(crc32(part));return Buffer.concat([size,part,checksum])}
const rgba=Buffer.from([184,45,23,255,236,224,202,200]),ihdr=Buffer.from([0,0,0,2,0,0,0,1,8,6,0,0,0]);
const logo=Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk("IHDR",ihdr),chunk("IDAT",deflateSync(Buffer.concat([Buffer.from([0]),rgba]))),chunk("IEND",Buffer.alloc(0))]).toString("base64");
function zipContent(bytes,name){
 const b=Buffer.from(bytes);let pos=0;
 while(b.readUInt32LE(pos)===0x04034b50){const size=b.readUInt32LE(pos+18),n=b.readUInt16LE(pos+26),begin=pos+30+n+b.readUInt16LE(pos+28),data=b.subarray(begin,begin+size);if(b.toString("utf8",pos+30,pos+30+n)===name){assert.equal(crc32(data),b.readUInt32LE(pos+14));return data}pos=begin+size}
 assert.fail("Missing ZIP member "+name);
}
function assertPdf(b,expectedPages=1){
 const s=Buffer.from(b).toString("latin1");
 assert.match(s,/%PDF-1\.4/);assert.ok(Number(s.match(/\/Type \/Pages \/Count (\d+)/)[1])>=expectedPages);
 const x=Number(s.match(/startxref\n(\d+)/)[1]);assert.equal(s.slice(x,x+4),"xref");
 for(const m of s.matchAll(/1 0 0 1 (\d+(?:\.\d+)?) (\d+(?:\.\d+)?) Tm/g))assert.ok(Number(m[1])>=45&&(Number(m[2])>=58||Number(m[2])===30),"text remains within page");
 return s;
}
test("existing registry, editable kind allowlist, selectors and generated CSS stay in sync",()=>{
 assert.deepEqual(templates.map(x=>x.id),expected);
 assert.deepEqual(invoiceStyles.map(x=>x.id),expected);
 assert.deepEqual(stylesForDocument("quote").map(x=>x.id),expected.slice(0,3));
 assert.deepEqual(stylesForDocument("estimate").map(x=>x.id),expected.slice(0,3));
 assert.throws(()=>cleanDocument({...d,kind:"quote",style:"contractor"}),/style/);
 assert.throws(()=>cleanDocument({...d,style:"unlisted"}),/style/);
 const css=makeInvoiceStyleCss();for(const style of expected.slice(3))assert.match(css,new RegExp('data-invoice-design="'+style+'"'));
});
test("all twelve produce genuine distinct Word and PDF invoice files; totals, logo, text and Excel data are preserved",()=>{
 const wordHashes=new Set(),pdfHashes=new Set();
 for(const id of expected){
  const doc=cleanDocument({...d,style:id,logo}),design=documentStyle(doc.kind,id),word=makeDocx(doc,amounts),pdf=makePdf(doc,amounts,{logoPixels:{width:2,height:1,rgba}});
  wordHashes.add(hash(word));pdfHashes.add(hash(pdf));
  const w=zipContent(word,"word/document.xml").toString("utf8");
  for(const s of ["Renée &amp; García","Services &amp; matériel","STYLE-QA-01","Currency: USD",">93.50<",">Total<","w:tblHeader",'"'+design.ink+'"','"'+design.fill+'"'])assert.ok(w.includes(s),id+" misses "+s);
  assert.deepEqual(zipContent(word,"word/media/logo.png"),Buffer.from(logo,"base64"));
  const p=assertPdf(pdf);assert.match(p,/STYLE-QA-01/);assert.match(p,/USD 93\.50/);assert.match(p,/\/Logo Do/);
  assert.deepEqual(makeXlsx(doc,amounts),makeXlsx({...doc,style:"classic"},amounts),id+" altered worksheet bytes");
  const cjk=zipContent(makeDocx({...doc,customer:"武汉客户 · 東京"},amounts),"word/document.xml").toString("utf8");
  assert.match(cjk,/武汉客户 · 東京/);
 }
 assert.equal(wordHashes.size,12);assert.equal(pdfHashes.size,12);
});
test("a long accented invoice with a logo renders on A4 and Letter; a new styled draft still backs up",()=>{
 const lines=Array.from({length:65},(_,i)=>({...d.lines[0],description:"Précision électrique – révision "+(i+1)+" "+"long description ".repeat(15)}));
 const invoice={...d,style:"letterhead",logo,lines},s={gross:lines.map(()=> "93.50"),subtotal:"6077.50",tax:"0.00",total:"6077.50"};
 for(const paper of ["a4","letter"]){
  const p=assertPdf(makePdf(invoice,s,{paper,logoPixels:{width:2,height:1,rgba}}),3);assert.match(p,/USD 6077\.50/);assert.match(p,/INVOICE - CONTINUED/);
  assert.equal([...p.matchAll(/\/Logo Do/g)].length,1);
 }
 // Existing direct PDF fallback for characters outside its font coverage is unchanged.
 assert.throws(()=>makePdf({...d,style:"corporate",customer:"中文"},amounts));
 const r=newDocument({...d,style:"itemized",logo},"n-1");
 const bytes=makeDocumentBackup([r],[],d.issueDate);
 assert.equal(parseDocumentBackup(bytes,d.issueDate).documents[0].document.style,"itemized");
});

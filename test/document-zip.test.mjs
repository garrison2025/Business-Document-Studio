import test from "node:test";
import assert from "node:assert/strict";
import {invoice} from "../src/core/calculations.mjs";
import {makeDocumentZip} from "../src/preview/document-zip.mjs";
import {makeDocx,makeXlsx,crc32} from "../src/preview/exports.mjs";
import {makePdf} from "../src/preview/pdf.mjs";
const date="2026-12-15",document={kind:"invoice",number:"../../synthetic",style:"classic",currency:"USD",business:"Test",customer:"Fixture",issueDate:date,dueDate:date,discount:"0",shipping:"0",shippingRate:"0",notes:"",inclusive:false,example:false,lines:[{description:"=2+2",quantity:"1",price:"15",taxRate:"0"}]};
const snapshot=invoice({...document,details:true});
test("bundle uses fixed safe entries, exact bytes and verified CRC",()=>{
 const archive=makeDocumentZip(document,snapshot),v=new DataView(archive.buffer),names=[],files=[];
 let off=0;
 while(v.getUint32(off,true)===0x04034b50){
  const length=v.getUint32(off+18,true),crc=v.getUint32(off+14,true),n=v.getUint16(off+26,true),e=v.getUint16(off+28,true),start=off+30+n+e;
  names.push(new TextDecoder().decode(archive.slice(off+30,off+30+n)));
  const file=archive.slice(start,start+length);assert.equal(crc32(file),crc);files.push(file);off=start+length;
 }
 assert.deepEqual(names,["document.docx","document.xlsx","document.pdf"]);
 assert.deepEqual(files,[makeDocx(document,snapshot),makeXlsx(document,snapshot),makePdf(document,snapshot)]);
 assert.equal(v.getUint32(off,true),0x02014b50);
 assert.throws(()=>makeDocumentZip({...document,example:true},snapshot),/Example/);
});

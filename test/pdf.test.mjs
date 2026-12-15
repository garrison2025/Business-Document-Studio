import test from "node:test";
import assert from "node:assert/strict";
import {makePdf} from "../src/preview/pdf.mjs";
function pdfCheck(bytes){
 const s=Array.from(bytes,n=>String.fromCharCode(n)).join("");
 const xref=Number(s.match(/startxref\n(\d+)\n%%EOF/)[1]);if(s.slice(xref,xref+4)!=="xref")throw Error("xref invalid");
 const x=s.slice(xref).split("\n"),n=Number(x[1].split(" ")[1]);
 for(let i=1;i<n;i++){const off=Number(x[i+2].slice(0,10));if(!s.slice(off).startsWith(i+" 0 obj\n"))throw Error("bad object offset");}
 for(const m of s.matchAll(/<< \/Length (\d+) >>\nstream\n([\s\S]*?)\nendstream/g))if(Number(m[1])!==m[2].length)throw Error("stream length");
 return {pages:Number(s.match(/\/Type \/Pages \/Count (\d+)/)[1]),text:s};
}
const d={"kind":"invoice","number":"INV-001","business":"A & B (Services)","customer":"Example Customer","issueDate":"2026-12-15","dueDate":"2027-01-14","currency":"USD","lines":[{"description":"Labor (test) \\\\ installation","quantity":"3","price":"19.99","taxRate":"8.25"}],"discount":"0","shipping":"0","shippingRate":"0","inclusive":false,"notes":"Test only"},s={"gross":["59.97"],"subtotal":"59.97","tax":"4.95","total":"64.92"};
test("PDF exact totals and valid object offsets",()=>{const p=pdfCheck(makePdf(d,s));assert.equal(p.pages,1);assert.match(p.text,/USD 64\.92/);assert.match(p.text,/Tax: 4\.95/);assert.ok(p.text.includes("A & B \\(Services\\)"));});
test("PDF multi-page long rows and notes",()=>{const doc={...d,lines:Array(90).fill({...d.lines[0],description:"Long description ".repeat(40)}),notes:"A".repeat(5000)};const p=pdfCheck(makePdf(doc,{...s,gross:Array(90).fill("59.97")}));assert.ok(p.pages>2);assert.ok(p.text.includes("USD 64.92"));assert.ok(p.text.includes("CONTINUED"));});
test("PDF A4 and unsupported character handling",()=>{assert.match(pdfCheck(makePdf(d,s,{paper:"a4"})).text,/MediaBox \[0 0 595 842\]/);assert.throws(()=>makePdf({...d,business:"中文"},s));assert.throws(()=>makePdf({...d,example:true},s));});

test("PDF paginates long party details and document identifiers without off-page text",()=>{
 const doc={...d,number:"LONG-ID-"+ "A".repeat(4000),business:"Business address ".repeat(350)+"BUSINESS-END",customer:"Customer address ".repeat(350)+"CUSTOMER-END",notes:"Final notes"};
 for(const paper of ["letter","a4"]){
  const p=pdfCheck(makePdf(doc,s,{paper}));
  assert.ok(p.pages>3);
  assert.ok(p.text.includes("BUSINESS-END"));
  assert.ok(p.text.includes("CUSTOMER-END"));
  assert.ok(p.text.includes("Document number: see first page"));
  assert.ok(p.text.includes("USD 64.92"));
  assert.ok(p.text.includes("Final notes"));
  let baselines=0;
  for(const m of p.text.matchAll(/1 0 0 1 (\d+(?:\.\d+)?) (\d+(?:\.\d+)?) Tm/g)){
   const y=Number(m[2]);assert.ok(y>=58||y===30,"text baseline outside safe page bounds: "+y);baselines++;
  }
  assert.ok(baselines>100);
 }
});
test("PDF does not strand the table heading after a long first-page header",()=>{
 const doc={...d,business:Array(37).fill("Business address").join("\n")};
 const p=pdfCheck(makePdf(doc,s));assert.ok(p.pages>=2);
 for(const m of p.text.matchAll(/1 0 0 1 (\d+(?:\.\d+)?) (\d+(?:\.\d+)?) Tm/g))
  assert.ok(Number(m[2])>=58||Number(m[2])===30);
 assert.ok(p.text.includes("ITEM / DESCRIPTION"));
});

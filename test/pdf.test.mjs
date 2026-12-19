import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {gzipSync} from "node:zlib";
import {makePdf,makeBlankInvoicePdf} from "../src/preview/pdf.mjs";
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
  for(const m of p.text.matchAll(/1 0 0 1 (-?\d+(?:\.\d+)?) (-?\d+(?:\.\d+)?) Tm/g)){
   const y=Number(m[2]);assert.ok(y>=58||y===30,"text baseline outside safe page bounds: "+y);baselines++;
  }
  assert.ok(baselines>100);
 }
});
test("PDF does not strand the table heading after a long first-page header",()=>{
 const doc={...d,business:Array(37).fill("Business address").join("\n")};
 const p=pdfCheck(makePdf(doc,s));assert.ok(p.pages>=2);
 for(const m of p.text.matchAll(/1 0 0 1 (-?\d+(?:\.\d+)?) (-?\d+(?:\.\d+)?) Tm/g))
  assert.ok(Number(m[2])>=58||Number(m[2])===30);
 assert.ok(p.text.includes("ITEM / DESCRIPTION"));
});

for(const [paper,W,H] of [["letter",612,792],["a4",595,842]])test("blank PDF "+paper+" has 37 unique printable fields with nonoverlapping in-page rectangles",()=>{
 const p=pdfCheck(makeBlankInvoicePdf({paper})),t=p.text;
 assert.equal(p.pages,1);assert.ok(t.includes("/MediaBox [0 0 "+W+" "+H+"]"));assert.match(t,/\/AcroForm \d+ 0 R/);
 const names=[...t.matchAll(/\/FT \/Tx \/T \(([^)]+)\)/g)].map(m=>m[1]);assert.equal(names.length,37);assert.equal(new Set(names).size,37);
 const boxes=[...t.matchAll(/\/Rect \[([^\]]+)\] \/P 5 0 R \/F 4/g)].map(m=>m[1].split(" ").map(Number));assert.equal(boxes.length,37);
 for(const [i,[x,y,x2,y2]] of boxes.entries()){
  assert.ok(x>=35&&y>=35&&x2<=W-35&&y2<=H-35&&x2>x&&y2>y);
  for(const [a,b,c,d] of boxes.slice(0,i))assert.ok(Math.min(x2,c)-Math.max(x,a)<.02||Math.min(y2,d)-Math.max(y,b)<.02,"overlapping form fields");
 }
 assert.equal((t.match(/\/V \(\) \/DV \(\)/g)||[]).length,37);assert.equal((t.match(/\/AP << \/N /g)||[]).length,37);
 assert.doesNotMatch(t,/\/JavaScript|\/SubmitForm|\/OpenAction|\/URI|\/AA\b|Example Customer/);
 const flat=pdfCheck(makeBlankInvoicePdf({paper,interactive:false}));assert.equal(flat.pages,1);assert.doesNotMatch(flat.text,/\/AcroForm|\/Widget|\/Annots/);assert.match(flat.text,/PRINTABLE TEMPLATE/);
});
test("blank PDF rejects invalid paper and nonboolean options",()=>{assert.throws(()=>makeBlankInvoicePdf({paper:"legal"}));assert.throws(()=>makeBlankInvoicePdf({interactive:1}))});

test("PDF embeds both font faces with Unicode extraction maps and escapes WinAnsi text",()=>{
 const p=pdfCheck(makePdf({...d,business:"Café Müller – € £",customer:"François / José",notes:"Smart “quotes” and naïve résumé"},s));
 assert.match(p.text,/\/BaseFont \/BDStudioMono-Regular/);assert.match(p.text,/\/BaseFont \/BDStudioMono-Bold/);
 assert.equal((p.text.match(/\/FontFile2 \d+ 0 R/g)||[]).length,2);
 assert.match(p.text,/<80> <20AC>/);assert.match(p.text,/<E9> <00E9>/);
 assert.ok(p.text.includes("Caf\\351 M\\374ller \\226 \\200 \\243"));
 assert.throws(()=>makePdf({...d,business:"Łódź 中文"},s),/Print \/ Save PDF/);
 const f=pdfCheck(makeBlankInvoicePdf({paper:"a4"}));assert.match(f.text,/\/AcroForm/);assert.equal((f.text.match(/\/FontFile2 \d+ 0 R/g)||[]).length,2);
});

test("eager PDF font asset stays below 50 KiB gzip", async ()=>{
 const asset=await readFile(new URL("../src/preview/pdf-font-data.mjs",import.meta.url));
 const gzipped=gzipSync(asset).length;
 assert.ok(gzipped<=50*1024,"PDF font data is "+gzipped+" bytes gzip");
});

test("Both embedded font subsets support every accepted WinAnsi character",()=>{
 const printable=Array.from({length:224},(_,i)=>i+32).filter(n=>![127,129,141,143,144,157].includes(n));
 const decoder=new TextDecoder("windows-1252");
 const byCharacter=printable.map(n=>decoder.decode(Uint8Array.of(n)));
 assert.equal(byCharacter.length,218);
 for(let offset=0;offset<byCharacter.length;offset+=32){
  const text=byCharacter.slice(offset,offset+32).join("");
  const p=pdfCheck(makePdf({...d,business:text,notes:text},s));
  for(let j=offset;j<Math.min(offset+32,byCharacter.length);j++){
   const h=n=>n.toString(16).toUpperCase().padStart(2,"0");
   assert.ok(p.text.includes("<"+h(printable[j])+"> <"+h(byCharacter[j].codePointAt(0)).padStart(4,"0")+">"));
  }
  assert.equal((p.text.match(/\/FontFile2 \d+ 0 R/g)||[]).length,2);
 }
 assert.throws(()=>makePdf({...d,business:"无法直接嵌入"},s),/Print \/ Save PDF/);
});

test("PDF includes optional party details and PO reference",()=>{
 const document={kind:"invoice",style:"classic",number:"QA-001",business:"Example Studio",customer:"Example Customer",businessAddress:"1 Test Street",customerAddress:"2 Test Avenue",businessContact:"example@example.invalid",purchaseOrderNumber:"00042",issueDate:"2026-12-01",dueDate:"2026-12-31",currency:"USD",lines:[{description:"Service",quantity:"1",price:"10",taxRate:"0"}],discount:"0",shipping:"0",shippingRate:"0",notes:""};
 const pdf=Buffer.from(makePdf(document,{gross:["10.00"],subtotal:"10.00",tax:"0.00",total:"10.00"})).toString("latin1");
 for(const value of ["1 Test Street","2 Test Avenue","example@example.invalid","00042"])assert.ok(pdf.includes(value),value);
});

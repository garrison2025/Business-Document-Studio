import test from "node:test";
import assert from "node:assert/strict";
import {utf8,crc32,makeDocx,makeXlsx,formulaCompatible,makeFormulaXlsx} from "../src/preview/exports.mjs";
function inspect(buf){let pos=0,entries={};const v=new DataView(buf.buffer);const ascii=b=>Array.from(b,n=>String.fromCharCode(n)).join("");while(v.getUint32(pos,true)===0x04034b50){let n=v.getUint16(pos+26,true),len=v.getUint32(pos+18,true),start=pos+30+n,name=ascii(buf.slice(pos+30,start)),data=buf.slice(start,start+len);if(crc32(data)!==v.getUint32(pos+14,true))throw Error("CRC mismatch");entries[name]=ascii(data);pos=start+len;}if(v.getUint32(pos,true)!==0x02014b50)throw Error("Central directory missing");return entries;}
const d={"kind":"invoice","number":"INV-1","business":"A & B","customer":"Example","issueDate":"2026-12-15","dueDate":"2027-01-14","currency":"USD","lines":[{"description":"=1+2 <test>","quantity":"3","price":"19.99","taxRate":"8.25"}],"discount":"0","shipping":"0","shippingRate":"0","inclusive":false,"notes":"sample"},s={"gross":["59.97"],"subtotal":"59.97","tax":"4.95","total":"64.92"};
test("UTF-8 encoding",()=>assert.deepEqual(utf8("A中😀"),new TextEncoder().encode("A中😀")));
test("Word OOXML package",()=>{const p=inspect(makeDocx(d,s));assert.ok(p["[Content_Types].xml"]);assert.match(p["word/document.xml"],/A &amp; B/);assert.match(p["word/document.xml"],/64\.92/);});
test("Excel OOXML snapshot and escaped text",()=>{const p=inspect(makeXlsx(d,s));assert.match(p["xl/worksheets/sheet1.xml"],/=1\+2 &lt;test&gt;/);assert.match(p["xl/worksheets/sheet1.xml"],/64\.92/);assert.doesNotMatch(p["xl/worksheets/sheet1.xml"],/<f>/);});

import {invoice} from "../src/core/calculations.mjs";
function snapshot(doc){const dp=doc.currency==="JPY"?0:doc.currency==="KWD"?3:2;return {...invoice({lines:doc.lines,discount:doc.discount,shipping:doc.shipping,shipping_rate:doc.shippingRate,inclusive:doc.inclusive,dp}),gross:doc.lines.map(l=>invoice({lines:[[l.quantity,l.price,"0"]],dp}).total)}}
function sheet(doc){return inspect(makeFormulaXlsx(doc,snapshot(doc)))["xl/worksheets/sheet1.xml"]}
function cache(sh,ref){const m=sh.match(new RegExp('<c r="'+ref+'"(?: s="[0-9]+")?><f>[^<]*</f><v>([^<]+)</v></c>'));assert.ok(m,"missing cache "+ref);return Number(m[1])}
test("editable Excel has fixed integer formulas, hidden helpers and exact cached totals",()=>{
 const p=inspect(makeFormulaXlsx(d,s)),sh=p["xl/worksheets/sheet1.xml"];
 assert.match(sh,/QUOTIENT/);assert.match(sh,/COUNTIF/);assert.match(sh,/hidden="1"/);
 assert.equal(cache(sh,"G14"),64.92);assert.equal(cache(sh,"E8"),59.97);
 assert.match(sh,/=1\+2 &lt;test&gt;/);assert.match(p["xl/workbook.xml"],/fullCalcOnLoad="1"/);
});
const item=(price,taxRate="0",quantity="1")=>({description:"Item",quantity,price,taxRate});
for(const [name,doc] of [
 ["mixed tax and discount",{...d,lines:[item("100","10"),item("50")],discount:"15"}],
 ["equal remainder tie",{...d,lines:[item("1"),item("1"),item("1")],discount:".01"}],
 ["unequal remainder",{...d,lines:[item("1"),item("2"),item("3")],discount:".02"}],
 ["inclusive and shipping",{...d,lines:[item("110","10"),item("50","0")],discount:"10",shipping:"11",shippingRate:"10",inclusive:true}],
 ["JPY half-up",{...d,currency:"JPY",lines:[item("12.5","10"),item("3","5")],discount:"2"}],
 ["KWD half-up",{...d,currency:"KWD",lines:[item("1.2345","8.125"),item("2.10","5")],discount:".001"}],
 ["zero subtotal",{...d,lines:[item("0"),item("0")],shipping:"10",shippingRate:"8"}],
 ["full discount",{...d,lines:[item("100","8"),item("50","3")],discount:"150"}],
 ["fractional quantity",{...d,lines:[item("19.99","8.25","1.5")],discount:".01"}]
])test("editable workbook cached values match exact engine: "+name,()=>{
 const sh=sheet(doc),v=snapshot(doc),last=7+doc.lines.length;
 assert.equal(cache(sh,"G"+(last+6)),Number(v.total));
 assert.equal(cache(sh,"H"+(last+5)),Number(v.tax));
 doc.lines.forEach((_,i)=>assert.equal(cache(sh,"F"+(8+i)),Number(v.discount_allocations[i])));
});
test("formula range rejects excess discount, unsafe values and unsupported precision",()=>{
 for(const doc of [{...d,discount:"100"},{...d,discount:"-1"},{...d,lines:[item("100000")]},{...d,lines:[item("1.00001")]},{...d,lines:[item("100","101")]}]){
  assert.equal(formulaCompatible(doc),false);assert.throws(()=>makeFormulaXlsx(doc,s));
 }
 assert.equal(formulaCompatible({...d,discount:"1"}),true);
 assert.throws(()=>makeFormulaXlsx(d,{...s,total:"1.00"}),/cache differs/);
});

test("all three Quick Create Word styles retain exact amounts and repeatable table header",()=>{for(const [style,ink,fill] of [["classic","203449","E8EDF2"],["modern","0E766E","E7F4F0"],["minimal","334155","FFFFFF"]]){const sh=inspect(makeDocx({...d,style},s))["word/document.xml"];assert.match(sh,new RegExp('w:color w:val="'+ink+'"'));assert.match(sh,new RegExp('w:fill="'+fill+'"'));assert.match(sh,/w:tblHeader/);assert.match(sh,/w:tblLayout w:type="fixed"/);assert.match(sh,/w:gridSpan w:val="4"/);assert.match(sh,/64\.92/);assert.match(sh,/A &amp; B/);assert.equal((sh.match(/<w:tbl>/g)||[]).length,2);}});

import {structuredDocx} from "../src/preview/structured-export.mjs";
import {templateRows} from "../src/core/templates.mjs";
test("both Word export paths set section margins and cell shading explicitly",()=>{
 const docs=[makeDocx(d,s),structuredDocx(templateRows("classic"))];
 for(const doc of docs){
  const source=inspect(doc)["word/document.xml"];
  const margins=source.match(/<w:pgMar\b[^>]*>/g)||[];
  assert.equal(margins.length,1);
  for(const field of ["top","right","bottom","left","header","footer","gutter"]){
   assert.match(margins[0],new RegExp(' w:'+field+'="[0-9]+"'));
  }
  const shading=source.match(/<w:shd\b[^>]*>/g)||[];
  assert.ok(shading.length>0);
  for(const node of shading)assert.match(node,/ w:val="clear"/);
 }
});

test("filled Word exports keep only the displayed tax row with the final total",()=>{
 for(const kind of ["invoice","quote","estimate"]){
  for(const inclusive of [false,true]){
   const source=inspect(makeDocx({...d,kind,inclusive},s))["word/document.xml"];
   const rows=Array.from(source.matchAll(/<w:tr>.*?<\/w:tr>/g),m=>m[0]);
   const tax=rows.findIndex(row=>row.includes(inclusive?"Tax (included)":"Tax (additional)"));
   assert.ok(tax>0); assert.equal((rows[tax].match(/<w:keepNext\/>/g)||[]).length,2);
   assert.match(rows[tax+1],/>Total<\/w:t>/);
   assert.doesNotMatch(rows[tax-1]+rows[tax+1],/<w:keepNext\/>/);
  }
 }
});

test("party metadata remains text in all Office exports, styles and formula references stay valid",()=>{
 const details={...d,businessAddress:"1 Test & Street",customerAddress:"2 Test Avenue",businessContact:"qa@example.invalid",customerContact:"=1+2",purchaseOrderNumber:"00042"};
 const files=[inspect(makeDocx(details,s)),inspect(makeXlsx(details,s)),inspect(makeFormulaXlsx(details,s))];
 for(const [i,p] of files.entries()){
  const body=p[i===0?"word/document.xml":"xl/worksheets/sheet1.xml"];
  for(const value of ["1 Test &amp; Street","2 Test Avenue","qa@example.invalid","=1+2","00042"])assert.ok(body.includes(value),value);
  if(i>0){assert.match(body,/<mergeCells count="(?:5|9)">/);assert.match(p["xl/styles.xml"],/numFmtId="164"/);assert.match(p["xl/_rels/workbook.xml.rels"],/styles.xml/);assert.match(body,/t="inlineStr"><is><t xml:space="preserve">00042/);assert.doesNotMatch(body,/<f>1\+2<\/f>/);}
 }
 assert.equal(cache(files[2]["xl/worksheets/sheet1.xml"],"G14"),64.92);
});

test("only optional landscaping workbooks store validated civil dates as typed XLSX dates",()=>{
 const landscaping={title:"LANDSCAPING QUOTE",details:[]};
 const doc={...d,kind:"quote",issueDate:"2028-02-29",dueDate:"2028-03-12"};
 const typed=inspect(makeFormulaXlsx(doc,s,{landscaping}));
 const worksheet=typed["xl/worksheets/sheet1.xml"];
 assert.match(typed["xl/styles.xml"],/numFmtId="166" formatCode="yyyy-mm-dd"/);
 assert.match(worksheet,/<c r="B4" s="9"><v>46812<\/v><\/c>/);
 assert.match(worksheet,/<c r="B5" s="9"><v>46824<\/v><\/c>/);
 assert.match(worksheet,/Valid until/);
 const defaultFile=inspect(makeFormulaXlsx(doc,s));
 assert.doesNotMatch(defaultFile["xl/styles.xml"],/numFmtId="166"/);
 assert.match(defaultFile["xl/worksheets/sheet1.xml"],/<c r="B4" s="3" t="inlineStr"><is><t xml:space="preserve">2028-02-29/);
 const boundary=inspect(makeFormulaXlsx({...d,issueDate:"1900-02-28",dueDate:"1900-03-01"},s,{landscaping}))["xl/worksheets/sheet1.xml"];
 assert.match(boundary,/<c r="B4" s="9"><v>59<\/v><\/c>/);
 assert.match(boundary,/<c r="B5" s="9"><v>61<\/v><\/c>/);
 for(const invalid of ["1900-02-29","2027-02-29","1899-12-31","2028-02-29T00:00:00Z"])assert.throws(()=>makeFormulaXlsx({...doc,issueDate:invalid},s,{landscaping}),/Use Excel snapshot/);
});

test("value snapshot preserves exact inputs beyond 15 significant digits without broadening formula range",()=>{
 const doc={...d,lines:[
  item("0.000001","0","999999999.999999"),
  item("0.000001","0","9999999999.999999"),
  item("9999999999.999999","0","0.000001"),
  item("0.000001","0","1234567890.123450")
 ]};
 const sh=inspect(makeXlsx(doc,snapshot(doc)))["xl/worksheets/sheet1.xml"];
 assert.match(sh,/<c r="B8"[^>]*><v>999999999\.999999<\/v><\/c>/);
 for(const ref of ["B9","C10"]){
  assert.ok(sh.includes('<c r="'+ref+'" t="inlineStr"><is><t xml:space="preserve">9999999999.999999</t></is></c>'));
 }
 assert.match(sh,/<c r="B11"[^>]*><v>1234567890\.123450<\/v><\/c>/);
 assert.match(sh,/<c r="E9"[^>]*><v>10000\.00<\/v><\/c>/);
 assert.doesNotMatch(sh,/<f>/);
 assert.equal(formulaCompatible(doc),false);
});

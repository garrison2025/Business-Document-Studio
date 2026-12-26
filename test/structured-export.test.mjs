import test from "node:test";import assert from "node:assert/strict";import {crc32} from "../src/preview/exports.mjs";import {normalizeDocument,structuredDocx,structuredXlsx} from "../src/preview/structured-export.mjs";
function inspect(buf){let pos=0,entries={};const v=new DataView(buf.buffer),ascii=b=>Array.from(b,n=>String.fromCharCode(n)).join("");while(v.getUint32(pos,true)===0x04034b50){let n=v.getUint16(pos+26,true),len=v.getUint32(pos+18,true),start=pos+30+n,name=ascii(buf.slice(pos+30,start)),b=buf.slice(start,start+len);if(crc32(b)!==v.getUint32(pos+14,true))throw Error("CRC mismatch");entries[name]=ascii(b);pos=start+len}return entries}
const d={"head":[["Document","Delivery note"],["Number","0001"],["Reference","=1+2"]],"rows":[["Description","Ordered","Previously dispatched","This dispatch","Remaining"],["A & B","10","3","6","1"]],"notes":"QA","notice":"No payment"};
test("structured Word uses repeated table header and escaped fields",()=>{const p=inspect(structuredDocx(d));assert.match(p["word/document.xml"],/<w:tblHeader\/>/);assert.match(p["word/document.xml"],/A &amp; B/);assert.match(p["word/document.xml"],/No payment/)});
test("structured Excel preserves IDs, literal formula-like text and numeric quantities",()=>{const p=inspect(structuredXlsx(d)),s=p["xl/worksheets/sheet1.xml"];assert.ok(s.includes("0001"));assert.ok(s.includes("=1+2"));assert.doesNotMatch(s,/<f>/);assert.ok(s.includes("<v>6</v>"))});
test("receipt without items and industry totals normalize consistently",()=>{const r={rows:[["Document","Receipt"],["Amount received","USD 10.00"]],items:[],notice:"Confirmed"};assert.equal(normalizeDocument(r).items.length,0);assert.match(inspect(structuredDocx(r))["word/document.xml"],/USD 10\.00/);assert.equal(normalizeDocument({...r,totals:[["Total","USD 10.00"]]}).totals.length,1)});
test("a full precision delivery quantity widens only its Word column and preserves value text",()=>{
 const header=["Description","Ordered","Previously dispatched","This dispatch","Remaining"];
 const wide={head:[["Document","DELIVERY NOTE"]],rows:[header,["Sample","1234567890.123456","0.123455","0.000001","1234567890"]]};
 const short={...wide,rows:[header,["Sample","10.500125","3.100005","2.200015","5.200105"]]};
 const large=inspect(structuredDocx(wide))["word/document.xml"],small=inspect(structuredDocx(short))["word/document.xml"];
 assert.match(small,/<w:gridCol w:w="3758"\/><w:gridCol w:w="1670"\/>/);
 assert.match(large,/<w:gridCol w:w="3338"\/><w:gridCol w:w="2090"\/><w:gridCol w:w="1670"\/>/);
 for(const value of wide.rows[1])assert.ok(large.includes('>'+value+'</w:t>'));
 const sheet=inspect(structuredXlsx(wide))["xl/worksheets/sheet1.xml"];
 assert.match(sheet,/<c r="B3" t="inlineStr" s="1"><is><t xml:space="preserve">1234567890\.123456<\/t>/);
 assert.match(sheet,/<c r="D3" s="1"><v>0\.000001<\/v><\/c>/);
});
test("structured Excel wraps long and multiline text while preserving values",()=>{
 const desc="Current progress billing (net of retainage and releases)";
 const data={rows:[["Document","Invoice"],["Number","=1+2"]],items:[["Description","Qty","Unit price"],[desc,"1","280"],["x".repeat(1000),"2","3"]],totals:[["Total","USD 308.00"]],notes:"first\nsecond"};
 const p=inspect(structuredXlsx(data)),sheet=p["xl/worksheets/sheet1.xml"];
 assert.ok(p["[Content_Types].xml"].includes('PartName="/xl/styles.xml"'));
 assert.ok(p["xl/_rels/workbook.xml.rels"].includes('Target="styles.xml"'));
 assert.ok(p["xl/styles.xml"].includes('wrapText="1"'));
   assert.ok(p["xl/styles.xml"].includes('wrapText="1" vertical="top"'));
 assert.ok(sheet.includes('<row r="4" ht="30" customHeight="1">'));
 assert.ok(sheet.includes('<row r="5" ht="409" customHeight="1">'));
 assert.ok(sheet.includes('<row r="7" ht="30" customHeight="1">'));
 assert.ok(sheet.includes('<c r="A4" t="inlineStr" s="1"><is><t xml:space="preserve">'+desc+'</t></is></c>'));
 assert.ok(sheet.includes('<c r="B4" s="1"><v>1</v></c>'));
 assert.ok(sheet.includes('<c r="B2" t="inlineStr" s="1"><is><t xml:space="preserve">=1+2</t></is></c>'));
 assert.ok(!sheet.includes("<f>"));
});

test("structured Excel row heights account for hyphenated long words",()=>{const word="ABCDEFGHIJKLMNOPQRSTUVWXYZ".repeat(3),desc="QA-"+word+"-END",data={rows:[["Document","Purchase order"],["Number","QA-WRAP-4"]],items:[["Description","Qty","Unit price"],[desc,"1","12.5"],[word,"2","3"]],totals:[],notes:""};const sheet=inspect(structuredXlsx(data))["xl/worksheets/sheet1.xml"];assert.ok(sheet.includes('<row r="4" ht="60" customHeight="1">'));assert.ok(sheet.includes('<row r="5" ht="45" customHeight="1">'));assert.ok(sheet.includes(desc));assert.ok(sheet.includes('<c r="C4" s="1"><v>12.5</v></c>'));});

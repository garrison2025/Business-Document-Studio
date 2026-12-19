import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {compileIndustry,industryRows} from "../src/core/industry.mjs";
import {bookkeeperBlank} from "../src/public/bookkeeper-invoice-page.mjs";
import {sampleBookkeeperInvoice} from "../src/core/bookkeeper-invoice.mjs";
import {structuredDocx,structuredXlsx} from "../src/preview/structured-export.mjs";

const parts=data=>{
 const bytes=Buffer.from(data),out={};
 for(let at=0;bytes.readUInt32LE(at)===0x04034b50;){
  const payload=at+30+bytes.readUInt16LE(at+26)+bytes.readUInt16LE(at+28),len=bytes.readUInt32LE(at+18);
  const filename=bytes.subarray(at+30,at+30+bytes.readUInt16LE(at+26)).toString();
  assert.equal(bytes.readUInt16LE(at+8),0);
  out[filename]=bytes.subarray(payload,payload+len).toString();at=payload+len;
 }
 return out;
};
const sha=bytes=>createHash("sha256").update(bytes).digest("hex");
const sample=()=>industryRows(compileIndustry(sampleBookkeeperInvoice()));
test("P73 only: real wrapping is connected to filled and blank workbook styles; ordinary rows preserve full content",()=>{
 const data=sample(),p=parts(structuredXlsx(data)),sheet=p["xl/worksheets/sheet1.xml"];
 assert.equal(data.xlsxWrapDescriptions,true);
 assert.match(p["xl/styles.xml"],/<alignment vertical="top" wrapText="1"\/>/);
 assert.match(p["xl/_rels/workbook.xml.rels"],/Target="styles.xml"/);
 assert.match(p["[Content_Types].xml"],/spreadsheetml\.styles\+xml/);
 assert.ok(sheet.includes("Monthly bookkeeping package: November bank and card reconciliations and close checklist"));
 assert.ok(sheet.includes("Approved extra hours: September uncategorized transaction backlog (approval BK-A12)"));
 assert.match(sheet,/<row r="\d+" ht="\d+" customHeight="1"><c r="A\d+" s="1"/);
 assert.match(sheet,/<c r="F\d+" s="2"><v>120\.00<\/v>/);
 assert.match(sheet,/USD 370\.00/);
 assert.match(parts(structuredXlsx(bookkeeperBlank()))["xl/worksheets/sheet1.xml"],/r="A\d+" s="1"/);
 assert.equal(sha(structuredDocx(data)),"2013b8ce8d737becc276b67911fe8269ed97aceb02928e326c7e0ec31969a820");
});
test("existing roofing workbook and unflagged data preserve the exact pre-patch ZIP bytes",()=>{
 const old=industryRows(compileIndustry({
  path:"/invoice/roofing/",number:"OLD-STABILITY",business:"Synthetic Legacy Co",customer:"Legacy Client",
  date:"2026-12-03",target:"2026-12-18",currency:"USD",fields:{area:"1000",waste:"10"},scope:"Old preserved fixture.",
  notes:"Legitimate legacy fixture.",mode:"items",discount:"0",inclusive:false,
  lines:[{category:"material",description:"Legacy roof material description remains intact in editable cell",quantity:"1",price:"250",taxRate:"0",source:"roof-area"}]
 }));
 assert.equal(Object.hasOwn(old,"xlsxWrapDescriptions"),false);
 assert.equal(sha(structuredXlsx(old)),"34f48daa275532c5a7ea6b43f6c890e175616a3153dc0648217d37bb310831ae");
 const unflagged=sample();delete unflagged.xlsxWrapDescriptions;
 assert.equal(sha(structuredXlsx(unflagged)),"2b7c26f92217287df76413e01059fea5f5b51b908d7c755f23d03abd7f9a14ac");
});
test("P73 bounded continuation rows keep maximum description text and charge each logical row exactly once",()=>{
 const description="W".repeat(488)+"TAILMAX50000";
 assert.equal(description.length,500);
 const multiline=Array.from({length:81},(_,i)=>"B"+String(i).padStart(2,"0")).join("\n")+"\nTail Newlines";
 const original=sampleBookkeeperInvoice(),data=industryRows(compileIndustry({...original,lines:[
  {...original.lines[0],description},{...original.lines[1],description:multiline},
  {...original.lines[1],description:"漢".repeat(489)+" CJKTAIL001"},
  {...original.lines[1],description:"Next distinct row"},
 ]}));
 const sheet=parts(structuredXlsx(data))["xl/worksheets/sheet1.xml"];
 const rows=[...sheet.matchAll(/<row[^>]* ht="(\d+)" customHeight="1">([\s\S]*?)<\/row>/g)];
 let previous=-1;const logical=[];
 for(const [_,h,r] of rows){
  assert.ok(Number(h)>0&&Number(h)<=330);
  const desc=r.match(/<c r="A\d+" s="1" t="inlineStr"><is><t xml:space="preserve">([\s\S]*?)<\/t>/)?.[1];
  assert.ok(desc);
  if(/<c r="B\d+" s="2"><v>/.test(r)){logical.push(desc);previous++;assert.equal((r.match(/<c r="F\d+" s="2"><v>/g)||[]).length,1);}
  else{assert.ok(previous>=0);logical[previous]+=desc;assert.equal((r.match(/<c\b/g)||[]).length,1);}
 }
 assert.ok(rows.length>logical.length);
 assert.deepEqual(logical,data.items.slice(1).map(row=>row[0]));
 assert.match(sheet,/USD 610\.00/);
});

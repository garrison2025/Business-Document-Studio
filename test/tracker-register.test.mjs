import test from "node:test";
import assert from "node:assert/strict";
import {makeTrackerRegister,unzipRegister} from "../src/preview/tracker-register.mjs";
import {zip} from "../src/preview/exports.mjs";
const row={number:"=2+2",business:"+PAYLOAD",customer:"Renée",currency:"USD",total:"12.50",issueDate:"2026-12-15",dueDate:"2026-12-30",status:"issued",events:[]};
test("XLSX register stores formula-like fields as inline strings and totals as numeric cells",async()=>{
 const parts=await unzipRegister(makeTrackerRegister([row]));
 assert.match(parts.get("xl/workbook.xml"),/name="Invoice Register"/);
 const sheet=parts.get("xl/worksheets/sheet1.xml");
 assert.match(sheet,/<c r="A2" t="inlineStr"><is><t xml:space="preserve">=2\+2/);
 assert.match(sheet,/<c r="E2"><v>12\.50<\/v><\/c>/);
 assert.ok(sheet.includes("Renée")&&!sheet.includes("<f>"));
});
test("XLSX archive rejects unsafe paths, unexpected extensions, broken CRC and trailing data",async()=>{
 for(const name of ["../sheet.xml","xl/externalLinks/externalLink1.xml","xl/vbaProject.bin"])await assert.rejects(unzipRegister(zip({[name]:"not read"})),/unsafe workbook entry/);
 const source=makeTrackerRegister([row]),mutated=Uint8Array.from(source),size=30+"[Content_Types].xml".length;
 mutated[size]^=1;
 await assert.rejects(unzipRegister(mutated),/damaged XLSX archive/);
 const trailing=new Uint8Array(source.length+1);trailing.set(source);await assert.rejects(unzipRegister(trailing),/damaged XLSX archive/);
});

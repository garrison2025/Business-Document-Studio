import test from "node:test";
import assert from "node:assert/strict";
import {parseTrackerCsv,analyzeTrackerCsv,guessedMapping,writeTrackerCsv} from "../src/core/tracker-csv.mjs";
const date="2026-12-15",header="Customer,Total,Business,Issue Date,Due Date,Currency,Invoice Number";
test("explicit mapping accepts reordered BOM/UTF-8 fields and reports diagnostics",()=>{
 const source="\uFEFF"+header+"\r\n\"Renée, Client\",12.50,\"Shop \"\"A\"\"\","+date+","+date+",USD,I1\r\nOther,bad,Shop,"+date+","+date+",USD,I2\r\nCustomer,12.50,\"Shop \"\"A\"\"\","+date+","+date+",USD,I1";
 const parsed=parseTrackerCsv(source),mapping=guessedMapping(parsed.header);
 const result=analyzeTrackerCsv(parsed,mapping,[],date);
 assert.equal(result.valid.length,1);assert.equal(result.valid[0].customer,"Renée, Client");assert.equal(result.valid[0].business,'Shop "A"');assert.equal(result.valid[0].total,"12.50");
 assert.deepEqual(result.issues.map(x=>x.line),[3,4]);
 assert.equal(analyzeTrackerCsv(parsed,mapping,[result.valid[0]],date).valid.length,0);
 assert.throws(()=>analyzeTrackerCsv(parsed,{...mapping,customer:mapping.business},[],date),/distinct column/);
 assert.throws(()=>parseTrackerCsv('A,B\n"x'),/Unclosed/);
});
test("CSV snapshots neutralize formula-like text and keep numeric cells and known text reversible",()=>{
 const rows=[{number:"=2+2",business:"\u200b＋SUM(1)",customer:"'Renée\nClient",currency:"USD",total:"15.00",issueDate:date,dueDate:date,status:"issued",events:[]}];
 const encoded=writeTrackerCsv(rows);
 assert.match(encoded,/"'=2\+2"/);assert.match(encoded,/"'\u200b＋SUM\(1\)"/);assert.match(encoded,/,15\.00,/);
 const parsed=parseTrackerCsv(encoded),review=analyzeTrackerCsv(parsed,guessedMapping(parsed.header),[],date);
 for(const key of ["number","business","customer","total"])assert.equal(review.valid[0][key],rows[0][key]);
 const blocked=parseTrackerCsv(writeTrackerCsv([{...rows[0],events:[{}]}]));
 assert.match(analyzeTrackerCsv(blocked,guessedMapping(blocked.header),[],date).issues[0].message,/transactions/);
});
test("legacy and mixed transaction headers cannot bypass the JSON backup requirement",()=>{
 for(const [fields,values,accepted] of [["BDS transaction count","0",true],["BDS transaction count","1",false],["Transaction count,BDS transaction count","0,1",false],["BDS transaction count,Transaction count","0,1",false]]){
  const data=parseTrackerCsv(header+","+fields+"\nClient,12.50,Shop,"+date+","+date+",USD,I1,"+values);
  const result=analyzeTrackerCsv(data,guessedMapping(data.header),[],date);
  assert.equal(result.valid.length,Number(accepted));
  if(!accepted)assert.match(result.issues[0].message,/transactions/);
 }
});

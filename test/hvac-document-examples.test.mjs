import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {scopedIndustryGuidance} from "../src/config/industry-content.mjs";
import {priorityContent,priorityDocument} from "../src/config/priority-content.mjs";

const billPath="/invoice/hvac/", estimatePath="/estimate/hvac/";
const row=(doc,label)=>doc.rows.find(([key])=>key===label)?.[1];
const itemAmounts=doc=>doc.items.slice(1).map(([label,,,,,gross])=>[label,gross]);

test("HVAC example documents separate completed service from a priced repair alternative",()=>{
 const estimate=priorityDocument(estimatePath,true),invoice=priorityDocument(billPath,true);
 assert.deepEqual(Object.keys(scopedIndustryGuidance).filter(path=>path.endsWith("/hvac/")).sort(),[billPath,estimatePath].sort());
 assert.match(scopedIndustryGuidance[billPath],/work performed.*service date.*model and serial/i);
 assert.match(scopedIndustryGuidance[estimatePath],/which remedy.*excluded.*price is valid/i);
 assert.equal(row(invoice,"Date"),"2026-12-01");
 assert.equal(row(invoice,"Due date"),"2026-12-31");
 assert.equal(row(invoice,"Valid until"),undefined);
 assert.equal(row(invoice,"Equipment serial / reference"),"DEMO-SERIAL-4821");
 assert.match(row(invoice,"Installation / repair scope"),/Service performed 2026-11-30/);
 assert.match(row(invoice,"Scope / terms"),/diagnostic visit was invoiced separately/);
 assert.deepEqual(itemAmounts(invoice),[
  ["Completed drain repair and flow check","300.00"],["Installed replacement float switch","124.00"]
 ]);
 assert.match(invoice.notice,/Draft billing document\. No payment recorded/);
 assert.equal(row(estimate,"Valid until"),"2026-12-15");
 assert.equal(row(estimate,"Due date"),undefined);
 assert.equal(row(estimate,"Status"),"estimated");
 assert.match(row(estimate,"Optional service alternatives (not billed)"),/whole-system replacement estimate after the site survey/);
 assert.match(row(estimate,"Assumptions / exclusions"),/duct changes.*No work has been approved or started/);
 assert.deepEqual(itemAmounts(estimate),[
  ["Proposed blower control repair labor","240.00"],["Proposed replacement blower control board","184.00"]
 ]);
 assert.match(estimate.notice,/Estimate only.*Not an invoice/);
 assert.match(priorityContent[billPath].faq[0][1],/actual visit date.*invoice issue date.*payment deadline/);
 assert.match(priorityContent[estimatePath].faq[0][1],/one estimate for each option/);
});

test("existing HVAC library previews and their real blank format links agree with the editable forms",()=>{
 const catalog=JSON.parse(readFileSync(new URL("../ui-a7s/src/bds/library-index.json",import.meta.url),"utf8"));
 for(const [path,dateField,scopeField] of [[estimatePath,"Valid until","Assumptions / exclusions"],[billPath,"Due date","Scope / terms"]]){
  const doc=priorityDocument(path,true),blank=priorityDocument(path);
  const card=catalog.find(item=>item.example===path);
  assert.deepEqual(card.sample,{rows:doc.rows.slice(1,4),total:doc.totals.at(-1)[1]});
  assert.deepEqual(card.downloads.map(file=>file.href),["blank-a4.pdf","blank-letter.pdf","blank-template.docx"].map(f=>path+f));
  assert.equal(row(blank,dateField),"");
  assert.equal(row(blank,scopeField),"");
  assert.ok(blank.rows.slice(1).every(([,v])=>v===""));
  assert.ok(blank.items.slice(1).every(line=>line.every(v=>v==="")));
  assert.ok(blank.totals.every(([,v])=>v===""));
 }
});

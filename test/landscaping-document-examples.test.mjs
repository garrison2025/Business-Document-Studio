import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";
import {scopedIndustryGuidance} from "../src/config/industry-content.mjs";
import {priorityContent,priorityDocument} from "../src/config/priority-content.mjs";

const billPath="/invoice/landscaping/",quotePath="/quote/landscaping/";
const row=(doc,label)=>doc.rows.find(([key])=>key===label)?.[1];

test("the existing landscaping invoice bills the completed job while the quote records a distinct pricing decision",()=>{
 const bill=priorityDocument(billPath,true), quote=priorityDocument(quotePath,true);
 assert.match(scopedIndustryGuidance[billPath],/actual plants installed.*completed job/);
 assert.match(scopedIndustryGuidance[quotePath],/scope to approve.*offered price expires/);
 assert.deepEqual([row(bill,"Project site"),row(quote,"Project site")],["Fictional mail-center courtyard","Fictional reading-room entrance"]);
 assert.equal(row(bill,"Due date"),"2026-12-31");
 assert.equal(row(bill,"Valid until"),undefined);
 assert.match(row(bill,"Scope / terms"),/not approved or installed, so it is not billed/);
 assert.deepEqual(bill.items.slice(1).map(r=>[r[1],r.at(-1)]),[["4","192.00"],["260","663.00"],["1","63.00"]]);
 assert.equal(row(quote,"Valid until"),"2026-12-20");
 assert.equal(row(quote,"Due date"),undefined);
 assert.equal(row(quote,"Status"),"proposed");
 assert.match(row(quote,"Scope / terms"),/irrigation.*excluded.*substitution.*before acceptance/i);
 assert.match(quote.notice,/no acceptance or payment is implied/i);
 assert.deepEqual(quote.items.slice(1).map(r=>[r[1],r.at(-1)]),[["8","256.00"],["220","616.00"],["1","46.00"]]);
 assert.match(priorityContent[quotePath].steps.join(" "),/blank Word template; use the workspace editor to calculate and print/);
 assert.notEqual(priorityContent[billPath].faq[0][0],priorityContent[quotePath].faq[0][0]);
});

test("landscaping sample totals agree with the existing catalog and the four actual blank format paths",()=>{
 const catalog=JSON.parse(readFileSync(new URL("../ui-a7s/src/bds/library-index.json",import.meta.url),"utf8"));
 for(const [route,files,date] of [[billPath,["blank-a4.pdf","blank-letter.pdf","blank-template.docx"],"Due date"],[quotePath,["blank-template.docx"],"Valid until"]]){
  const blank=priorityDocument(route),doc=priorityDocument(route,true), card=catalog.find(x=>x.example===route);
  assert.deepEqual(doc.totals.at(-1),["Total","USD 918.00"]);
  assert.deepEqual(card.sample,{rows:doc.rows.slice(1,4),total:doc.totals.at(-1)[1]});
  assert.deepEqual(card.downloads.map(f=>f.href),files.map(f=>route+f));
  assert.equal(row(blank,date),"");
  assert.ok(blank.rows.slice(1).every(([,v])=>v===""));
  assert.ok(blank.items.slice(1).every(v=>v.every(c=>c==="")));
  assert.ok(blank.totals.every(([,v])=>v===""));
 }
});

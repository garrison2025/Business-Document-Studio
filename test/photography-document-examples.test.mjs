import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";
import {priorityContent,priorityDocument} from "../src/config/priority-content.mjs";
import {scopedIndustryGuidance} from "../src/config/industry-content.mjs";

const billPath="/invoice/photography/",quotePath="/quote/photography/";
const row=(doc,key)=>doc.rows.find(([label])=>label===key)?.[1];

test("P41 bills delivered archive portraits while P65 offers a menu shoot with distinct usage and validity",()=>{
 const bill=priorityDocument(billPath,true),quote=priorityDocument(quotePath,true);
 assert.match(scopedIndustryGuidance[billPath],/After delivery.*actually completed/);
 assert.match(scopedIndustryGuidance[quotePath],/Before booking.*offer is valid/);
 assert.notEqual(priorityContent[billPath].faq[0][0],priorityContent[quotePath].faq[0][0]);
 assert.deepEqual([row(bill,"Shoot location"),row(quote,"Shoot location")],["Fictional community archive","Fictional bakery test kitchen"]);
 assert.equal(row(bill,"Due date"),"2026-12-31");
 assert.equal(row(bill,"Valid until"),undefined);
 assert.equal(row(bill,"Status"),"draft");
 assert.match(row(bill,"Deliverables / usage rights"),/18 commissioned portraits delivered.*signed brief/);
 assert.deepEqual(bill.items.slice(1).map(x=>[x[1],x.at(-1)]),[["5","350.00"],["18","180.00"],["1","35.00"]]);
 assert.equal(row(quote,"Valid until"),"2026-12-20");
 assert.equal(row(quote,"Due date"),undefined);
 assert.equal(row(quote,"Status"),"proposed");
 assert.match(row(quote,"Deliverables / usage rights"),/15 finished menu photos.*paid ads and raw files excluded/);
 assert.match(quote.notice,/no acceptance or payment is implied/);
 assert.deepEqual(quote.items.slice(1).map(x=>[x[1],x.at(-1)]),[["2","300.00"],["15","225.00"],["1","40.00"]]);
});

test("P41/P65 retain the existing catalog snapshots and exactly one blank DOCX per route",()=>{
 const catalog=JSON.parse(readFileSync(new URL("../ui-a7s/src/bds/library-index.json",import.meta.url),"utf8"));
 for(const [path,date] of [[billPath,"Due date"],[quotePath,"Valid until"]]){
  const bill=priorityDocument(path,true),blank=priorityDocument(path,false),card=catalog.find(r=>r.example===path);
  assert.deepEqual(bill.totals.at(-1),["Total","USD 565.00"]);
  assert.deepEqual(card.sample,{rows:bill.rows.slice(1,4),total:"USD 565.00"});
  assert.deepEqual(card.downloads.map(x=>x.href),[path+"blank-template.docx"]);
  assert.equal(row(blank,date),"");
  assert.ok(blank.rows.slice(1).every(([,v])=>v===""));
  assert.ok(blank.items.slice(1).every(x=>x.every(v=>v==="")));
  assert.ok(blank.totals.every(([,v])=>v===""));
 }
});

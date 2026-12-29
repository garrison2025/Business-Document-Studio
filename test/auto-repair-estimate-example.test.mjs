import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {priorityContent,priorityDocument} from "../src/config/priority-content.mjs";

const estimatePath="/estimate/auto-repair/";
const invoicePath="/invoice/auto-repair/";
const row=(doc,label)=>doc.rows.find(([key])=>key===label)?.[1];

test("auto repair estimate separates pending inspection and conditional repairs from invoice charges",()=>{
 const estimate=priorityDocument(estimatePath,true),invoice=priorityDocument(invoicePath,true);
 assert.equal(row(estimate,"Valid until"),"2026-12-15");
 assert.equal(row(estimate,"Due date"),undefined);
 assert.equal(row(estimate,"Status"),"estimated");
 assert.match(row(estimate,"Assumptions / exclusions"),/approval pending.*inspection only.*proposed, not approved or completed.*Rotor replacement is excluded.*separate approval/i);
 assert.match(row(estimate,"Diagnosis / repairs"),/Rotor measurements pending/);
 assert.deepEqual(estimate.items.slice(1).map(([label,qty,unit,rate,,amount])=>[label,qty,unit,rate,amount]),[
  ["Brake inspection only","1","visit","95","95.00"],
  ["Proposed front pad replacement labor","1.25","hour","112","140.00"],
  ["Proposed front brake pad set","1","unit","120","120.00"]
 ]);
 assert.deepEqual(estimate.totals.at(-1),["Total","USD 355.00"]);
 assert.match(estimate.notice,/FICTIONAL EXAMPLE.*Not an invoice/);
 assert.match(priorityContent[estimatePath].steps.join(" "),/inspection is \$95.*1.25 hours at \$112.*\$120 for the pad set.*Only add this \$260 repair.*if the driver approves/);
 assert.match(priorityContent[estimatePath].steps.join(" "),/Valid until.*not a payment deadline/);
 assert.match(priorityContent[estimatePath].steps.join(" "),/does not obtain approval/);
 assert.equal(row(invoice,"Due date"),"2026-12-31");
 assert.equal(row(invoice,"Valid until"),undefined);
 assert.equal(row(invoice,"Scope / terms"),"Approved brake inspection and repair");
 assert.notDeepEqual(estimate.items,invoice.items);
});

test("auto repair estimate catalog stays in sync and the downloadable template remains blank",()=>{
 const estimate=priorityDocument(estimatePath,true),blank=priorityDocument(estimatePath);
 const catalog=JSON.parse(readFileSync(new URL("../ui-a7s/src/bds/library-index.json",import.meta.url),"utf8"));
 const entry=catalog.find(x=>x.example===estimatePath);
 assert.deepEqual(entry.sample,{rows:estimate.rows.slice(1,4),total:estimate.totals.at(-1)[1]});
 assert.ok(entry.downloads.some(x=>x.href===estimatePath+"blank-template.docx"));
 assert.equal(row(blank,"Valid until"),"");
 assert.equal(row(blank,"Assumptions / exclusions"),"");
 assert.ok(blank.rows.slice(1).every(([,v])=>v===""));
 assert.ok(blank.items.slice(1).every(line=>line.every(v=>v==="")));
 assert.ok(blank.totals.every(([,v])=>v===""));
});

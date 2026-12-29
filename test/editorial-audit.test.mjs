import test from "node:test";
import assert from "node:assert/strict";
import {phrases,similarity} from "../scripts/editorial-audit.mjs";
import {fieldNotes} from "../src/config/field-notes.mjs";
import {priorityDocument} from "../src/config/priority-content.mjs";
test("changing a trade and price alone does not create an independent article",()=>{
 const text=(trade,rate)=>phrases("Enter the "+trade+" job and list all hours worked on the job sheet. Check the agreed rate of $"+rate+" against the booking before billing the client for the whole visit.");
 assert.ok(similarity(text("cleaning",100),text("painting",85))>=0.55);
});
test("field notes reconcile with their own worked examples",()=>{
 for(const [path,note] of Object.entries(fieldNotes)){
  const amount=priorityDocument(path,true).totals.at(-1)[1].split(" ")[1];
  assert.ok(note.steps.join(" ").includes("$"+Number(amount)),path);
 }
});

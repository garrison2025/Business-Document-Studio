import test from "node:test";
import assert from "node:assert/strict";
import {emptyBol,saveBolDraft,deleteBolDraft,bolBackup,parseBolBackup,mergeBolBackup} from "../src/core/bol-drafts.mjs";
import {normalizeBol,bolExample} from "../src/core/bill-of-lading.mjs";
test("incomplete draft roundtrips without treating it as exportable",()=>{
 const input=emptyBol("2026-12-20");input.cargoLines[0].weight="1.";
 const {rows,record}=saveBolDraft([],null,input,"d1");
 assert.equal(record.input.cargoLines[0].weight,"1.");
 assert.deepEqual(parseBolBackup(JSON.stringify(bolBackup(rows))),rows);
 assert.throws(()=>normalizeBol(record.input));
});
test("revision history retains last ten; stale save and deletion reject",()=>{
 let {rows,record}=saveBolDraft([],null,emptyBol(),"d1"),stale=record;
 for(let i=1;i<=12;i++)({rows,record}=saveBolDraft(rows,record,{...record.input,number:String(i)},"unused"));
 assert.equal(record.history.length,10);assert.equal(record.history[0].revision,2);
 assert.throws(()=>saveBolDraft(rows,stale,bolExample(),"unused"),/another tab/);
 assert.throws(()=>deleteBolDraft(rows,stale),/another tab/);
 assert.deepEqual(deleteBolDraft(rows,record),[]);
});
test("merge is idempotent, rejects conflicting backup and does not replace existing values",()=>{
 const a=saveBolDraft([],null,emptyBol(),"a");
 const b=saveBolDraft([],null,bolExample(),"b");
 assert.equal(mergeBolBackup(a.rows,b.rows).length,2);
 assert.deepEqual(mergeBolBackup(a.rows,a.rows),a.rows);
 assert.throws(()=>mergeBolBackup(a.rows,saveBolDraft([],null,bolExample(),"a").rows),/Conflicting/);
 assert.throws(()=>parseBolBackup('{"schema":1}'),/Not a BOL/);
 assert.equal(a.rows[0].input.number,"");
});
test("history restore is a new revision rather than overwriting prior history",()=>{
 const a=saveBolDraft([],null,bolExample(),"a");
 const b=saveBolDraft(a.rows,a.record,{...a.record.input,number:"NEXT"},"unused");
 const c=saveBolDraft(b.rows,b.record,b.record.history[0].input,"unused");
 assert.equal(c.record.revision,2);assert.equal(c.record.input.number,"DEMO-BOL-084");assert.equal(c.record.history[1].input.number,"NEXT");
});

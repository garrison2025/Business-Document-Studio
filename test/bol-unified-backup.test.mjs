import test from "node:test";
import assert from "node:assert/strict";
import {saveBolDraft,emptyBol} from "../src/core/bol-drafts.mjs";
import {bolExample} from "../src/core/bill-of-lading.mjs";
import {makeDocumentBackup,parseDocumentBackup,mergeDocumentBackup} from "../src/core/document-backup.mjs";
const day="2026-12-20",base={library:[],quickDraft:null},a=saveBolDraft([],null,emptyBol(day),"a"),b=saveBolDraft(a.rows,null,bolExample(),"b");
test("V6 includes incomplete freight drafts and revision history alongside settings; old versions remain unchanged",()=>{
 const edited=saveBolDraft(b.rows,b.record,{...b.record.input,number:"REVISED"},"unused");
 const raw=makeDocumentBackup([],[],day,[],{...base,bolLibrary:edited.rows,settings:{theme:"light"}});
 assert.equal(JSON.parse(raw).schemaVersion,6);
 assert.deepEqual(parseDocumentBackup(JSON.stringify({...JSON.parse(raw),schemaVersion:5}),day).bolLibrary,edited.rows);
 const result=parseDocumentBackup(raw,day);assert.deepEqual(result.bolLibrary,edited.rows);assert.deepEqual(result.settings,{theme:"light"});
 assert.equal(result.invoices.length,0);
 const old=makeDocumentBackup([],[],day,[],{...base,settings:{theme:"light"}});assert.equal(JSON.parse(old).schemaVersion,4);assert.equal(parseDocumentBackup(old,day).bolLibrary,undefined);
});
test("merge V6 adds missing freight drafts, keeps identical IDs, and rejects changed histories",()=>{
 const incoming=parseDocumentBackup(makeDocumentBackup([],[],day,[],{...base,bolLibrary:b.rows}),day);
 assert.deepEqual(mergeDocumentBackup([],[],incoming,[],day,{...base,bolLibrary:a.rows}).bolLibrary,b.rows);
 const changed=saveBolDraft(a.rows,a.record,{...a.record.input,number:"CHANGED"},"unused");
 assert.throws(()=>mergeDocumentBackup([],[],incoming,[],day,{...base,bolLibrary:changed.rows}),/Conflicting draft ID/);
 const old=parseDocumentBackup(makeDocumentBackup([],[],day,[],base),day);
 assert.equal(mergeDocumentBackup([],[],old,[],day,{...base,bolLibrary:a.rows}).bolLibrary,undefined);
 assert.deepEqual(a.rows[0].input,emptyBol(day));
});
test("tampered backup freight records cannot be silently skipped by older schema or malformed V6",()=>{
 const raw=JSON.parse(makeDocumentBackup([],[],day,[],{...base,bolLibrary:a.rows}));
 assert.throws(()=>parseDocumentBackup(JSON.stringify({...raw,schemaVersion:3}),day),/Freight drafts require/);
 assert.throws(()=>parseDocumentBackup(JSON.stringify({...raw,bolLibrary:null}),day),/version 6 requires/);
 assert.throws(()=>parseDocumentBackup(JSON.stringify({...raw,bolLibrary:[{...a.record,revision:4}]}),day),/history/);
});

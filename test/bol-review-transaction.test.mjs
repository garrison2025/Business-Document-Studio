import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import vm from "node:vm";
import {emptyBol,saveBolDraft,bolBackup,deleteBolDraft,mergeBolBackup,serializeBolBackup} from "../src/core/bol-drafts.mjs";
test("freight restore: review/cancel do not write, changed device data invalidates consent, one-use/no-overwrite",async()=>{
 let rows=[],writes=0;const key="bol-library:v1";
 const tx=async(_names,_mode,work)=>{let result;work({objectStore:()=>({get:k=>{assert.equal(k,key);return structuredClone(rows)},put:(v,k)=>{assert.equal(k,key);rows=structuredClone(v);writes++;return true}})},(v,cb)=>cb(v),v=>result=v);return result};
 const code=readFileSync(new URL("../src/preview/bol-store.mjs",import.meta.url),"utf8").replace(/^import .*?;$/gm,"").replace(/export (const|async function|function)/g,"$1");
 const {reviewDraftImport,importDrafts}=vm.runInNewContext(code+"\n;({reviewDraftImport,importDrafts})",{tx,bolBackup,saveBolDraft,deleteBolDraft,mergeBolBackup,serializeBolBackup});
 const a=saveBolDraft([],null,emptyBol(),"synthetic-a").rows,b=saveBolDraft([],null,emptyBol(),"synthetic-b").rows;
 await reviewDraftImport(a);assert.equal(writes,0);const stale=await reviewDraftImport(a);rows=b;
 await assert.rejects(importDrafts(stale),/changed after review/);assert.equal(writes,0);
 const now=await reviewDraftImport(a);assert.equal(now.added,1);await importDrafts(now);assert.equal(writes,1);assert.equal(rows.length,2);
 assert.throws(()=>importDrafts(now),/Expired/);const dupe=await reviewDraftImport(a);assert.equal(dupe.added,0);importDrafts(dupe);assert.equal(writes,1);
});

import {test} from "node:test";
import assert from "node:assert/strict";
import {makeDocumentBackup,parseDocumentBackup,mergeDocumentBackup} from "../src/core/document-backup.mjs";
const day="2026-12-18";
const ws={library:[],quickDraft:null};
const pack=workspace=>makeDocumentBackup([],[],day,[],workspace);
test("theme-free exports remain on v3 and v1-v3 restores do not invent a saved theme",()=>{
 const v3=pack(ws);
 assert.equal(JSON.parse(v3).schemaVersion,3);
 assert.equal(v3,JSON.stringify({type:"bds-document-library",schemaVersion:3,documents:[],invoices:[],operations:[],library:[],quickDraft:null}));
 for(const v of [
  {type:"bds-document-library",schemaVersion:1,documents:[],invoices:[]},
  {...JSON.parse(v3),schemaVersion:2,library:undefined,quickDraft:undefined},
  JSON.parse(v3)
 ])assert.equal(Object.hasOwn(parseDocumentBackup(JSON.stringify(v),day),"settings"),false);
});
test("v4 requires a strictly whitelisted visual theme and no other settings",()=>{
 for(const theme of ["dark","light"]){
  const raw=pack({...ws,settings:{theme}});
  assert.equal(JSON.parse(raw).schemaVersion,4);
  assert.deepEqual(parseDocumentBackup(raw,day).settings,{theme});
 }
 const sound=JSON.parse(pack({...ws,settings:{theme:"dark"}}));
 for(const data of [
  {...sound,schemaVersion:3},{...sound,settings:undefined},{...sound,settings:null},
  {...sound,settings:[]},{...sound,settings:{theme:"other"}},
  {...sound,settings:{theme:"dark",locale:"unexpected"}}
 ])assert.throws(()=>parseDocumentBackup(JSON.stringify(data),day));
});
test("a conflicting saved theme blocks merge rather than overwriting other records",()=>{
 const a=parseDocumentBackup(pack({...ws,settings:{theme:"dark"}}),day);
 const b=parseDocumentBackup(pack(ws),day);
 assert.equal(mergeDocumentBackup([],[],a,[],day,ws),a);
 assert.equal(mergeDocumentBackup([],[],a,[],day,{...ws,settings:{theme:"dark"}}),a);
 assert.equal(mergeDocumentBackup([],[],b,[],day,{...ws,settings:{theme:"light"}}),b);
 assert.throws(()=>mergeDocumentBackup([],[],a,[],day,{...ws,settings:{theme:"light"}}),/saved theme differs/);
});

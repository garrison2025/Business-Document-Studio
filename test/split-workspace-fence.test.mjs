import test from "node:test";
import assert from "node:assert/strict";
import {openExistingSplitEvidenceWorkspace as open} from "../src/core/split-workspace-fence.mjs";
const name="synthetic-split-test";
const list=a=>({length:a.length,contains:k=>a.includes(k)});
function fixture({catalog=[{name,version:7}],mode="success",marker={generation:7,scope:"bds-split-allocation",ledgerMode:"split-v1"},badIndex=false}={}){
 const calls=[],stores=["documents","invoices","quoteAllocations","workspace"];
 const db={name,version:7,objectStoreNames:list(stores),close(){calls.push("close")},
  transaction(scope,access){
   calls.push([scope,access]);const tx={objectStore(store){
    const indexes=store==="documents"?["workflowKey"]:store==="invoices"?["sourceRoot","sourceDocumentId","businessNumber"]:[];
    return {keyPath:store==="workspace"?null:"id",autoIncrement:false,indexNames:list(indexes),
     index:n=>({keyPath:n==="businessNumber"?["businessKey","numberKey"]:n,unique:badIndex?true:n!=="sourceRoot",multiEntry:false}),
     get:()=>({result:marker})};
   }};
   queueMicrotask(()=>tx.oncomplete?.());return tx;
  }};
 const idb={databases:async()=>catalog,open(n,v){
  calls.push(["open",n,v]);const r={result:db,transaction:{abort(){calls.push("abort");queueMicrotask(()=>r.onerror?.())}}};
  queueMicrotask(()=>{
   if(mode==="upgrade")r.onupgradeneeded();
   else if(mode==="blocked"){r.onblocked();r.onsuccess()}
   else r.onsuccess();
  });
  return r;
 }};
 return {idb,db,calls};
}
test("catalog only admits existing V7 synthetic names; no open on missing or old workspace",async()=>{
 for(const catalog of [[],[{name,version:6}],[{name,version:8}],[{name,version:7},{name,version:7}]]){
  const x=fixture({catalog});await assert.rejects(open(name,{idb:x.idb}));assert.deepEqual(x.calls,[]);
 }
 const x=fixture();await assert.rejects(open("bds-private-tracker",{idb:x.idb}));assert.deepEqual(x.calls,[]);
});
test("exact marker and indexes are checked in readonly transaction; version change closes the handle",async()=>{
 const x=fixture();assert.equal(await open(name,{idb:x.idb}),x.db);
 assert.deepEqual(x.calls,[["open",name,7],[["documents","invoices","quoteAllocations","workspace"],"readonly"]]);
 x.db.onversionchange();assert.equal(x.calls.at(-1),"close");
});
test("missing marker, wrong schema, late upgrade and blocked open fail closed",async()=>{
 for(const options of [{marker:null},{badIndex:true},{mode:"upgrade"},{mode:"blocked"}]){
  const x=fixture(options);await assert.rejects(open(name,{idb:x.idb}));
  assert.ok(x.calls.includes(options.mode==="upgrade"?"abort":"close"));
 }
});

import test from "node:test";
import assert from "node:assert/strict";
import {reserveSplitDraft} from "../src/core/split-reservation-transaction.mjs";
const valid={sourceId:"quote1",expectedQuoteRevision:2,draftId:"draft1",expectedDraftRevision:null};
test("experimental reservation code never opens or upgrades a legacy database",async()=>{
 let calls=0;
 for(const version of [undefined,4,5,6,8]){
  await assert.rejects(reserveSplitDraft({version,transaction(){calls++;throw Error("unexpected")}},valid),/compatible split-allocation workspace/);
 }
 assert.equal(calls,0);
});
test("invalid identity or expected revision fails before a transaction is started",async()=>{
 let calls=0;const db={version:7,transaction(){calls++;throw Error("unexpected")}};
 for(const change of [{draftId:"quote1"},{sourceId:"bad id"},{draftId:undefined},{expectedQuoteRevision:-1},{expectedDraftRevision:undefined},{expectedDraftRevision:0.5}]){
  await assert.rejects(reserveSplitDraft(db,{...valid,...change}),/current revisions/);
 }
 assert.equal(calls,0);
});
test("a missing candidate store rejects without attempting schema repair",async()=>{
 let calls=0;const db={version:7,transaction(names,mode){
  calls++;assert.deepEqual(names,["documents","invoices","quoteAllocations","workspace"]);assert.equal(mode,"readwrite");throw Error("Missing store");
 }};
 await assert.rejects(reserveSplitDraft(db,valid),/Missing store/);
 assert.equal(calls,1);
});
test("discard cannot enter an old database or accept a missing/stale revision",async()=>{
 const {discardSplitDraft}=await import("../src/core/split-reservation-transaction.mjs");
 let calls=0;const db={version:7,transaction(){calls++;throw Error("unexpected")}};
 for(const revision of [null,undefined,-1,0.5])
  await assert.rejects(discardSplitDraft(db,{...valid,expectedDraftRevision:revision}),/current saved draft revision/);
 await assert.rejects(discardSplitDraft({...db,version:6},{...valid,expectedDraftRevision:1}),/compatible split-allocation workspace/);
 assert.equal(calls,0);
});
test("issue requires explicit confirmation and current saved revision before opening a transaction",async()=>{
 const {issueSplitDraft}=await import("../src/core/split-reservation-transaction.mjs");
 let calls=0;const db={version:7,transaction(){calls++;throw Error("unexpected")}};
 for(const c of [{confirmed:false,expectedDraftRevision:1},{confirmed:true,expectedDraftRevision:null},{confirmed:true,expectedDraftRevision:-1}]){
  await assert.rejects(issueSplitDraft(db,{...valid,...c}),/Explicit confirmation/);
 }
 assert.equal(calls,0);
});
test("void requires explicit confirmation and both saved revisions before entering a transaction",async()=>{
 const {voidSplitInvoice}=await import("../src/core/split-reservation-transaction.mjs");
 let calls=0;const db={version:7,transaction(){calls++;throw Error("unexpected")}};
 for(const c of [{confirmed:false,expectedDraftRevision:2,expectedLedgerRevision:0},{confirmed:true,expectedDraftRevision:null,expectedLedgerRevision:0},{confirmed:true,expectedDraftRevision:2,expectedLedgerRevision:-1},{confirmed:true,expectedDraftRevision:2,expectedLedgerRevision:undefined}]){
  await assert.rejects(voidSplitInvoice(db,{...valid,...c}),/Explicit confirmation/);
 }
 assert.equal(calls,0);
});
test("cancel requires explicit confirmation and a valid unique operation ID before entering a transaction",async()=>{
 const {cancelSplitAllowance}=await import("../src/core/split-reservation-transaction.mjs");
 let calls=0;const db={version:7,transaction(){calls++;throw Error("unexpected")}};
 for(const c of [{confirmed:false,operationId:"cancel1"},{confirmed:true,operationId:"bad id"},{confirmed:true,operationId:undefined}]){
  await assert.rejects(cancelSplitAllowance(db,{...valid,...c}),/Explicit cancellation/);
 }
 assert.equal(calls,0);
});

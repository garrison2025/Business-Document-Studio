import test from "node:test";
import assert from "node:assert/strict";
import {quoteAllocationCapacity as capacity,assertQuoteDraftCapacity as check} from "../src/core/quote-allocation-capacity.mjs";
const limit=(lineId,amountMinor)=>({lineId,amountMinor});
const entry=(id,documentId,lineId,state,amountMinor)=>({id,documentId,lineId,state,amountMinor});
const req=limit;
const limits=[limit("labor",100000n)];
const issued=entry("a1","invoice1","labor","issued",40000n);
const reserved=entry("a2","draft1","labor","reserved",35000n);
test("V15-06: issuing 400 and reserving 350 leaves 250 of 1000; discard restores 600",()=>{
 assert.equal(capacity(limits,[issued,reserved])[0].available,25000n);
 assert.equal(capacity(limits,[issued,{...reserved,state:"released"}])[0].available,60000n);
});
test("draft replacement excludes its own reservation but not issued history",()=>{
 const result=check(limits,[issued,reserved],"draft1",[req("labor",60000n)])[0];
 assert.equal(result.ownReserved,35000n);
 assert.equal(result.available,60000n);
 assert.equal(result.unallocated,25000n);
 assert.equal(result.remainingAfterRequest,0n);
 assert.throws(()=>check(limits,[issued,reserved],"draft1",[req("labor",60001n)]),/exceeds available/);
});
test("other drafts cannot consume this draft's reservation",()=>{
 assert.equal(check(limits,[issued,reserved],"draft2",[req("labor",25000n)])[0].remainingAfterRequest,0n);
 assert.throws(()=>check(limits,[issued,reserved],"draft2",[req("labor",25001n)]),/exceeds available/);
});
test("issued and canceled capacity is not released when editing the same document",()=>{
 const all=[issued,entry("a3","invoice1","labor","canceled",20000n)];
 assert.equal(capacity(limits,all,{editingDraftId:"invoice1"})[0].available,40000n);
});
test("V15-10: explicit release of issued allocation retains canceled amount",()=>{
 const canceled=entry("a3","cancellation","labor","canceled",20000n);
 assert.equal(capacity(limits,[issued,canceled])[0].available,40000n);
 assert.equal(capacity(limits,[{...issued,state:"released"},canceled])[0].available,80000n);
});
test("unused cap of a separate source row cannot fund an overage",()=>{
 const rows=[limit("labor",6000n),limit("parts",4000n)];
 assert.throws(()=>check(rows,[],"draft1",[req("labor",7000n),req("parts",3000n)]),/labor/);
 assert.equal(check(rows,[],"draft1",[req("parts",4000n),req("labor",6000n)])[0].remainingAfterRequest,0n);
});
test("duplicate target rows are summed before enforcing cap",()=>{
 assert.throws(()=>check(limits,[issued,reserved],"draft2",[req("labor",20000n),req("labor",5001n)]),/exceeds available/);
 assert.equal(check(limits,[issued,reserved],"draft2",[req("labor",20000n),req("labor",5000n)])[0].remainingAfterRequest,0n);
});
test("invalid or inconsistent allocation evidence fails closed",()=>{
 for(const all of [[issued,issued],[{...issued,lineId:"unknown"}],[{...issued,amountMinor:-1n}],[{...issued,amountMinor:40000}],[{...issued,state:"unknown"}],[{...issued,amountMinor:100001n}]]){
  assert.throws(()=>capacity(limits,all));
 }
 assert.throws(()=>capacity([...limits,...limits],[]),/Duplicate source line/);
 assert.throws(()=>check(limits,[],"draft1",[req("missing",1n)]),/Unknown requested/);
 assert.throws(()=>capacity(limits,[issued,{...reserved,amountMinor:60001n}],{editingDraftId:"draft1"}),/Existing allocations exceed/);
});
test("precision is integer minor units, independent of currency decimal places",()=>{
 const rows=[limit("labor",9007199254740993999n)];
 const event=entry("a4","invoice1","labor","issued",9007199254740993998n);
 assert.equal(check(rows,[event],"draft1",[req("labor",1n)])[0].remainingAfterRequest,0n);
 assert.throws(()=>check(rows,[event],"draft1",[req("labor",2n)]),/exceeds available/);
});
test("input is never mutated and repeated review is deterministic",()=>{
 const rows=Object.freeze(limits.map(Object.freeze));
 const events=Object.freeze([Object.freeze(issued),Object.freeze(reserved)]);
 const first=check(rows,events,"draft2",[req("labor",1000n)]);
 assert.deepEqual(first,check(rows,events,"draft2",[req("labor",1000n)]));
 assert.equal(events[1].amountMinor,35000n);
});

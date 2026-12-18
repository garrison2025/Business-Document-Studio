import test from "node:test";import assert from "node:assert/strict";import {newDocument,convertDocument,reviseDocument,prepareIssue} from "../src/core/documents.mjs";import {createTrackedInvoice,addTrackedEvent,previewTrackedCredit,creditRows} from "../src/core/tracker.mjs";import {parseDocumentBackup,makeDocumentBackup,mergeDocumentBackup} from "../src/core/document-backup.mjs";
const day="2026-12-15",d={kind:"estimate",currency:"USD",style:"classic",business:"Acme",customer:"Client",number:"E1",issueDate:day,dueDate:"2027-01-14",discount:"15",shipping:"0",shippingRate:"0",notes:"scope",inclusive:false,example:false,lines:[{description:"Labor",quantity:"1",price:"100",taxRate:"10"},{description:"Materials",quantity:"1",price:"50",taxRate:"0"}]};
const e=newDocument(d,"e1"),q0=convertDocument(e,"quote","q1",day),q=reviseDocument(q0,0,{...q0.document,number:"Q1"}),i0=convertDocument(q,"invoice","i1",day),i=reviseDocument(i0,0,{...i0.document,number:"I1"}),issued={...i,status:"issued",revision:2,trackerId:"t1"};
const input=prepareIssue(i,1,i.document),t={...createTrackedInvoice(input,"t1",day),sourceDocumentId:i.id,sourceRoot:e.rootId};
const paid=addTrackedEvent(t,{id:"p1",kind:"payment",amount:"20.00",confirmed:true,date:day},day);
const rows=[e,q,issued],raw=(documents=rows,invoices=[paid])=>JSON.stringify({type:"bds-document-library",schemaVersion:1,documents,invoices});
test("complete library roundtrip preserves issued state, conversion lineage and payment",()=>{const b=parseDocumentBackup(makeDocumentBackup(rows,[paid],day),day);assert.deepEqual(b.documents,rows);assert.equal(b.invoices[0].events[0].amount,"20.00");assert.equal(b.invoices[0].total,"144.00");assert.equal(b.detached,0)});
test("rebuilds derived keys rather than trusting input",()=>{const b=parseDocumentBackup(raw([{...e,workflowKey:"tampered"},q,issued]),day);assert.equal(b.documents[0].workflowKey,e.workflowKey)});
test("rejects missing, duplicated or invalid conversion sources",()=>{for(const ds of [[q,issued],[e,e,q,issued],[e,{...q,sourceRevision:5},issued],[e,{...q,sourceDocumentId:"i1"},issued],[e,q,{...issued,rootId:"q1"}]])assert.throws(()=>parseDocumentBackup(raw(ds),day))});
test("rejects inconsistent invoice amount, status, customer or tracker reference",()=>{for(const v of [{...paid,total:"150.00"},{...paid,customer:"Other"},{...paid,sourceDocumentId:"unknown"},{...paid,sourceRoot:"other"}])assert.throws(()=>parseDocumentBackup(raw(rows,[v]),day));assert.throws(()=>parseDocumentBackup(raw(rows,[]),day));assert.throws(()=>parseDocumentBackup(raw([e,q,i]),day))});
test("rejects malformed backup and examples",()=>{assert.throws(()=>parseDocumentBackup('{"schemaVersion":1,"invoices":[]}',day));assert.throws(()=>parseDocumentBackup(raw([{...e,document:{...d,example:true}}],[]),day));assert.throws(()=>parseDocumentBackup(" ".repeat(10*1024*1024+1),day));assert.throws(()=>parseDocumentBackup(raw([{...e,revision:-1}],[]),day))});
test("permits clearly detached legacy tracker lineage but disallows partial conflicting workflow",()=>{const b=parseDocumentBackup(raw([]),day);assert.equal(b.detached,1);assert.throws(()=>parseDocumentBackup(raw([e], [paid]),day));assert.throws(()=>mergeDocumentBackup([],b.invoices,parseDocumentBackup(raw(),day)))});
test("non-destructive merge rejects duplicates and allows independent records",()=>{const b=parseDocumentBackup(raw(),day);assert.throws(()=>mergeDocumentBackup(b.documents,b.invoices,b),/conflicts/);const other=parseDocumentBackup(raw([newDocument({...d,number:"E2"},"e2")],[]),day);assert.deepEqual(mergeDocumentBackup(b.documents,b.invoices,other),other);assert.equal(b.documents.length,3)});


test("linked item credit uses immutable source and complete schema 9 backup, not tracker-only JSON",()=>{
 const items=[{id:"0000",quantity:"0.5"}],plan=previewTrackedCredit(paid,issued,items);
 assert.equal(plan.amount,"49.50");
 const event={id:"c-linked",kind:"credit",date:day,confirmed:true,amount:plan.amount,linkedItems:items,reference:"CN-1",reason:"Partial return"};
 const next=addTrackedEvent(paid,event,day,{sourceDocument:issued});
 assert.deepEqual(next.events.at(-1).linkedItems,items);
 assert.throws(()=>addTrackedEvent(paid,event,day),/original issued invoice/);
 assert.throws(()=>addTrackedEvent(paid,{...event,amount:"50.00"},day,{sourceDocument:issued}),/differs/);
 assert.throws(()=>addTrackedEvent(paid,event,day,{sourceDocument:{...issued,trackerId:"elsewhere"}}),/does not match/);
 assert.throws(()=>addTrackedEvent(next,{...event,id:"c-other",reference:"CN-2",linkedItems:undefined},day,{sourceDocument:issued}),/mix/);
 const packed=makeDocumentBackup(rows,[next],day),parsed=JSON.parse(packed);
 assert.equal(parsed.schemaVersion,9);
 assert.deepEqual(parseDocumentBackup(packed,day).invoices[0].events,next.events);
 assert.throws(()=>parseDocumentBackup(JSON.stringify({...parsed,schemaVersion:6}),day),/version 9/);
 assert.throws(()=>parseDocumentBackup(JSON.stringify({...parsed,documents:[]}),day));
 parsed.invoices[0].events.at(-1).linkedItems[0].quantity="0.6";
 assert.throws(()=>parseDocumentBackup(JSON.stringify(parsed),day),/differs/);
});
test("linked item reversal restores quantity and must be the latest full amount",()=>{
 const items=[{id:"0001",quantity:"1"}],plan=previewTrackedCredit(t,issued,items);
 const e={id:"linked-1",kind:"credit",date:day,confirmed:true,amount:plan.amount,linkedItems:items,reference:"CN-A",reason:"Returned"};
 const credited=addTrackedEvent(t,e,day,{sourceDocument:issued});
 assert.throws(()=>previewTrackedCredit(credited,issued,items),/exceeds/);
 const rev={id:"reverse-1",kind:"credit-reversal",date:day,confirmed:true,amount:"1.00",reversesId:e.id};
 assert.throws(()=>addTrackedEvent(credited,rev,day,{sourceDocument:issued}),/in full/);
 const restored=addTrackedEvent(credited,{...rev,amount:plan.amount},day,{sourceDocument:issued});
 assert.equal(previewTrackedCredit(restored,issued,items).amount,plan.amount);
 const exported=creditRows(restored,e.id,day,issued);assert.equal(exported.items[1][0],"Materials");assert.equal(exported.items[1][4],plan.amount);assert.equal(exported.rows.find(x=>x[0]==="Net credit")[1],"USD 0.00");
 assert.equal(parseDocumentBackup(makeDocumentBackup(rows,[restored],day),day).invoices[0].events.length,2);
});

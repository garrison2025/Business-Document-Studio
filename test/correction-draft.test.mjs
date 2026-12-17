import {test} from "node:test";
import assert from "node:assert/strict";
import {newDocument,archiveRevision,duplicateDocument,prepareIssue} from "../src/core/documents.mjs";
import {makeDocumentBackup,parseDocumentBackup} from "../src/core/document-backup.mjs";
import {createTrackedInvoice,addTrackedEvent,voidTrackedInvoice,trackerSummary} from "../src/core/tracker.mjs";
import {checkCorrection,createCorrection,correctionContext,correctionLimit} from "../src/core/correction-draft.mjs";

const date="2025-01-10";
const d={kind:"invoice",currency:"USD",business:"Test",customer:"Test customer",issueDate:date,dueDate:date,number:"INV-42",discount:"0",shipping:"0",shippingRate:"0",style:"classic",notes:"Old note",inclusive:false,example:false,lines:[{description:"Test",quantity:"1",price:"1000",taxRate:"0"}]};
const saved=newDocument(d,"doc1");
const source={...saved,revision:1,status:"issued",trackerId:"tr1",history:archiveRevision(saved)};
const unpaid={...createTrackedInvoice(prepareIssue(saved,0,d),"tr1",date),sourceRoot:saved.id,sourceDocumentId:saved.id};
const paid=addTrackedEvent(unpaid,{id:"p",kind:"payment",amount:"300",date,confirmed:true},date);
const ledger=addTrackedEvent(paid,{id:"c",kind:"credit",amount:"200",reference:"CR-1",reason:"Test",date,confirmed:true},date);
const ctx=(l=ledger,s=source)=>correctionContext(s,s,l,date);
const backup=()=>makeDocumentBackup([source],[ledger],date,[],{library:[],quickDraft:null});

test("R02: note review never issues, voids, duplicates credits or changes the 500.00 balance",async()=>{
 const before=backup(),context=await ctx(),proposal=createCorrection(context,"Updated memo");
 const raw=JSON.stringify(proposal);
 assert.equal(proposal.status,"review-only");
 assert.equal(raw.includes(d.customer),false);
 assert.throws(()=>prepareIssue(proposal,1,d));
 assert.throws(()=>voidTrackedInvoice(ledger,2,{},date));
 assert.throws(()=>addTrackedEvent(ledger,ledger.events[1],date));
 assert.throws(()=>parseDocumentBackup(raw,date));
 const restored=parseDocumentBackup(before,date);
 assert.deepEqual(checkCorrection(await ctx(restored.invoices[0],restored.documents[0]),raw),{note:"Updated memo",ledgerChanged:false});
 assert.equal(backup(),before);
 assert.equal(trackerSummary([ledger],date)[0].due,"500.00");
 const copy=duplicateDocument(source,"copy",date);
 assert.equal(copy.document.number,"");assert.equal(copy.sourceDocumentId,null);assert.equal(copy.document.notes,"Old note");
});
test("Reject voids, unsupported originals, mismatched links, invalid events and stale tabs",async()=>{
 for(const s of [saved,{...source,voidInfo:{}},{...source,industryInput:{}},{...source,workOrderId:"linked"},{...source,advancePayment:{}}])await assert.rejects(ctx(ledger,s));
 for(const l of [null,{...ledger,status:"void"},{...ledger,sourceDocumentId:"wrong"},{...ledger,revision:3},{...ledger,total:"123"},{...ledger,events:[ledger.events[0],ledger.events[0]]}])await assert.rejects(ctx(l));
 await assert.rejects(correctionContext(source,{...source,revision:2},ledger,date));
});
test("Backup with same ID and total but different source fails; subsequent ledger events are flagged",async()=>{
 const raw=JSON.stringify(createCorrection(await ctx(),"Proposal"));
 const different=await ctx(ledger,{...source,document:{...d,notes:"Not the original"}});
 assert.throws(()=>checkCorrection(different,raw),/does not match/);
 const refund=addTrackedEvent(ledger,{id:"r",kind:"refund",amount:"50",reversesId:"p",date,confirmed:true},date);
 for(const l of [unpaid,paid,refund,{...ledger,events:[ledger.events[0],{...ledger.events[1],reference:"CR-2"}]}])
  assert.equal(checkCorrection(await ctx(l),raw).ledgerChanged,true);
});
test("Refuse empty, unmodified, oversized, malformed and extra fields",async()=>{
 const c=await ctx(),p=createCorrection(c,"Revised");
 for(const n of ["",d.notes,"x".repeat(5001),null,"a\0b"])assert.throws(()=>createCorrection(c,n));
 for(const raw of ["{","x".repeat(correctionLimit+1),backup(),JSON.stringify({...p,amount:"0"}),JSON.stringify({...p,status:"issued"}),JSON.stringify({...p,note:null}),JSON.stringify({...p,eventsHash:"bad"})])assert.throws(()=>checkCorrection(c,raw));
});

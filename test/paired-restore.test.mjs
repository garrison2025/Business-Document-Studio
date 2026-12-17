import assert from "node:assert/strict";
import {test} from "node:test";
import {newDocument,archiveRevision,convertDocument,reviseDocument,prepareIssue} from "../src/core/documents.mjs";
import {parseDocumentBackup,makeDocumentBackup} from "../src/core/document-backup.mjs";
import {addTrackedEvent,createTrackedInvoice,receiptFor,creditFor,trackerSummary} from "../src/core/tracker.mjs";
import {createCorrection,correctionContext} from "../src/core/correction-draft.mjs";
import {openArchive,appendSnapshot} from "../src/core/sealed-note-archive.mjs";
import {captureTrustedCheckpoint,planMemoRestore} from "../src/core/paired-restore.mjs";

const date="2025-03-02",w={library:[],quickDraft:null};
const data={kind:"invoice",currency:"USD",business:"Synthetic A",customer:"Synthetic B",issueDate:date,dueDate:date,number:"INV-7",discount:"0",shipping:"0",shippingRate:"0",style:"classic",notes:"Original",inclusive:false,example:false,lines:[{description:"Test",quantity:"1",price:"1000",taxRate:"0"}]};
const mk=(docs=[],invoices=[])=>makeDocumentBackup(docs,invoices,date,[],w);
const event=(i,id,kind,amount)=>addTrackedEvent(i,{id,kind,amount,reference:"Test-"+id,reason:"Synthetic",date,confirmed:true},date);
const sum=i=>trackerSummary([i],date)[0].due;
function inputs(converted=false){
 const estimate=converted?newDocument({...data,kind:"estimate",number:"EST-1"},"est"):null;
 const d=converted?reviseDocument(convertDocument(estimate,"invoice","doc",date),0,{...data,issueDate:date,dueDate:date}):newDocument(data,"doc");
 const source={...d,status:"issued",revision:d.revision+1,trackerId:"tr",history:archiveRevision(d)};
 const tr={...createTrackedInvoice(prepareIssue(d,d.revision,d.document),"tr",date),sourceRoot:d.rootId,sourceDocumentId:d.id};
 const ledger=event(event(tr,"p","payment","300"),"c","credit","200");
 const docs=[...(estimate?[estimate]:[]),source];
 return {estimate,source,ledger,docs,backupV3:mk(docs,[ledger])};
}
async function sample(converted=false,notes=["For review"]){
 const f=inputs(converted),ctx=await correctionContext(f.source,f.source,f.ledger,date);
 let a=await openArchive(f.source,f.ledger,date);
 for(const note of notes)a=await appendSnapshot(a.raw,{...f,date,expectedHead:a.head,proposal:JSON.stringify(createCorrection(ctx,note))});
 const memoArchive=a.raw,checkpoint=await captureTrustedCheckpoint({backupV3:f.backupV3,memoArchive},date);
 return {...f,memoArchive,checkpoint,head:a.head};
}
const stage=(f,more={})=>planMemoRestore({backupV3:f.backupV3,memoArchive:f.memoArchive,previousCheckpoint:f.checkpoint,date,currentV3:mk(),...more});
function modify(raw,fn){const x=JSON.parse(raw);fn(x);return JSON.stringify(x)}

test("fresh destination plans a normal backup copy and memo together without adding any ledger event",async()=>{
 const f=await sample(),v=await stage(f),i=v.plannedWorkspace.invoices[0];
 assert.equal(v.kind,"normal-original-copy-plus-memo");
 assert.equal(v.reviewNotes,1);
 assert.equal(v.createdIssuedSnapshotsFromLegacy,0);
 assert.equal(v.ledgerEdits,0);
 assert.equal(v.plannedWorkspace.invoices.length,1);
 assert.deepEqual(v.plannedWorkspace.documents,[f.source]);
 assert.deepEqual(i.events,f.ledger.events);
 assert.equal(sum(i),"500.00");
 assert.deepEqual(receiptFor(i,"p",date),receiptFor(f.ledger,"p",date));
 assert.deepEqual(creditFor(i,"c",date),creditFor(f.ledger,"c",date));
 assert.equal(v.memoHead,f.head);
});
test("matching existing original only stages memo, keeps destination's later $50 payment and its sealed prefix",async()=>{
 const f=await sample(),now=event(f.ledger,"plus","payment","50"),currentV3=mk(f.docs,[now]);
 const p=await stage(f,{currentV3});
 assert.equal(p.kind,"memo-only");
 assert.equal(p.plannedWorkspace,undefined);
 assert.equal(p.ledgerEdits,0);
 assert.equal(sum(parseDocumentBackup(currentV3,date).invoices[0]),"450.00");
 const truncated=await sample(false,[]),next=await sample(false,["For review","Later memo"]);
 await assert.rejects(stage(truncated,{currentV3,existingHead:f.head}),/truncated/);
 assert.equal((await stage(next,{currentV3,existingHead:f.head})).reviewNotes,2);
});
test("swapped files, no independent checkpoint, untrusted pair variants and patched archive are rejected",async()=>{
 const f=await sample(),other=await sample(false,["Other valid memo"]);
 await assert.rejects(stage(f,{previousCheckpoint:undefined}),/trusted/);
 await assert.rejects(stage(f,{memoArchive:f.backupV3}),/review-only memo archive/);
 await assert.rejects(stage(f,{memoArchive:other.memoArchive}),/no longer match/);
 await assert.rejects(stage(f,{memoArchive:modify(f.memoArchive,r=>r.entries[0].snapshot.notes="forged")}),/seal/);
 const forgery=modify(f.backupV3,r=>r.documents[0].history[0].document.notes="Invented legacy history");
 await assert.rejects(stage(f,{backupV3:forgery}),/does not match/);
 const unrelated=modify(f.backupV3,r=>r.documents.push(newDocument({...data,kind:"estimate"},"another")));
 await assert.rejects(stage(f,{backupV3:unrelated}),/no longer match/);
});
test("conflicting original, incomplete restore and ledger with same balance but forged event ID blocked",async()=>{
 const f=await sample();
 const changed={...f.source,document:{...f.source.document,notes:"Overwrite attempt"}};
 await assert.rejects(stage(f,{currentV3:mk([changed],[f.ledger])}),/Original differs|original differs/);
 const altered={...f.ledger,events:f.ledger.events.map((row,i)=>i===0?{...row,id:"DECOY"}:row)};
 assert.equal(sum(altered),"500.00");
 await assert.rejects(stage(f,{currentV3:mk(f.docs,[altered])}),/ledger conflicts/);
 const detached=mk([],[f.ledger]);
 await assert.rejects(stage(f,{currentV3:detached}),/Partial destination pair/);
});
test("plain converted invoice is paired only if complete existing estimate ancestry is unchanged",async()=>{
 const f=await sample(true);
 const p=await stage(f);
 assert.equal(p.plannedWorkspace.documents[1].sourceDocumentId,"est");
 assert.equal(p.plannedWorkspace.invoices[0].sourceRoot,"est");
 assert.equal(sum(p.plannedWorkspace.invoices[0]),"500.00");
 const broken=modify(f.backupV3,r=>r.documents.shift());
 await assert.rejects(stage(f,{backupV3:broken}),/workflow root/);
 assert.equal((await stage(f,{currentV3:f.backupV3})).kind,"memo-only");
 const different={...f.estimate,document:{...f.estimate.document,notes:"Pretends to be same estimate"}};
 await assert.rejects(stage(f,{currentV3:mk([different,f.source],[f.ledger])}),/Linked parent differs/);
 const unrelated=await sample();
 await assert.rejects(stage(f,{memoArchive:unrelated.memoArchive}),/Archive does not match/);
});

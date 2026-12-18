import assert from "node:assert/strict";
import test from "node:test";
import {newDocument,prepareIssue,reviseDocument,convertDocument} from "../src/core/documents.mjs";
import {createTrackedInvoice,voidTrackedInvoice,addTrackedEvent} from "../src/core/tracker.mjs";
import {createReplacementDraft,previewReplacementIssue,protectReplacementNumbers} from "../src/core/formal-replacement.mjs";
import {makeDocumentBackup,mergeDocumentBackup,parseDocumentBackup} from "../src/core/document-backup.mjs";
import {parseBackup} from "../src/core/backup.mjs";

const day="2026-12-18",prior="2026-12-10";
const originalData={kind:"invoice",currency:"USD",style:"classic",business:"Synthetic shop",customer:"Synthetic client",number:"QA-VOID-12",issueDate:prior,dueDate:day,discount:"0",shipping:"0",shippingRate:"0",notes:"Original snapshot preserved",inclusive:false,lines:[{description:"Synthetic work",quantity:"2",price:"50",taxRate:"5"}]};
const d=newDocument(originalData,"original"),pre=prepareIssue(d,0,d.document);
const l={...createTrackedInvoice(pre,"original-tracker",day),sourceDocumentId:d.id,sourceRoot:d.rootId};
const oldLedger=voidTrackedInvoice(l,0,{date:day,by:"Synthetic tester",reason:"Test canceled order"},day);
const old={...d,status:"issued",revision:1,trackerId:l.id,voidInfo:oldLedger.voidInfo};
const draft=createReplacementDraft(old,old,oldLedger,[old],"replacement",day,true);
const updated=reviseDocument(draft,0,{...draft.document,number:"QA-NEW-12",notes:"Synthetic update",lines:[{...draft.document.lines[0],price:"60"}]});
const review=previewReplacementIssue(updated,updated,updated.document,[old,updated],[oldLedger],day);
const formalReplacement={...updated.formalReplacement,issueAttestationDate:day};
const issued={...updated,status:"issued",revision:updated.revision+1,trackerId:"new-tracker",formalReplacement};
const issuedLedger={...createTrackedInvoice(review.data,issued.trackerId,day),sourceDocumentId:issued.id,sourceRoot:issued.rootId,formalReplacement};
const pair=[old,issued],rows=[oldLedger,issuedLedger],w={library:[],quickDraft:null};
const backup=(doc=pair,ledger=rows,workspace=w)=>makeDocumentBackup(doc,ledger,day,[],workspace);

test("new draft has a fresh independent workflow, blank number, untouched source and unchanged normal starting values",()=>{
 const before=JSON.stringify([old,oldLedger]);
 assert.equal(draft.id,draft.rootId);assert.equal(draft.sourceDocumentId,null);
 assert.notEqual(draft.rootId,old.rootId);assert.equal(draft.document.number,"");
 assert.equal(draft.document.lines[0].taxRate,"5");assert.equal(draft.formalReplacement.originalId,old.id);
 assert.equal(oldLedger.total,"105.00");assert.equal(review.data.total,"126.00");assert.equal(review.data.sourceRoot,draft.rootId);
 assert.equal(JSON.stringify([old,oldLedger]),before);
});
test("draft refuses missing attestation, stale source, duplicate, non-void, imported detached, conversions and any transactions",()=>{
 const run=(o=old,s=old,l=oldLedger,docs=[old],ok=true)=>createReplacementDraft(o,s,l,docs,"new-workflow",day,ok);
 assert.throws(()=>run(old,old,oldLedger,[old],false),/Confirm/);
 assert.throws(()=>run(old,{...old,revision:2}),/changed/);
 assert.throws(()=>run(old,old,oldLedger,[old,draft]),/already exists/);
 const active={...old,voidInfo:undefined};
 assert.throws(()=>run(active,active,l,[active]),/ordinary voided original/);
 assert.throws(()=>run(old,old,{...oldLedger,sourceRoot:"elsewhere"}),/ordinary voided original/);
 for(const kind of ["payment","credit","refund","credit-reversal"]){
  assert.throws(()=>run(old,old,{...oldLedger,events:[{kind}],revision:2}),/ordinary voided original/);
 }
 const e=newDocument({...originalData,kind:"estimate"},"estimate");
 const v={...convertDocument(e,"invoice","converted",day),...{status:"issued",revision:1,trackerId:l.id,voidInfo:old.voidInfo}};
 assert.throws(()=>run(v,v,{...oldLedger,sourceRoot:v.rootId,sourceDocumentId:v.id},[e,v]),/ordinary voided original/);
 assert.throws(()=>run(old,old,oldLedger,[old,{id:"next",priorProgressId:old.id}]),/linked workflow/);
 for(const added of [{industryInput:{}},{advancePayment:{}},{workOrderId:"work"},{formalReplacement:draft.formalReplacement}]){
  const v={...old,...added};assert.throws(()=>run(v,v,oldLedger,[v]),/ordinary voided original/);
 }
});
test("issue review revalidates the original, saved editor contents, uniqueness, and chronology",()=>{
 const run=(o=updated,n=updated,doc=updated.document,docs=[old,updated],ledgers=[oldLedger])=>previewReplacementIssue(o,n,doc,docs,ledgers,day);
 assert.throws(()=>run(updated,{...updated,revision:3}),/changed/);
 assert.throws(()=>run(updated,updated,{...updated.document,notes:"Unsaved edit"}),/Save changes/);
 assert.throws(()=>run(updated,updated,updated.document,[old,updated],[]),/ordinary voided original/);
 const reused=reviseDocument(updated,1,{...updated.document,number:"ｑａ－ｖｏｉｄ－１２",business:"Other synthetic business"});
 assert.throws(()=>run(reused,reused,reused.document),/already been used/);
 assert.throws(()=>run(updated,updated,updated.document,[old,updated],[oldLedger,{...oldLedger,number:"qa-new-12",business:"Different shop"}]),/already been used/);
 const early=reviseDocument(updated,1,{...updated.document,issueDate:prior});
 assert.throws(()=>run(early,early,early.document),/before|precede/);
});
test("V5 preserves the draft, reverse lookup and mirrored issued link; ordinary V3 layout unchanged",()=>{
 assert.equal(JSON.parse(backup([old],[oldLedger])).schemaVersion,3);
 const withDraft=parseDocumentBackup(backup([old,draft],[oldLedger]),day);
 assert.equal(withDraft.documents[1].formalReplacement.originalNumber,oldLedger.number);
 assert.equal(withDraft.invoices.length,1);
 const raw=backup(),parsed=parseDocumentBackup(raw,day);
 assert.equal(JSON.parse(raw).schemaVersion,5);assert.deepEqual(JSON.parse(raw).formalReplacements,[issued.id]);
 assert.deepEqual(parsed.documents[1].formalReplacement,parsed.invoices[1].formalReplacement);
 assert.deepEqual(parsed.documents.find(r=>r.id===parsed.documents[1].formalReplacement.originalId),old);
 assert.deepEqual(parsed.invoices[0].voidInfo,oldLedger.voidInfo);
 assert.deepEqual(parsed.invoices[0].events,[]);assert.deepEqual(parsed.invoices[1].events,[]);
 assert.throws(()=>mergeDocumentBackup(pair,rows,parsed,[],day,w),/conflicts/);
 assert.deepEqual(mergeDocumentBackup([],[],parsed,[],day,w).documents,parsed.documents);
});
test("tamper, orphan, cycle, partial downgrade, extra lineage property and unmirrored backups fail closed",()=>{
 const raw=backup(),parseWith=edit=>{const x=JSON.parse(raw);edit(x);return parseDocumentBackup(JSON.stringify(x),day)};
 const checks=[
  x=>{x.schemaVersion=3},x=>{x.schemaVersion=6},x=>{x.formalReplacements=[]},
  x=>{x.documents=x.documents.slice(1)},x=>{x.invoices=x.invoices.slice(1)},
  x=>{delete x.documents[1].formalReplacement},x=>{delete x.invoices[1].formalReplacement},
  x=>{x.documents[1].formalReplacement.originalId=issued.id},
  x=>{x.documents[1].formalReplacement.originalRevision++},
  x=>{x.documents[1].formalReplacement.issueAttestationDate=prior},
  x=>{x.documents[1].formalReplacement.extra=true},x=>{x.documents[1].document.number=oldLedger.number},
  x=>{x.documents[1].formalReplacement.originalNumber="WRONG";x.invoices[1].formalReplacement.originalNumber="WRONG"},
 ];
 for(const t of checks)assert.throws(()=>parseWith(t));
 assert.throws(()=>parseBackup(JSON.stringify({schemaVersion:1,invoices:rows}),day),/full workspace/);
 assert.throws(()=>backup([...pair,{...draft,id:"fork",rootId:"fork",workflowKey:JSON.stringify(["fork","invoice"])}]),/duplicate formal replacement/i);
});
test("the issued replacement has an independent ledger; later payment changes only it and cannot start a chain",()=>{
 const payment={id:"synthetic-payment",invoiceId:issuedLedger.id,kind:"payment",date:day,amount:"15.00",confirmed:true};
 const paid=addTrackedEvent(issuedLedger,payment,day),restored=parseDocumentBackup(backup(pair,[oldLedger,paid]),day);
 assert.equal(restored.invoices[1].events[0].amount,"15.00");assert.deepEqual(restored.invoices[0].events,[]);
 const v=voidTrackedInvoice(issuedLedger,0,{date:day,by:"Synthetic tester",reason:"Canceled replacement"},day);
 const voidReplacement={...issued,voidInfo:v.voidInfo};
 assert.doesNotThrow(()=>backup([old,voidReplacement],[oldLedger,v]));
 assert.throws(()=>createReplacementDraft(voidReplacement,voidReplacement,v,[old,voidReplacement],"chain",day,true),/ordinary voided original/);
 assert.throws(()=>protectReplacementNumbers(rows,[{...oldLedger,number:"ＱＡ－ＮＥＷ－１２",business:"Other shop"}]),/reserved/);
 assert.doesNotThrow(()=>protectReplacementNumbers([oldLedger],[{...oldLedger,business:"Other shop"}]));
});

test("released theme-only V4 stays V4; full replacement V5 restores its setting and rejects incompatible merges",()=>{
 const dark={...w,settings:{theme:"dark"}},light={...w,settings:{theme:"light"}};
 const themeRaw=backup([old],[oldLedger],dark);
 assert.equal(JSON.parse(themeRaw).schemaVersion,4);
 assert.deepEqual(parseDocumentBackup(themeRaw,day).settings,{theme:"dark"});
 const full=backup(pair,rows,dark);
 assert.equal(JSON.parse(full).schemaVersion,5);
 assert.deepEqual(parseDocumentBackup(full,day).settings,{theme:"dark"});
 assert.deepEqual(parseDocumentBackup(backup(pair,rows,w),day).settings,undefined);
 assert.throws(()=>mergeDocumentBackup([],[],parseDocumentBackup(full,day),[],day,light),/theme differs/);
 assert.deepEqual(mergeDocumentBackup([],[],parseDocumentBackup(full,day),[],day,dark).settings,{theme:"dark"});
 const broken=JSON.parse(full);broken.settings.replacement="bogus";
 assert.throws(()=>parseDocumentBackup(JSON.stringify(broken),day),/Invalid workspace theme/);
});

import assert from "node:assert/strict";
import {test} from "node:test";
import {archiveRevision,newDocument,prepareIssue,reviseDocument} from "../src/core/documents.mjs";
import {makeDocumentBackup,parseDocumentBackup} from "../src/core/document-backup.mjs";
import {addTrackedEvent,createTrackedInvoice,creditFor,receiptFor,trackerSummary} from "../src/core/tracker.mjs";
import {correctionContext,createCorrection} from "../src/core/correction-draft.mjs";
import {appendSnapshot,checkArchive,inspectLegacyV3,openArchive} from "../src/core/sealed-note-archive.mjs";

const date="2025-03-01",day="2025-03-02";
const asOf=day;
const data={kind:"invoice",currency:"USD",business:"Synthetic A",customer:"Synthetic B",issueDate:date,dueDate:day,number:"INV-01",discount:"0",shipping:"0",shippingRate:"0",style:"classic",notes:"Original issued text",inclusive:false,example:false,lines:[{description:"Test",quantity:"1",price:"1000",taxRate:"0"}]};
const event=(id,kind,amount,details={})=>({id,kind,amount,date,confirmed:true,reference:"QA-"+id,reason:"Synthetic",...details});
const add=(ledger,id,kind,amount,details)=>addTrackedEvent(ledger,event(id,kind,amount,details),asOf);
function fixture(first={...data},id="doc0",trackerId="inv0"){
 const a=newDocument(first,id);
 const link=prepareIssue(a,a.revision,a.document);
 const source={...a,status:"issued",revision:1,trackerId,history:archiveRevision(a)};
 const t=createTrackedInvoice(link,trackerId,asOf);
 const zero={...t,sourceDocumentId:source.id,sourceRoot:source.rootId};
 const ledger=add(add(zero,"p","payment","300"),"c","credit","200");
 return {source,ledger,date:asOf};
}
const create=({source,ledger})=>openArchive(source,ledger,asOf);
async function propose(f,note){return JSON.stringify(createCorrection(await correctionContext(f.source,f.source,f.ledger,f.date),note))}
async function append(a,f,note,opts={}){
 return appendSnapshot(a.raw,{...f,...opts,expectedHead:opts.expectedHead??a.head,proposal:await propose(f,note)});
}
const change=(x,cb)=>{const v=JSON.parse(x.raw);cb(v);return JSON.stringify(v)};
const backup=({source,ledger})=>makeDocumentBackup([source],[ledger],asOf,[],{library:[],quickDraft:null});

test("sealed review snapshots preserve the original document, unique number, prior entries and 500.00 receivable",async()=>{
 const f=fixture(),initial=structuredClone(f),a=await create(f);
 const b=await append(a,f,"First"),c=await append(b,f,"Second");
 const v=await checkArchive(c.raw,{...f,trustedHead:b.head});
 assert.equal(v.a.policy,"offline-review-not-issued");
 assert.deepEqual(v.a.original.snapshot,f.source.document);
 assert.equal(v.a.original.snapshot.number,f.ledger.number);
 assert.equal(v.a.original.id,f.source.id);
 assert.equal(v.a.original.trackerId,f.ledger.id);
 assert.deepEqual(v.a.entries.slice(0,1),JSON.parse(b.raw).entries);
 assert.deepEqual(v.a.entries.map(x=>x.snapshot.notes),["First","Second"]);
 assert.equal(v.head,c.head);
 assert.equal(trackerSummary([f.ledger],asOf)[0].due,"500.00");
 assert.deepEqual(receiptFor(f.ledger,"p",asOf),receiptFor(initial.ledger,"p",asOf));
 assert.deepEqual(creditFor(f.ledger,"c",asOf),creditFor(initial.ledger,"c",asOf));
 assert.deepEqual(f,initial);
 assert.equal(JSON.parse(a.raw).entries.length,0);
 assert.throws(()=>parseDocumentBackup(c.raw,asOf),/Unsupported/);
});
test("strict source binds exact original snapshot, document ID, displayed number, ledger identity and business",async()=>{
 const f=fixture(),a=await create(f);
 for(const other of [fixture({...data,number:"OTHER"}),fixture(data,"differentDoc"),fixture(data,"doc0","differentLedger"),fixture({...data,business:"Different"}),fixture({...data,notes:"Different"})]){
  await assert.rejects(checkArchive(a.raw,other),/Archive does not match/);
 }
 await assert.rejects(checkArchive(a.raw,{...f,ledger:{...f.ledger,sourceDocumentId:"bad"}}),/does not match/);
});
test("byte, row and forged history changes, duplicates, reorder, malformed JSON, and extra fields are rejected",async()=>{
 const f=fixture(),a=await create(f),b=await append(a,f,"One"),c=await append(b,f,"Two");
 const edits=[
  x=>x.entries[0].snapshot.notes="Altered",
  x=>x.entries[0].snapshot.currency="EUR",
  x=>x.entries[0].snapshot.lines[0].price="1",
  x=>x.entries[0].snapshot.business="New party",
  x=>x.entries[0].snapshot.lines[0].taxRate="20",
  x=>x.entries[0].seal="a".repeat(64),
  x=>x.entries.push(x.entries[0]),
  x=>x.entries.reverse(),
  x=>x.entries[1].ledgerCount=-1,
  x=>x.entries[1].ledgerSeal="0".repeat(64),
  x=>x.original.revision=2,
  x=>x.original.snapshot.notes="Replaced",
  x=>x.entries[0].official=true,
  x=>x.signed=true
 ];
 for(const edit of edits)await assert.rejects(checkArchive(change(c,edit),f));
 await assert.rejects(checkArchive("{",f),/Invalid/);
 await assert.rejects(append(c,f,"Two"),/already matches/);
});
test("same check point permits an exact extension, rejects truncation/forks and stale-tab expected heads",async()=>{
 const f=fixture(),a=await create(f),b=await append(a,f,"Branch one"),fork=await append(a,f,"Branch two");
 await assert.rejects(checkArchive(a.raw,{...f,trustedHead:b.head}),/truncated or diverges/);
 await assert.rejects(checkArchive(fork.raw,{...f,trustedHead:b.head}),/truncated or diverges/);
 await assert.rejects(append(b,f,"Stale tab",{expectedHead:a.head}),/Archive changed/);
 const c=await append(b,f,"Continue");
 assert.deepEqual((await checkArchive(c.raw,{...f,trustedHead:b.head})).a.entries.slice(0,1),JSON.parse(b.raw).entries);
});
test("later confirmed payment is allowed to extend the ledger, not to rewrite historical activity",async()=>{
 const f=fixture(),a=await create(f),b=await append(a,f,"First");
 const changed={...f,ledger:add(f.ledger,"p2","payment","50")};
 assert.equal((await checkArchive(b.raw,{...changed,trustedHead:b.head})).head,b.head);
 await assert.rejects(appendSnapshot(b.raw,{...changed,expectedHead:b.head,proposal:await propose(f,"Earlier note")}),/Tracker changed/);
 const c=await append(b,changed,"After payment");
 assert.deepEqual(JSON.parse(c.raw).entries.map(x=>x.ledgerCount),[2,3]);
 assert.equal(trackerSummary([changed.ledger],asOf)[0].due,"450.00");
 // Irrelevant balance equality does not excuse replacing a transaction identity or its reference.
 const replace={...f.ledger,events:f.ledger.events.map((e,i)=>i?e:{...e,id:"otherID"})};
 assert.equal(trackerSummary([replace],asOf)[0].due,"500.00");
 await assert.rejects(checkArchive(b.raw,{...f,ledger:replace}),/activity no longer matches/);
});
test("explicit entry and UTF-8 byte limits refuse before append and never prune an earlier snapshot",async()=>{
 const f=fixture(),a=await create(f),b=await append(a,f,"First");
 const limits={entries:1,bytes:2*1024*1024};
 const prior=b.raw;
 await assert.rejects(append(b,f,"Second",{limits}),/capacity/);
 assert.equal((await checkArchive(b.raw,{...f,limits})).head,b.head);
 const chars="记".repeat(100),full=await append(b,f,chars);
 const last=Buffer.byteLength(full.raw,"utf8");
 await assert.rejects(append(b,f,chars,{limits:{bytes:last-1}}),/capacity/);
 assert.equal((await append(b,f,chars,{limits:{bytes:last}})).head,full.head);
 assert.equal(b.raw,prior);
 await assert.rejects(openArchive(f.source,f.ledger,asOf,{bytes:1}),/capacity/);
 await assert.rejects(checkArchive(full.raw,{...f,limits:{bytes:full.raw.length}}),/byte limit/);
});
test("separate archive can cross the old 10-row limit and keep a 512-KiB-plus original",async()=>{
 const f=fixture(),a=await create(f);let next=a;
 for(let i=0;i<11;i++)next=await append(next,f,"Archive note "+i);
 assert.equal((await checkArchive(next.raw,f)).a.entries.length,11);
 assert.equal((await checkArchive(next.raw,f)).a.entries[0].snapshot.notes,"Archive note 0");
 const zero={description:"Z".repeat(500),quantity:"1",price:"0",taxRate:"0"};
 const wide=fixture({...data,lines:[...data.lines,...Array.from({length:960},()=>zero)]});
 assert.equal(wide.source.history.length,0); // Existing issuance already dropped the generated draft snapshot by byte cap.
 const base=await create(wide),fresh=await append(base,wide,"One");
 const intact=await checkArchive(fresh.raw,wide);
 assert.equal(intact.a.original.snapshot.lines.length,961);
 assert.equal(intact.a.entries[0].snapshot.lines.length,961);
 assert.ok(Buffer.byteLength(base.raw)>512*1024);
});
test("legacy v3 is read as unverified history only; it is never accepted as an archive or converted",async()=>{
 const f=fixture(),legacy=backup(f),info=inspectLegacyV3(legacy,asOf);
 assert.equal(info.kind,"legacy-read-only");
 assert.equal(info.archivedIssuedSnapshots,0);
 assert.deepEqual(info.historicalVersions,[{classification:"legacy-history-not-issued-proof",id:"doc0",revision:0}]);
 await assert.rejects(checkArchive(legacy,f),/Invalid/);
 assert.throws(()=>inspectLegacyV3((awaitless(f)),asOf),/version 3/);
 function awaitless({source,ledger}){return makeDocumentBackup([source],[ledger],asOf)}
});

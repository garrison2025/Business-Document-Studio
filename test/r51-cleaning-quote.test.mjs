import assert from "node:assert/strict";
import {test} from "node:test";
import {readFileSync} from "node:fs";
import {cleaningEstimatePath,cleaningLinkedQuotePath,industryRoutes} from "../src/core/industry-config.mjs";
import {canonicalIndustry,deriveIndustry,industryTargets,newIndustry,reviseIndustry} from "../src/core/industry-workflow.mjs";
import {industryRows} from "../src/core/industry.mjs";
import {newDocument,archiveRevision,prepareIssue} from "../src/core/documents.mjs";
import {createTrackedInvoice} from "../src/core/tracker.mjs";
import {makeDocumentBackup,parseDocumentBackup} from "../src/core/document-backup.mjs";
import {openArchive} from "../src/core/sealed-note-archive.mjs";
import {captureTrustedCheckpoint,planMemoRestore} from "../src/core/paired-restore.mjs";
import {serializeBrands} from "../src/core/company-brand-profiles.mjs";
import {formatR51RecoverySnapshot,validateR51RecoverySnapshot,r51GenerationStamp,R51_MARKER_KEY} from "../src/core/r51-recovery.mjs";
import {structuredDocx,structuredXlsx} from "../src/preview/structured-export.mjs";

const date="2026-12-19",workspace={library:[],quickDraft:null},v4={...workspace,settings:{theme:"dark"}};
const line=(category,description,quantity,price,source="manual")=>({category,description,quantity,price,source,taxRate:"0"});
const input={path:cleaningEstimatePath,number:"R51-SYNTHETIC",business:"QA cleaning service",customer:"Fictional workshop",date,target:"2026-12-31",currency:"USD",fields:{site:"Fictional reading room",cycle:"One-off",rooms:"3",area:"2",scope:"Rooms, windows and carpet only"},scope:"Synthetic repair assumptions, no extra service.",notes:"Synthetic R51, not a real record",mode:"items",lines:[line("rooms","Rooms","1","30","profile"),line("windows","Windows","4","8"),line("carpet","Carpet","2","25")],discount:"0",inclusive:false,progressTax:"0"};

function linked(){
 const estimate=reviseIndustry(newIndustry(input,"r51-source"),0,{...input,notes:"Revised synthetic scope"});
 const invoice=deriveIndustry(estimate,"/invoice/cleaning/","r51-existing-invoice",date);
 const first=deriveIndustry(estimate,cleaningLinkedQuotePath,"r51-quote",date);
 const quote=reviseIndustry(first,0,{...first.industryInput,number:"R51-PROPOSED-QUOTE",notes:"Synthetic updated proposed quote"});
 return {estimate,invoice,quote};
}
function sparseSnapshot(docs,generation=4){
 const stores={documents:docs.map(x=>[x.id,x]),invoices:[],operations:[],entries:[],workspace:[["legacyMigration",1]]};
 if(generation===5)stores.workspace.push([R51_MARKER_KEY,r51GenerationStamp()]);
 return {generation,date,stores};
}

test("R51 derives only a workspace-linked cleaning quote with real preserved items and no new published route",()=>{
 const {estimate,invoice,quote}=linked();
 const routeInventory=JSON.parse(readFileSync(new URL("../src/config/routes.json",import.meta.url)));
 assert.equal(routeInventory.length,84);
 assert.equal(industryRoutes.length,59);
 assert.ok(!routeInventory.some(r=>r.path===cleaningLinkedQuotePath));
 assert.ok(!industryRoutes.some(r=>r.path===cleaningLinkedQuotePath));
 assert.deepEqual(industryTargets(cleaningEstimatePath).map(r=>r.path),["/invoice/cleaning/",cleaningLinkedQuotePath]);
 assert.equal(industryTargets(cleaningLinkedQuotePath).length,0);
 assert.throws(()=>deriveIndustry(quote,"copy","r51-detached",date),/from its saved cleaning estimate/);
 assert.throws(()=>newIndustry(quote.industryInput,"r51-detached"),/from its saved cleaning estimate/);
 assert.equal(quote.kind,"quote");assert.equal(quote.status,"draft");assert.equal(quote.sourceRevision,1);
 assert.equal(quote.sourceDocumentId,estimate.id);assert.notEqual(quote.id,invoice.id);assert.notEqual(quote.id,estimate.id);
 assert.deepEqual(estimate.industryInput.fields,quote.industryInput.fields);
 assert.deepEqual(estimate.industryInput.lines,quote.industryInput.lines);
 assert.equal(quote.industryInput.currency,"USD");
 assert.deepEqual(canonicalIndustry(quote.industryInput).compiled.lines.map(r=>r.gross),["90.00","32.00","50.00"]);
 const data=industryRows(canonicalIndustry(quote.industryInput).compiled);
 assert.deepEqual(data.totals.at(-1),["Total","USD 172.00"]);
 assert.match(data.notice,/no acceptance or payment is implied/);
 assert.ok(structuredDocx(data).byteLength>1000);assert.ok(structuredXlsx(data).byteLength>1000);
});

test("R51 older archives emit unchanged schema versions and versioned quote archives restore whole links",()=>{
 const {estimate,invoice,quote}=linked();
 for(const [settings,expected] of [[workspace,3],[v4,4]]){
  const old=makeDocumentBackup([estimate,invoice],[],date,[],settings);
  assert.equal(JSON.parse(old).schemaVersion,expected);
  const oldRows=parseDocumentBackup(old,date);
  assert.deepEqual(oldRows.documents,[estimate,invoice]);
  assert.equal(makeDocumentBackup(oldRows.documents,oldRows.invoices,date,[],settings),old);
  const newer=makeDocumentBackup([estimate,invoice,quote],[],date,[],settings);
  const raw=JSON.parse(newer),parsed=parseDocumentBackup(newer,date);
  assert.equal(raw.schemaVersion,5);
  assert.deepEqual(parsed.settings,settings.settings);
  assert.deepEqual(parsed.documents,[estimate,invoice,quote]);assert.equal(parsed.invoices.length,0);
  assert.throws(()=>parseDocumentBackup(JSON.stringify({...raw,schemaVersion:4}),date),/newer backup format/);
 }
 assert.throws(()=>makeDocumentBackup([estimate,quote],[],date),/Export the full workspace/);
 const loose={...quote,rootId:quote.id,sourceDocumentId:null,sourceRevision:null,workflowKey:JSON.stringify([quote.id,"quote"])};
 assert.throws(()=>makeDocumentBackup([estimate,loose],[],date,[],v4),/must link/);
});

test("R51 complete snapshot includes original recovery, logo and memo raw data and stops if it cannot verify coverage",async()=>{
 const {estimate,invoice}=linked();
 const plain={...estimate.document,kind:"invoice",number:"R51-UNRELATED-QA-INVOICE",notes:"Original memo fixture"};
 const d=newDocument(plain,"r51-memo-original");
 const original={...d,status:"issued",revision:1,trackerId:"r51-memo-ledger",history:archiveRevision(d)};
 const track={...createTrackedInvoice(prepareIssue(d,0,d.document),"r51-memo-ledger",date),sourceRoot:d.rootId,sourceDocumentId:d.id};
 const opened=await openArchive(original,track,date);
 const s=sparseSnapshot([estimate,invoice,original]);
 s.stores.invoices.push([track.id,track]);
 s.stores.workspace.push(["preImport",makeDocumentBackup([estimate],[],date,[],v4)],["settings:theme:v1","dark"],
  ["companyBrandProfiles",serializeBrands([])],["companyBrandProfilesBeforeImport",serializeBrands([])],
  ["review-only-memo:v1:"+original.id,{archive:opened.raw,head:opened.head}]);
 const raw=formatR51RecoverySnapshot(s),parsed=JSON.parse(raw),checked=await validateR51RecoverySnapshot(raw,date);
 assert.deepEqual(parsed.stores,s.stores);
 assert.equal(checked.storeCount,5);assert.equal(checked.documents,3);assert.equal(checked.invoices,1);
 const recent=structuredClone(s);
 const row={key:"doc:one",time:123};
 recent.stores.workspace.push(["recent-saves:v1",[row,{key:"bol:two",time:234},{key:"quick",time:345}]]);
 const snapshot=formatR51RecoverySnapshot(recent);
 await validateR51RecoverySnapshot(snapshot,date);
 assert.deepEqual(JSON.parse(snapshot).stores.workspace,recent.stores.workspace);
 for(const invalid of [[row,row],[{...row,time:-1}],[{...row,key:"other:3"}],[{...row,note:"x"}],{},Array(101).fill(row)]){
  recent.stores.workspace.at(-1)[1]=invalid;
  assert.throws(()=>formatR51RecoverySnapshot(recent),/Invalid recent save/);
 }
 const unknown=structuredClone(s);unknown.stores.workspace.push(["unknown",3]);
 assert.throws(()=>formatR51RecoverySnapshot(unknown),/unrecognized workspace entry/);
 const missing=structuredClone(s);missing.stores.documents=missing.stores.documents.filter(([k])=>k!==original.id);
 missing.stores.invoices=[];
 await assert.rejects(validateR51RecoverySnapshot(formatR51RecoverySnapshot(missing),date),/original or ledger is not present/);
 const bigger=structuredClone(s);bigger.stores.workspace.find(([k])=>k==="preImport")[1]=" ".repeat(12*1024*1024);
 assert.throws(()=>formatR51RecoverySnapshot(bigger),/exceeds 12 MiB/);
});

test("R51 recovery backup does not create or accept a fake prior generation and emits a quote-capable main archive",async()=>{
 const {estimate,invoice,quote}=linked();
 const v=sparseSnapshot([estimate,invoice,quote],5);
 const raw=formatR51RecoverySnapshot(v),proof=await validateR51RecoverySnapshot(raw,date);
 assert.equal(JSON.parse(proof.mainBackup).schemaVersion,5);
 assert.deepEqual(parseDocumentBackup(proof.mainBackup,date).documents,[estimate,invoice,quote]);
 const oldWithQuote=sparseSnapshot([estimate,invoice,quote]);
 await assert.rejects(validateR51RecoverySnapshot(formatR51RecoverySnapshot(oldWithQuote),date),/unexpected cleaning quote/);
 v.stores.workspace=v.stores.workspace.filter(([k])=>k!==R51_MARKER_KEY);
 await assert.rejects(validateR51RecoverySnapshot(formatR51RecoverySnapshot(v),date),/does not match the cleaning quote workspace generation/);
});


test("R51 quote-bearing workspace may still pair an unrelated existing review memo without adding any ledger event",async()=>{
 const {estimate,invoice,quote}=linked();
 const plain={...estimate.document,kind:"invoice",number:"R51-UNRELATED-REREAD-INVOICE",notes:"Original memo fixture"};
 const d=newDocument(plain,"r51-paired-existing-original");
 const original={...d,status:"issued",revision:1,trackerId:"r51-paired-existing-ledger",history:archiveRevision(d)};
 const track={...createTrackedInvoice(prepareIssue(d,0,d.document),"r51-paired-existing-ledger",date),sourceRoot:d.rootId,sourceDocumentId:d.id};
 const opened=await openArchive(original,track,date);
 const backupV3=makeDocumentBackup([original,estimate,invoice,quote],[track],date,[],workspace);
 assert.equal(JSON.parse(backupV3).schemaVersion,5);
 const checkpoint=await captureTrustedCheckpoint({backupV3,memoArchive:opened.raw},date);
 const plan=await planMemoRestore({backupV3,memoArchive:opened.raw,previousCheckpoint:checkpoint,date,currentV3:makeDocumentBackup([],[],date,[],workspace)});
 assert.equal(plan.ledgerEdits,0);
 assert.equal(plan.createdIssuedSnapshotsFromLegacy,0);
 assert.deepEqual(plan.plannedWorkspace.documents.find(r=>r.id===quote.id),quote);
 assert.deepEqual(plan.plannedWorkspace.invoices,parseDocumentBackup(backupV3,date).invoices);
});

import {parseFullBackup,mergeFullBackup} from '../src/core/freight-workspace-backup.mjs';
import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {newDocument,convertDocument} from "../src/core/documents.mjs";
import {transitionQuote} from "../src/core/quote-lifecycle.mjs";
import {gateR51CompatibleTransaction,requireStableRowGeneration,r51GenerationStamp,R51_STORE_NAMES} from "../src/core/r51-storage-compat.mjs";
import {assertDocumentBackupSize,makeDocumentBackup,mergeDocumentBackup,parseDocumentBackup} from "../src/core/document-backup.mjs";

const day="2026-12-19", workspace={library:[],quickDraft:null,settings:{theme:"light"}};
const fixture={kind:"quote",currency:"USD",style:"classic",business:"Synthetic business only",customer:"Synthetic customer only",number:"QA-Q",issueDate:day,dueDate:day,discount:"0",shipping:"0",shippingRate:"0",notes:"",inclusive:false,example:false,lines:[{description:"Synthetic service",quantity:"1",price:"800",taxRate:"0"}]};
const draft=newDocument(fixture,"synthetic-quote-id"), details={date:day,by:"Synthetic confirmer",reference:"QA-only"};
const issued=transitionQuote(draft,0,"issued",details,day),accepted=transitionQuote(issued,1,"accepted",details,day);
const legacyDraft=convertDocument(draft,"invoice","legacy-draft-invoice",day),acceptedInvoice=convertDocument(accepted,"invoice","accepted-invoice",day);
// Version 0.22's writer could still read a V0.23 sent quote and link this exact issued revision.
const historical={...legacyDraft,sourceRevision:issued.revision};

test("ordinary workspace restore describes only known earlier issued quote links without blocking or writing at review",async()=>{
 const source=readFileSync(new URL("../src/preview/document-store.mjs",import.meta.url),"utf8");
 const start=source.indexOf("const importPreviews="),end=source.indexOf("function importDocumentBackup(",start);
 assert.ok(start>=0&&end>start);
 const guardStart=source.indexOf("const stableDocument="),guardEnd=source.indexOf("\nimport {newDocument",guardStart);
 assert.ok(guardStart>=0&&guardEnd>guardStart);
 const guard=source.slice(guardStart,guardEnd);
 let generation=5,enabled=false,snapshots=0;
 const preview=new Function("parseFullBackup","tx","workspaceStores","isCleaningLinkedQuote","snapshotForImport","mergeFullBackup","backupWorkspace","requireStableRowGeneration",guard+"\n"+source.slice(start,end)+"return previewDocumentImport;")(
   parseFullBackup,(_stores,mode,work)=>{
    assert.equal(mode,"readonly");
    const db={name:"bds-private-tracker",version:generation,objectStoreNames:{length:R51_STORE_NAMES.length,contains:n=>R51_STORE_NAMES.includes(n)}};
    const t={db,objectStore:n=>{assert.equal(n,"workspace");return {get:key=>key==="r51Generation"?r51GenerationStamp():enabled?{scope:"bds-stable-row-allocation",generation:6}:undefined};}};
    const req=(value,use)=>use(value);
    return new Promise(done=>gateR51CompatibleTransaction(t,req,()=>work(t,req,done)));
   },[],()=>false,
   (_t,_q,done)=>{snapshots++;done({documents:[],invoices:[],operations:[]},null);},mergeFullBackup,()=>workspace,requireStableRowGeneration);
 const text=readFileSync(new URL("../src/preview/studio.mjs",import.meta.url),"utf8");
 const first=text.indexOf('$("documentBackupFile").onchange=()=>{'),last=text.indexOf("\n};",first)+3;
 assert.ok(first>=0&&last>first);
 let commits=0,running,prompt,feedback;const input={files:[],value:""};
 new Function("$","documentAction","assertDocumentBackupSize","previewDocumentImport","today","describeReadOrPreviewError","confirm","backupImportMessage","importDocumentBackup","reviewBalances",text.slice(first,last))(
   ()=>input,work=>{running=work()},assertDocumentBackupSize,preview,()=>day,e=>e,msg=>{prompt=msg;return false;},msg=>{feedback=msg;},()=>{commits++},()=>"No posted balances");
 for(const [docs,warns] of [[[accepted,historical],true],[[accepted,acceptedInvoice],false],[[accepted,legacyDraft],false],[[draft,legacyDraft],false],[[issued,historical],false]]){
  const raw=makeDocumentBackup(docs,[],day,[],workspace);
  const summary=await preview(raw,day);
  assert.equal(summary.earlierIssuedQuoteLinks,warns?1:undefined);
  assert.equal(summary.documents,2);
  assert.deepEqual(parseDocumentBackup(raw,day).documents,docs);
  input.files=[{size:new TextEncoder().encode(raw).length,text:async()=>raw}];input.onchange();await running;
  assert.equal(prompt.includes("1 invoice record links to earlier issued quote versions"),warns);
  assert.equal(prompt.includes("Import keeps the original links, amounts, and payments."),warns);
  assert.doesNotMatch(prompt,/Synthetic (?:business|customer)|synthetic-quote-id|QA-only/);
  assert.match(feedback,/Import canceled\. No saved data changed/);
 }
 const stable=newDocument({...fixture,allocationMode:"stable-line-id-v1",lines:[{...fixture.lines[0],id:"synthetic-stable-row"}]},"synthetic-unrelated-stable-quote");
 const stableRaw=makeDocumentBackup([stable],[],day,[],workspace);
 const before=snapshots;
 await assert.rejects(preview(stableRaw,day),/Enable stable rows/);
 assert.equal(snapshots,before);
 generation=6;
 await assert.rejects(preview(stableRaw,day),/Missing verified stable-row marker/);
 assert.equal(snapshots,before);
 enabled=true;
 const recovered=await preview(stableRaw,day);
 assert.equal(recovered.documents,1);
 assert.equal(snapshots,before+1);
 assert.equal(commits,0);
});

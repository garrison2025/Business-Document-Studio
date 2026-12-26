import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {newDocument} from "../src/core/documents.mjs";
import {assertDocumentBackupSize,makeDocumentBackup,mergeDocumentBackup,parseDocumentBackup} from "../src/core/document-backup.mjs";

const day="2026-12-19", limit=12*1024*1024;
const workspace={library:[],quickDraft:null,settings:{theme:"light"}};
const size=raw=>new TextEncoder().encode(raw).byteLength;
const demoLines=Array.from({length:1000},(_,i)=>({description:"Synthetic line "+String(i+1).padStart(4,"0")+" "+("Allowed test detail ").repeat(23),quantity:"1",price:"1.25",taxRate:"0"}));
const b={kind:"invoice",currency:"USD",style:"classic",business:"QA-only sample builder",customer:"QA-only sample recipient",issueDate:day,dueDate:day,discount:"0",shipping:"0",shippingRate:"0",notes:"Synthetic audit data only",inclusive:false,lines:demoLines};
const demo=Array.from({length:24},(_,i)=>newDocument({...b,number:"QA-SYNTH-"+(i+1)},"audit-synth-"+(i+1)));
const small=newDocument({...b,lines:[{...demoLines[0],description:"é 中文"}],number:"SYNTH-BOUNDARY"},"synth-boundary");
const workspaceBackup=(documents)=>makeDocumentBackup(documents,[],day,[],workspace);
const tooLarge={message:"Document backup exceeds 12 MiB. Keep the original backup. No saved data changed."};
const large=workspaceBackup(demo.slice(0,20)),smallRaw=workspaceBackup([small]);
test("the previously blocked 20,000 saved lines round-trip exactly",()=>{
 assert.equal(size(large),10870997);
 const parsed=parseDocumentBackup(large,day);
 assert.equal(parsed.documents.length,20);
 assert.ok(parsed.documents.every(r=>r.document.lines.length===1000));
 const plan=mergeDocumentBackup([],[],parsed,[],day,workspace);
 assert.equal(makeDocumentBackup(plan.documents,plan.invoices,day,plan.operations,workspace),large);
});
test("12 MiB is inclusive; an extra multibyte UTF-8 byte is rejected before parsing",()=>{
 const padded=smallRaw+" ".repeat(limit-size(smallRaw));
 assert.equal(size(padded),limit);
 assert.deepEqual(parseDocumentBackup(padded,day).documents,[small]);
 const oneByteOver=padded.slice(0,-1)+"é";
 assert.equal(size(oneByteOver),limit+1);
 assert.throws(()=>parseDocumentBackup(oneByteOver,day),tooLarge);
 assert.doesNotThrow(()=>assertDocumentBackupSize(limit));
 assert.throws(()=>assertDocumentBackupSize(limit+1),tooLarge);
});
test("combined preflight and export never emit an unrestorable oversized workspace",()=>{
 const parsed=parseDocumentBackup(large,day);
 assert.throws(()=>workspaceBackup(demo),tooLarge);
 assert.throws(()=>mergeDocumentBackup(demo.slice(20),[],parsed,[],day,workspace),tooLarge);
 assert.equal(parsed.documents.length,20);
 assert.equal(demo.slice(20).length,4);
});
for(const version of [1,2,3,4])test("normal backup version "+version+" remains readable",()=>{
 const n={type:"bds-document-library",schemaVersion:version,documents:[small],invoices:[],...(version>=2?{operations:[]}:{}),...(version>=3?{library:[],quickDraft:null}:{}),...(version>=4?{settings:{theme:"light"}}:{})};
 assert.deepEqual(parseDocumentBackup(JSON.stringify(n),day).documents,[small]);
});
test("malformed JSON, unsupported V5 and invalid record graph are rejected",()=>{
 assert.throws(()=>parseDocumentBackup("{",day),SyntaxError);
 const newer=JSON.parse(smallRaw); newer.schemaVersion=5;
 assert.throws(()=>parseDocumentBackup(JSON.stringify(newer),day),/Unsupported document backup format/);
 const bad=JSON.parse(smallRaw);bad.documents[0].rootId="wrong-root";
 assert.throws(()=>parseDocumentBackup(JSON.stringify(bad),day),/Invalid conversion identity/);
});
test("actual studio chooser checks file size before read, and permits preview of the 10.87 MB backup",async()=>{
 const s=readFileSync(new URL("../src/preview/studio.mjs",import.meta.url),"utf8");
 const start=s.indexOf('$("documentBackupFile").onchange=()=>{'),end=s.indexOf("\n};",start)+3;
 assert.ok(start>=0&&end>start);
 let reads=0, previews=0, confirms=0, commits=0,running,last;
 const node={files:[],value:""};
 const boot=new Function("$","documentAction","assertDocumentBackupSize","previewDocumentImport","today","describeReadOrPreviewError","confirm","backupImportMessage","importDocumentBackup","reviewBalances",s.slice(start,end));
 boot(()=>node,action=>{running=action();},assertDocumentBackupSize,async(raw,date)=>{previews++;return {documents:parseDocumentBackup(raw,date).documents.length};},()=>day,e=>e,()=>{confirms++;return false;},msg=>{last=msg;},()=>{commits++;},()=>"No posted balances");
 node.files=[{size:limit+1,text:async()=>{reads++;return large;}}];node.onchange();
 await assert.rejects(running,tooLarge);
 assert.deepEqual([reads,previews,confirms,commits],[0,0,0,0]);
 node.files=[{size:size(large),text:async()=>{reads++;return large;}}];node.onchange();
 await running;
 assert.deepEqual([reads,previews,confirms,commits],[1,1,1,0]);
 assert.match(last,/canceled.*No saved data changed/i);
});

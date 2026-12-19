import test from "node:test";
import assert from "node:assert/strict";
import {newDocument} from "../src/core/documents.mjs";
import {makeDocumentBackup,mergeDocumentBackup,parseDocumentBackup} from "../src/core/document-backup.mjs";

const day="2026-12-19";
const saved=newDocument({kind:"invoice",currency:"USD",style:"classic",business:"Synthetic issuer",customer:"Synthetic customer",number:"SYNTH-ATTACH",issueDate:day,dueDate:day,discount:"0",shipping:"0",shippingRate:"0",notes:"The word attachments is allowed in plain text.",inclusive:false,lines:[{description:"Synthetic service",quantity:"1",price:"1.25",taxRate:"0"}]},"synth-attach");
const workspace={library:[],quickDraft:null,settings:{theme:"light"}};
const backup=version=>({type:"bds-document-library",schemaVersion:version,documents:[structuredClone(saved)],invoices:[],...(version>=2?{operations:[]}:{}),...(version>=3?{library:[],quickDraft:null}:{}),...(version>=4?{settings:{theme:"light"}}:{})});
const choices=[
 ["archive",a=>a],["record",a=>a.documents[0]],["document",a=>a.documents[0].document],["line",a=>a.documents[0].document.lines[0]]
];
for(const [name,at] of choices)test("restore preview rejects unsupported file attachments at "+name+" without changing data",()=>{
 const input=backup(4);
 at(input).attachments=[{id:"synth-only",name:"SYNTH.txt",mime:"text/plain",dataBase64:"eA=="}];
 assert.throws(()=>parseDocumentBackup(JSON.stringify(input),day),{message:"File attachments cannot be restored by this version. Keep the original backup. No saved data changed."});
 assert.deepEqual(parseDocumentBackup(JSON.stringify(backup(4)),day).documents,[saved]);
});
for(const version of [1,2,3,4])test("ordinary version "+version+" backup preserves record and can preview merge",()=>{
 const incoming=parseDocumentBackup(JSON.stringify(backup(version)),day);
 assert.deepEqual(incoming.documents,[saved]);
 assert.equal(incoming.documents[0].document.notes,"The word attachments is allowed in plain text.");
 assert.doesNotThrow(()=>mergeDocumentBackup([],[],incoming,[],day,workspace));
});
test("ordinary workspace export still emits the same version-four format",()=>{
 const raw=makeDocumentBackup([saved],[],day,[],workspace);
 assert.deepEqual(JSON.parse(raw),backup(4));
});

import test from "node:test";import assert from "node:assert/strict";
import {party,catalog} from "../src/core/library.mjs";
import {makeDocumentBackup,parseDocumentBackup,mergeDocumentBackup} from "../src/core/document-backup.mjs";
import {newDocument} from "../src/core/documents.mjs";
const day="2026-12-15",d={kind:"invoice",currency:"USD",style:"classic",business:"Acme",customer:"Client",number:"DRAFT",issueDate:day,dueDate:day,discount:"0",shipping:"0",shippingRate:"0",notes:"",inclusive:false,example:false,lines:[{description:"Service",quantity:"1",price:"50",taxRate:"0"}]},entries=[party("business","Acme"),party("customer","Client"),catalog(d.lines[0],"USD")],w={library:entries,quickDraft:d},empty={library:[],quickDraft:null};
test("schema3 roundtrip retains shortcuts and saved quick draft, not a new invoice",()=>{const raw=makeDocumentBackup([],[],day,[],w),p=parseDocumentBackup(raw,day);assert.equal(JSON.parse(raw).schemaVersion,3);assert.deepEqual(p.library,entries);assert.deepEqual(p.quickDraft,d);assert.equal(p.documents.length,0);assert.equal(p.invoices.length,0);assert.deepEqual(mergeDocumentBackup([],[],p,[],day,empty),p);});
test("old v1 and v2 restore with no added data",()=>{for(const raw of [JSON.stringify({type:"bds-document-library",schemaVersion:1,documents:[],invoices:[]}),makeDocumentBackup([],[],day)]){const p=parseDocumentBackup(raw,day);assert.deepEqual(p.library,[]);assert.equal(p.quickDraft,null);}});
test("shortcut keys, duplicate entries, example and invalid draft rejected",()=>{for(const v of [{library:[{...entries[0],key:"tamper"}],quickDraft:null},{library:[entries[0],entries[0]],quickDraft:null},{library:entries,quickDraft:{...d,example:true}},{library:entries,quickDraft:{...d,dueDate:"2026-12-14"}},{library:entries,quickDraft:undefined}])assert.throws(()=>makeDocumentBackup([],[],day,[],v));});
test("merge refuses conflicts without replacing existing draft or shortcuts",()=>{const p=parseDocumentBackup(makeDocumentBackup([newDocument(d,"doc1")],[],day,[],w),day);assert.throws(()=>mergeDocumentBackup([],[],p,[],day,{library:[entries[1]],quickDraft:null}),/conflicts/);assert.throws(()=>mergeDocumentBackup([],[],p,[],day,{library:[],quickDraft:d}),/quick draft/);assert.equal(p.documents.length,1);});
test("restore refuses unsupported attachments before canonicalization drops them",()=>{
 const raw=makeDocumentBackup([newDocument(d,"doc1")],[],day,[],w);
 const archive=JSON.parse(raw),fixture=[{id:"test-attachment",documentId:"doc1",mime:"image/png",size:1,blob:"AA=="}];
 for(const location of [x=>x,x=>x.documents[0],x=>x.documents[0].document,x=>x.quickDraft]){
  const x=structuredClone(archive);location(x).attachments=fixture;
  assert.throws(()=>parseDocumentBackup(JSON.stringify(x),day),/File attachments cannot be restored.+No saved data changed/);
 }
 assert.deepEqual(parseDocumentBackup(raw,day).quickDraft,d);
 const v4=makeDocumentBackup([newDocument(d,"doc1")],[],day,[],{...w,settings:{theme:"dark"}});
 assert.deepEqual(parseDocumentBackup(v4,day).settings,{theme:"dark"});
 assert.throws(()=>parseDocumentBackup(JSON.stringify({...JSON.parse(v4),attachments:fixture}),day),/File attachments cannot be restored/);
});

test("shortcut contact data roundtrips in schema 6",()=>{const entry=party("customer","Client",{customerAddress:"1 Main St",customerEmail:"client@example.com",businessPhone:"never"});const raw=makeDocumentBackup([],[],day,[],{library:[entry],quickDraft:null});assert.equal(JSON.parse(raw).schemaVersion,6);assert.deepEqual(parseDocumentBackup(raw,day).library,[entry]);assert.equal(entry.businessPhone,undefined);assert.equal(entry.customerAddress,"1 Main St")});

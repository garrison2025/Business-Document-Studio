import test from "node:test";import assert from "node:assert/strict";import {newDocument,reviseDocument,convertDocument,duplicateDocument,prepareIssue} from "../src/core/documents.mjs";
const day="2026-12-15",d={kind:"estimate",currency:"USD",style:"classic",business:"Acme",customer:"Client",number:"E1",issueDate:day,dueDate:"2027-01-14",discount:"15",shipping:"0",shippingRate:"0",notes:"scope",inclusive:false,example:false,lines:[{description:"Labor",quantity:"1",price:"100",taxRate:"10"},{description:"Materials",quantity:"1",price:"50",taxRate:"0"}]};
test("conversion creates new ID, keeps root and source revision, clears number and preserves source",()=>{const a=newDocument(d,"e1"),b=convertDocument(a,"quote","q1",day),c=convertDocument(b.kind==="quote"?reviseDocument(b,0,{...b.document,number:"Q1"}):b,"invoice","i1",day),direct=convertDocument(a,"invoice","i2",day);assert.equal(c.rootId,a.id);assert.equal(c.sourceDocumentId,b.id);assert.equal(c.sourceRevision,1);assert.equal(c.document.number,"");assert.equal(c.workflowKey,direct.workflowKey);assert.equal(a.document.number,"E1");assert.deepEqual(c.document.lines,d.lines);assert.equal(c.document.discount,"15")});
test("revision checks and type restrictions",()=>{const a=newDocument(d,"e1");assert.throws(()=>reviseDocument(a,1,d),/another tab/);assert.throws(()=>reviseDocument(a,0,{...d,kind:"quote"}));assert.throws(()=>reviseDocument({...a,status:"issued"},0,d));assert.throws(()=>newDocument({...d,example:true},"e2"));assert.throws(()=>convertDocument(a,"estimate","e2",day))});
test("independent copy detaches lineage and number",()=>{const a=newDocument(d,"e1"),b=duplicateDocument(a,"e2",day);assert.equal(b.rootId,"e2");assert.equal(b.sourceDocumentId,null);assert.equal(b.document.number,"");assert.notEqual(a.workflowKey,b.workflowKey)});
test("issue requires exact saved invoice and returns canonical total and lineage",()=>{const a=newDocument(d,"e1"),b=convertDocument(a,"invoice","i1",day);assert.throws(()=>prepareIssue(b,0,b.document));const c=reviseDocument(b,0,{...b.document,number:"INV1"});assert.throws(()=>prepareIssue(c,1,{...c.document,discount:"0"}),/Save changes/);const i=prepareIssue(c,1,c.document);assert.equal(i.total,"144.00");assert.equal(i.sourceRoot,"e1");assert.equal(i.sourceDocumentId,"i1");assert.throws(()=>prepareIssue({...c,status:"issued"},1,c.document))});

test("optional party details survive conversion, revision and restore; old drafts stay unchanged",async()=>{
 const {cleanDocument,restoreDocumentRevision}=await import("../src/core/documents.mjs");
 const original=cleanDocument(d);assert.deepEqual(cleanDocument({...d,businessAddress:"",customerContact:"  "}),original);
 const enriched={...d,businessAddress:"1 Test Street",businessContact:"qa@example.invalid",customerAddress:"2 Test Avenue",customerContact:"+1 555 0100",purchaseOrderNumber:"00042"};
 const a=newDocument(enriched,"details1"),b=convertDocument(a,"invoice","details2",day);
 assert.equal(b.document.purchaseOrderNumber,"00042");assert.equal(b.document.customerAddress,"2 Test Avenue");assert.equal(duplicateDocument(a,"details3",day).document.businessContact,"qa@example.invalid");
 const changed=reviseDocument(a,0,{...a.document,businessAddress:"New address"});
 assert.equal(restoreDocumentRevision(changed,1,0).document.businessAddress,"1 Test Street");
 assert.throws(()=>cleanDocument({...d,purchaseOrderNumber:"x".repeat(65)}),/purchase order/);
 assert.throws(()=>cleanDocument({...d,businessContact:"a\nb"}),/business contact/);
 assert.equal(cleanDocument({...d,businessAddress:" <test> "}).businessAddress,"<test>");
});

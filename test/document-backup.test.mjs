import test from "node:test";import assert from "node:assert/strict";import {createTrackedInvoice} from "../src/core/tracker.mjs";import {parseBackup,mergeBackup} from "../src/core/backup.mjs";
const day="2026-12-15",d={kind:"invoice",confirmed:true,business:"Acme",customer:"Client",number:"I1",currency:"USD",total:"100.00",issueDate:day,dueDate:day};
const a={...createTrackedInvoice(d,"i1",day),sourceRoot:"root1",sourceDocumentId:"doc1"},b={...a,id:"i2",number:"I2",sourceDocumentId:"doc2"};
const pack=invoices=>JSON.stringify({schemaVersion:1,invoices});
test("tracker backup preserves lineage and rejects duplicate workflow",()=>{const rows=parseBackup(pack([a]),day);assert.equal(rows[0].sourceRoot,"root1");assert.equal(rows[0].sourceDocumentId,"doc1");assert.throws(()=>parseBackup(pack([a,b]),day));assert.throws(()=>mergeBackup(rows,parseBackup(pack([b]),day)));assert.throws(()=>parseBackup(pack([{...a,sourceDocumentId:undefined}]),day))});

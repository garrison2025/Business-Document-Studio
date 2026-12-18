import test from 'node:test';
import assert from 'node:assert/strict';
import {cleanDocument,newDocument,calculate} from '../src/core/documents.mjs';
import {makeDocumentBackup,parseDocumentBackup} from '../src/core/document-backup.mjs';
import {invoice} from '../src/core/calculations.mjs';
import {makeFormulaXlsx,formulaCompatible,makeDocx,makeXlsx} from '../src/preview/exports.mjs';
import {makePdf} from '../src/preview/pdf.mjs';
const date='2026-12-18',a={id:'0000',description:'Taxable',quantity:'1',price:'.05',taxRate:'10'},b={id:'0001',description:'Exempt',quantity:'1',price:'.05',taxRate:'0'};
const d={kind:'invoice',style:'classic',currency:'USD',business:'Fictional service',customer:'QA customer',number:'QA-1',issueDate:date,dueDate:date,discount:'.01',shipping:'0',shippingRate:'0',notes:'',inclusive:false,example:false,lines:[a,b],businessAddress:'100 Fictional Street',customerEmail:'qa@example.invalid'};
test('stable IDs preserve rounding when moving taxable and exempt lines; duplicate IDs rejected',()=>{
 const original=cleanDocument(d),moved=cleanDocument({...d,lines:[b,a]});
 assert.equal(calculate(original).total,'0.09');assert.equal(calculate(moved).total,'0.09');
 assert.throws(()=>cleanDocument({...d,lines:[a,{...b,id:a.id}]}),/Duplicate/);
 const s=invoice({lines:moved.lines,discount:moved.discount,details:true});
 assert.ok(formulaCompatible(moved)); assert.ok(makeFormulaXlsx(moved,s).length>1000);
});
test('extended backup round trip retains contact and line identities and refuses older schemas',()=>{
 const raw=makeDocumentBackup([newDocument(d,'draft')],[],date);
 assert.equal(JSON.parse(raw).schemaVersion,6);
 assert.deepEqual(parseDocumentBackup(raw,date).documents[0].document,cleanDocument(d));
 assert.throws(()=>parseDocumentBackup(JSON.stringify({...JSON.parse(raw),schemaVersion:2}),date),/require backup version 6/);
});
test('contact details are present in PDF, ordinary Word and Excel exports',()=>{
 const doc=cleanDocument(d),s=invoice({lines:doc.lines,discount:doc.discount,details:true});
 for(const bytes of [makeDocx(doc,s),makeXlsx(doc,s),makePdf(doc,s)])assert.ok(Buffer.from(bytes).includes(Buffer.from('100 Fictional Street')));
});

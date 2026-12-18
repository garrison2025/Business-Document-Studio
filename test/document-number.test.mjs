import test from "node:test";
import assert from "node:assert/strict";
import {nextDocumentNumber} from "../src/core/document-number.mjs";
const d=(kind,business,number)=>({kind,document:{business,number}});
const blank={kind:"invoice",business:"Acme",number:""};
test("next number includes shared generic/industry drafts, history, void register and imported invoices",()=>{
 const docs=[d("invoice"," ACME ","INV-002"),{...d("invoice","ACME","custom"),industryHistory:[{input:{business:"acme",number:"INV-007"}}]},d("invoice","Other","INV-999"),d("quote","Acme","INV-999")];
 const invoices=[{business:"Acme",number:"INV-009",voidInfo:{}},{business:"Other",number:"INV-011",formalReplacement:{}}];
 assert.equal(nextDocumentNumber(blank,docs,invoices),"INV-012");
 assert.equal(nextDocumentNumber({...blank,business:"other"},docs,invoices),"INV-1000");
});
test("estimate and quote sequences independent; reject changing a nonblank number",()=>{
 assert.equal(nextDocumentNumber({...blank,kind:"estimate"},[d("estimate","Acme","EST-002")],[]),"EST-003");
 assert.equal(nextDocumentNumber({...blank,kind:"quote"},[],[]),"QUO-001");
 assert.throws(()=>nextDocumentNumber({...blank,number:"custom"},[],[]),/Clear/);
 assert.throws(()=>nextDocumentNumber({...blank,business:" "},[],[]),/business name/);
});

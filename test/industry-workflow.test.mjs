import test from "node:test";import assert from "node:assert/strict";
import {industryRoutes,profiles} from "../src/core/industry-config.mjs";
import {newIndustry,reviseIndustry,deriveIndustry,industryTargets,canonicalIndustry} from "../src/core/industry-workflow.mjs";
import {makeDocumentBackup,parseDocumentBackup} from "../src/core/document-backup.mjs";
import {prepareIssue} from "../src/core/documents.mjs";
import {createTrackedInvoice} from "../src/core/tracker.mjs";
const day="2026-12-15",input={path:"/estimate/auto-repair/",number:"E1",business:"Shop",customer:"Client",date:day,target:day,currency:"USD",scope:"Repair scope",notes:"notes",mode:"items",discount:"0",inclusive:false,progressTax:"0",progress:{},fields:{vin:"QA-VIN",vehicle:"QA vehicle"},lines:[{category:"labor",description:"Labor",quantity:"3",price:"19.99",taxRate:"8.25",source:"manual"}]};
test("all approved industry routes persist original fields with canonical amounts",()=>{for(const r of industryRoutes){const p=profiles[r.industry],v=newIndustry({...input,path:r.path,lines:[{...input.lines[0],category:p.charges[0][0]}]},"d1");assert.equal(v.document.kind,r.kind);assert.equal(canonicalIndustry(v.industryInput).compiled.totals.total,"64.92");assert.equal(v.industryInput.path,r.path)}});
test("industry conversion retains VIN, source ID, quantity and blank new number",()=>{const e=newIndustry(input,"e1"),i=deriveIndustry(e,"/invoice/auto-repair/","i1",day);assert.equal(i.industryInput.fields.vin,"QA-VIN");assert.equal(i.document.number,"");assert.equal(i.rootId,"e1");assert.equal(i.sourceDocumentId,"e1");assert.equal(i.document.lines[0].price,"19.99");assert.throws(()=>deriveIndustry(e,"/invoice/plumbing/","i2",day));assert.equal(industryTargets("/estimate/fence/").length,0);assert.throws(()=>reviseIndustry(e,1,input))});
test("derived roof quantity survives conversion and tracker projection",()=>{const e=newIndustry({...input,path:"/estimate/roofing/",fields:{area:"1000",waste:"10"},lines:[{...input.lines[0],category:"material",source:"roof-area",price:"2",taxRate:"0"}]},"e1");const i=deriveIndustry(e,"/invoice/roofing/","i1",day);assert.equal(i.document.lines[0].quantity,"1100");assert.equal(i.industryInput.lines[0].source,"roof-area");assert.equal(canonicalIndustry(i.industryInput).compiled.totals.total,"2200.00")});
test("industry backup preserves complete inputs and rejects tampered projections",()=>{const e=newIndustry(input,"e1"),i0=deriveIndustry(e,"/invoice/auto-repair/","i1",day),i=reviseIndustry(i0,0,{...i0.industryInput,number:"I1"}),issued={...i,status:"issued",revision:2,trackerId:"t1"},t={...createTrackedInvoice(prepareIssue(i,1,i.document),"t1",day),sourceRoot:"e1",sourceDocumentId:"i1"};const b=parseDocumentBackup(makeDocumentBackup([e,issued],[t],day),day);assert.equal(b.documents[1].industryInput.fields.vin,"QA-VIN");assert.throws(()=>makeDocumentBackup([e,{...issued,industryInput:{...issued.industryInput,lines:[{...issued.industryInput.lines[0],price:"20"}]}}],[t],day));});

test("industry line discount survives canonical projection and conversion",()=>{const e=newIndustry({...input,discount:"5",lines:[{...input.lines[0],quantity:"2",price:"50",taxRate:"10",lineDiscount:"10"}]},"e-discount");assert.equal(canonicalIndustry(e.industryInput).compiled.totals.total,"93.50");assert.equal(e.document.lines[0].lineDiscount,"10");const i=deriveIndustry(e,"/invoice/auto-repair/","i-discount",day);assert.equal(i.document.lines[0].lineDiscount,"10");assert.equal(canonicalIndustry(i.industryInput).compiled.totals.total,"93.50");assert.throws(()=>newIndustry({...input,lines:[{...input.lines[0],lineDiscount:"999"}]},"bad"));});

test("logo conversion, backup and explicit removal",()=>{
 const logo="iVBORw0KGgoAAAANSUhEUgAAAFAAAAAoCAYAAABpYH0BAAAAcUlEQVR4nO3QQQ3CQABE0YIQdKCgolFQHRhpDeyF/oTNJu8d5zT52wYANz1G4/Haz38f+cX7+xn+nuE5+8DqBIwEjASMBIwEjASMBIwEjASMBIwEjASMBIwEjASMBIwEjASMBIwEjASMBIwEBAAAWM4Fv6AEMp/pjk8AAAAASUVORK5CYII=",e=newIndustry({...input,logo},"est-logo"),i=deriveIndustry(e,"/invoice/auto-repair/","inv-logo",day);
 assert.equal(i.document.logo,logo);
 const {logo:ignored,...clear}=i.industryInput,r=reviseIndustry(i,0,clear);
 const b=parseDocumentBackup(makeDocumentBackup([e,r],[],day),day);
 assert.equal(b.documents[0].industryInput.logo,logo);assert.equal(b.documents[1].document.logo,undefined);
 const damaged=JSON.parse(makeDocumentBackup([e],[],day));damaged.documents[0].industryInput.logo="AAAA";
 assert.throws(()=>parseDocumentBackup(JSON.stringify(damaged),day),/Invalid PNG logo/);
});

test("industry document stable IDs keep minor-unit total and survive backup",()=>{
 const a={...input.lines[0],id:"0000",description:"Taxable",quantity:"1",price:".05",taxRate:"10"},b={...a,id:"0001",description:"Exempt",taxRate:"0"};
 const d={...input,discount:".01",lines:[a,b]},before=canonicalIndustry(d),after=canonicalIndustry({...d,lines:[b,a]});
 assert.equal(before.compiled.totals.total,"0.09");assert.equal(after.compiled.totals.total,"0.09");
 const record=newIndustry({...d,lines:[b,a]},"stable-industry");const parsed=parseDocumentBackup(makeDocumentBackup([record],[],day),day);
 assert.deepEqual(parsed.documents[0].industryInput.lines.map(l=>l.id),["0001","0000"]);
});

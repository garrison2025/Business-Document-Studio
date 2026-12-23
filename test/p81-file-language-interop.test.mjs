import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import {readFile} from "node:fs/promises";
import {spanishInvoiceExample,invoiceSnapshot} from "../src/core/invoice-es.mjs";
import {cleanDocument,newDocument,reviseDocument} from "../src/core/documents.mjs";
import {label as fileLabel} from "../src/core/document-language.mjs";
import {makeDocumentZip} from "../src/preview/document-zip.mjs";
import * as es from "../src/preview/es-exports.mjs";
const studio=await readFile(new URL("../src/preview/studio.mjs",import.meta.url),"utf8");
const pick=name=>studio.match(new RegExp("^function "+name+"\\([^\\n]*?\\}$","m"))[0];
const plain=d=>JSON.parse(JSON.stringify(d));
function englishEditor(){
 const nodes=new Map(), $=id=>{if(!nodes.has(id))nodes.set(id,{value:"",dataset:{},children:[],replaceChildren(){this.children=[]}});return nodes.get(id)};
 const ids="kind currency style business customer number issueDate dueDate discount shipping shippingRate notes businessAddress businessContact customerAddress customerContact purchaseOrderNumber".split(" ");
 const box={$,ids,detailPanel:{},detailFields:[],manualSave:{clear(){}},stableNotice:{},stableSetup:{},render(){},syncStyleOptions(k,v){$("style").value=v},addLine(l){$("items").children.push({dataset:{allocationLineId:l.id},querySelectorAll:()=>["description","quantity","price","taxRate"].map(key=>({dataset:{key},value:l[key]})),querySelector:s=>({value:s.includes("mode")?"none":"0"})})}};
 vm.createContext(box);
 vm.runInContext("let example,activeDocument,fileLanguage,stableAllocationMode,logo,logoRevision=0,freshAllocationDraft,freshStableChosen,stableQuoteReview,autoSaveInterruptedId;"+[pick("read"),pick("apply"),pick("openDocument")].join("\n"),box);
 return {open:r=>box.openDocument(r),read:()=>plain(box.read()),edit:v=>$("notes").value=v,reset:d=>box.apply(d)};
}
function unzip(bytes){const result={},v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),dec=new TextDecoder();let i=0;while(i+30<=v.byteLength&&v.getUint32(i,true)===0x04034b50){assert.equal(v.getUint16(i+8,true),0);const n=v.getUint16(i+26,true),start=i+30+n+v.getUint16(i+28,true),end=start+v.getUint32(i+18,true);result[dec.decode(bytes.slice(i+30,i+30+n))]=bytes.slice(start,end);i=end}return result}
test("English open/edit/reopen preserves explicit file language, id, history; subsequent legacy record stays legacy",()=>{
 const ed=englishEditor(),d={...spanishInvoiceExample(),business:"Estudio ficticio",customer:"Prueba ficticia",number:"QA-REOPEN",notes:"Términos"},r=newDocument(d,"qa-language-a");ed.open(r);
 assert.deepEqual(cleanDocument(ed.read()),r.document);
 ed.edit("Revisión ficticia B");const saved=reviseDocument(r,r.revision,ed.read());assert.equal(saved.document.language,"es-US");assert.equal(saved.id,r.id);assert.equal(saved.revision,r.revision+1);assert.equal(saved.history[0].document.notes,"Términos");
 ed.open(plain(saved));assert.deepEqual(cleanDocument(ed.read()),saved.document);assert.equal(invoiceSnapshot(ed.read()).total,"64.92");
 const legacy={...d};delete legacy.language;const b=newDocument(legacy,"qa-language-b");ed.open(b);assert.equal(Object.hasOwn(ed.read(),"language"),false);assert.deepEqual(cleanDocument(ed.read()),b.document);
 const en={...d,language:"en-US"};ed.open(newDocument(en,"qa-language-c"));assert.equal(ed.read().language,"en-US");ed.reset(legacy);assert.equal(Object.hasOwn(ed.read(),"language"),false);
});
test("English editor output dispatch and ZIP retain actual PDF, DOCX, snapshot and editable workbook language",()=>{
 const d=spanishInvoiceExample(),snap=invoiceSnapshot(d);
 assert.match(studio,/import \{makePdf\} from "\.\/es-exports\.mjs"/);assert.match(studio,/import \{makeDocx,makeXlsx,formulaCompatible,makeFormulaXlsx\} from "\.\/es-exports\.mjs"/);
 for(const lang of ["es-US","en-US"]){const doc={...d,language:lang},z=unzip(makeDocumentZip(doc,snap));
 for(const [ext,make] of [["pdf",es.makePdf],["docx",es.makeDocx],["xlsx",es.makeXlsx]])assert.deepEqual(z["document."+ext],make(doc,snap));
 const outputs=[new TextDecoder("latin1").decode(z["document.pdf"]),new TextDecoder().decode(unzip(z["document.docx"])["word/document.xml"]),new TextDecoder().decode(unzip(z["document.xlsx"])["xl/worksheets/sheet1.xml"]),new TextDecoder().decode(unzip(es.makeFormulaXlsx(doc,snap))["xl/worksheets/sheet1.xml"])];
 for(const out of outputs){assert.ok(out.includes(lang==="es-US"?"FACTURA":"INVOICE"));assert.ok(out.includes("64.92"))}
 }
});
test("printable paper captions use the file language and reset when a different document opens",()=>{
 const box={fileLabel};vm.createContext(box);vm.runInContext(studio.slice(studio.indexOf("function syncPaperLanguage"),studio.indexOf("function render()")),box);
 const caption={},heads=Array.from({length:4},()=>({})),p={querySelector:()=>caption,querySelectorAll:()=>heads};
 for(const [language,title,cols] of [["es-US","Facturar a",["Descripción","Cant.","Precio","Importe"]],["en-US","Bill / quote to",["Description","Qty","Rate","Amount"]]]){box.syncPaperLanguage(p,{language});assert.equal(p.lang,language);assert.equal(caption.textContent,title);assert.deepEqual(heads.map(n=>n.textContent),cols)}
});


import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {normalV15Pairs} from "../src/config/v15-route-pairs.mjs";
import {invoiceRoute} from "../src/preview/invoice-interface-locale.mjs";
import {makeDocx,makeXlsx,makeFormulaXlsx} from "../src/preview/exports.mjs";
import {makePdf} from "../src/preview/pdf.mjs";
import {makeDocumentZip} from "../src/preview/document-zip.mjs";
import {invoice} from "../src/core/calculations.mjs";
import {assetPlan,makeAsset,templateDocument} from "../src/public/p82-es/catalog.mjs";

const document={kind:"invoice",style:"classic",currency:"USD",business:"Tax",customer:"Paola Núñez",number:"R81-FULL",issueDate:"2026-12-19",dueDate:"2027-01-18",discount:"0",shipping:"0",shippingRate:"0",notes:"¿Revisión? ¡Sí! Línea de atención.",inclusive:false,example:false,purchaseOrderNumber:"OC-08",lines:[{description:"Lavado de ventanas interiores",quantity:"3",price:"19.99",taxRate:"8.25"}]};
const amounts=invoice({...document,shipping_rate:document.shippingRate,dp:2,details:true});
const opt={outputLocale:"es-US"};
const format=fn=>Buffer.from(fn(document,amounts,opt)).toString("utf8");
const digest=b=>createHash("sha256").update(b).digest("hex");

test("one normal English workspace accepts only explicit Spanish locale and known nonpersonal starter keys",()=>{
 const [p81,p82,p83,p84]=normalV15Pairs;
 assert.equal(p81.workspacePath,p82.workspacePath);
 assert.equal(p81.workspacePath,"/workspace/invoice-generator/");
 assert.equal(p83.workspacePath,"/workspace/receipt-generator/");
 assert.equal(p84.workspacePath,"/workspace/bill-of-lading-generator/");
 assert.equal(new Set(normalV15Pairs.map(r=>r.path)).size,4);
 assert.ok(normalV15Pairs.every(r=>r.indexable===false));
 const route=(search,secure=true,pathname=p81.workspacePath)=>invoiceRoute({pathname,search},secure);
 for(const q of ["","?lang=en-US","?lang=es","?lang=es-US&lang=es-US"])assert.equal(route(q),null,q);
 assert.equal(route("?lang=es-US",false),null);
 assert.equal(route("?lang=es-US",true,"/workspace/quote-generator/"),null);
 assert.equal(route("?lang=es-US&template=limpieza-residencial").starter,"Lavado de ventanas interiores");
 assert.equal(route("?lang=es-US&template=servicios-creativos").starter,"Edición de fotografías");
 for(const q of ["?lang=es-US&template=cliente-A","?lang=es-US&template=servicios-creativos&template=limpieza-residencial"])assert.equal(route(q).starter,"",q);
});

test("original English DOCX, snapshot, formulas, PDF and ZIP reproduce exact known bytes",()=>{
 const baseline=[
  [makeDocx,"5ac25bc921dc989e44f94e6fbf2ed1da10b82b685efa15ba5cd3537a5949eb86"],
  [makeXlsx,"ba03beb2074688a7f9652339ee51978772caa51ddaba813437fa66bb0ef1f079"],
  [makeFormulaXlsx,"0eb8a5a461711d54c93cac5ba47a7f43d8edfa72918ad867e9fd1a2cc3038c48"],
  [makePdf,"d6e84891fdb24cb0eb5dd6353a9a343ea9ae84409349b80eb4426924bcfb2570"],
  [makeDocumentZip,"4d7d2654729f615f0f1be4b63143bb149c763753c095b368990d1d56527f0c9a"]
 ];
 for(const [fn,expected] of baseline){
  assert.equal(digest(fn(document,amounts)),expected,fn.name);
  assert.equal(digest(fn(document,amounts,{outputLocale:"en-US"})),expected,fn.name);
 }
});

test("imprints translate only fixed labels, preserving original values and formulas exactly",()=>{
 assert.deepEqual([amounts.subtotal,amounts.tax,amounts.total],["59.97","4.95","64.92"]);
 const docx=format(makeDocx),snapshot=format(makeXlsx),formula=format(makeFormulaXlsx);
 assert.match(docx,/FACTURA: R81-FULL/);
 assert.match(docx,/Emisor: Tax/);
 assert.match(docx,/Paola Núñez/);
 assert.match(docx,/19 de diciembre de 2026/);
 assert.match(snapshot,/sheet name="Factura"/);
 assert.match(snapshot,/>Paola Núñez</);
 assert.match(snapshot,/>64.92</);
 assert.match(formula,/sheet name="Factura editable"/);
 assert.match(formula,/&apos;Factura editable&apos;!\$A\$1/);
 assert.match(formula,/>Tax</);
 const en=Buffer.from(makeFormulaXlsx(document,amounts)).toString("utf8");
 const fn=v=>Array.from(v.matchAll(/<f>([\s\S]*?)<\/f>/g),m=>m[1]);
 assert.ok(fn(formula).length>10);
 assert.deepEqual(fn(formula),fn(en));
 assert.match(Buffer.from(makePdf(document,amounts,{...opt,paper:"a4"})).toString("latin1"),/\/Lang \(es-US\).*?[\s\S]*\/MediaBox \[0 0 595 842\]/);
});

test("P82 emits sixteen real files across two use cases, and original formula subtotal, tax and total",()=>{
 const files=assetPlan();
 assert.equal(files.length,16);
 assert.equal(new Set(files.map(f=>f.name)).size,16);
 for(const f of files){
  const bytes=makeAsset(f);
  assert.ok(bytes.length>1000,f.name);
  assert.equal(Buffer.from(bytes.subarray(0,f.format==="pdf"?4:2)).toString("ascii"),f.format==="pdf"?"%PDF":"PK",f.name);
 }
 const original=templateDocument("limpieza-residencial","ejemplo").s;
 const changed=templateDocument("limpieza-residencial","ejemplo",{quantity:"4"}).s;
 assert.deepEqual([original.subtotal,original.tax,original.total],["59.97","4.95","64.92"]);
 assert.deepEqual([changed.subtotal,changed.tax,changed.total],["79.96","6.60","86.56"]);
});

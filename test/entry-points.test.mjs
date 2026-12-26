import test from "node:test";
import assert from "node:assert/strict";
import {stationerInnerPage} from "../src/public/stationer-shell.mjs";

test("the public primary action opens the tool being viewed",()=>{
 for(const route of ["/receipt-generator/","/estimate-generator/","/quote-generator/","/invoice/construction/","/bill-of-lading-generator/"]){
  const page='<html lang="en"><body><header><div class="container brandbar"><nav class="main-nav">Tools</nav></div></header><a href="/workspace'+route+'">Open</a></body></html>';
  const result=stationerInnerPage(page,"tool",route);
  assert.ok(result.includes('class="stationery-button" href="/workspace'+route+'"'),route);
  if(route==="/invoice/construction/")assert.ok(result.includes('/workspace/invoice/construction/#indSaved'));
 }
});
test("Spanish document links stay in the Spanish workspace",()=>{
 for(const tool of ["generador-de-facturas","generador-de-recibos","plantillas-de-facturas"]){
  const result=stationerInnerPage('<html lang="es-US"><body></body></html>',"workspace","/es/"+tool+"/");
  assert.ok(result.includes('/workspace/es/generador-de-facturas/#records'));
  if(tool==="generador-de-recibos")assert.ok(result.includes('/workspace/es/generador-de-recibos/">Crear recibo'));
 }
});

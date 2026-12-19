import assert from "node:assert/strict";
import {mkdir,writeFile,copyFile} from "node:fs/promises";
import {join} from "node:path";
import {assetPlan,htmlDocument,makeAsset,templateDocument,templates} from "./p82-es/catalog.mjs";
const fileUrl=p=>new URL("./p82-es/"+p,import.meta.url);
export async function buildV15InvoiceES(site,route){
 const publicDir=join(site,route.path);
 await mkdir(publicDir,{recursive:true});
 const write=(name,bytes)=>writeFile(join(publicDir,name),bytes,{flag:"wx"});
 if(route.id==="P81"){
  await write("index.html",`<!doctype html><html lang="es-US"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Generador de facturas gratis en español | Business Document Studio</title><meta name="description" content="Prepara una factura en español o inglés para un cliente de Estados Unidos, revisa los importes y guarda un archivo en tu dispositivo."><link rel="stylesheet" href="/es/plantillas-de-facturas/p82.css"></head><body><main class="wrap" id="main-content"><nav aria-label="Herramientas de facturación"><a href="/es/plantillas-de-facturas/">Plantillas por oficio</a> · <a href="/es/generador-de-recibos/">Recibos de pago</a> · <a href="/invoice-generator/" lang="en-US">English information</a></nav><p class="rubric">Facturación de pequeños negocios en EE. UU.</p><h1>Generador de facturas gratis</h1><p class="intro">Prepara la factura en el idioma que usas para trabajar, aunque tu cliente necesite el archivo en otro.</p><p><a class="editor-cta" href="/workspace/invoice-generator/?lang=es-US">Crear factura en el editor</a> · <a href="/es/plantillas-de-facturas/">Buscar una plantilla por oficio</a></p><section><h2>Qué cobrar y qué entregar</h2><p>Describe qué trabajo hiciste y añade cantidades y precios. Si cobraste por edición, especifica cuántas imágenes entregaste y qué incluía la revisión. Introduce la tasa que corresponda a tu operación. El editor calcula el importe indicado, no decide si un servicio está sujeto a impuestos.</p><p>Antes de guardar, revisa el subtotal, los impuestos y el total. Por ejemplo, tres servicios de $19.99 dan $59.97 antes de impuestos. Con una tasa ficticia de 8.25 %, el impuesto del ejemplo es $4.95 y el total, $64.92.</p></section><section><h2>Comparte una copia legible</h2><p>Elige por separado el idioma del editor y el idioma de los rótulos del archivo. No se modifica la moneda ni el texto de tu cliente. Puedes descargar el PDF para imprimir, Word editable, Excel con fórmulas dentro del intervalo admitido o un Excel con los valores ya calculados. La factura no confirma un pago.</p><p>Antes de emitir, comprueba que el nombre, los importes y las condiciones se entiendan. Si el cliente ya pagó, prepara un <a href="/es/generador-de-recibos/">recibo por el importe recibido</a>.</p></section></main></body></html>`);
  return;
 }
 assert.equal(route.id,"P82");
 for(const dir of ["archivos","previews"])await mkdir(join(publicDir,dir));
 const plan=assetPlan();
 assert.equal(plan.length,16);
 assert.equal(new Set(plan.map(p=>p.name)).size,plan.length);
 for(const spec of plan){
  const bytes=makeAsset(spec);
  assert.ok(bytes.length>1000,spec.name);
  assert.ok(spec.format==="pdf"?String.fromCharCode(...bytes.slice(0,4))==="%PDF":bytes[0]===80&&bytes[1]===75,spec.name);
  await write("archivos/"+spec.name,bytes);
 }
 for(const {id} of templates)await copyFile(fileUrl("previews/"+id+".webp"),join(publicDir,"previews",id+".webp"));
 for(const file of ["p82.css","p82.js"])await copyFile(fileUrl(file),join(publicDir,file));
 const check=templateDocument("limpieza-residencial","ejemplo").s;
 assert.deepEqual([check.subtotal,check.tax,check.total],["59.97","4.95","64.92"]);
 await write("index.html",htmlDocument());
}

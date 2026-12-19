import assert from "node:assert/strict";
import {readFile,writeFile,mkdir} from "node:fs/promises";
import {join} from "node:path";
import {fixture,receiptView} from "../preview/receipt-es/receipt.mjs";
import {docxView,xlsxView,pdfView} from "../preview/receipt-es/files.mjs";
export async function buildV15ReceiptES(site,route){
 assert.equal(route.id,"P83");
 const publicDir=join(site,route.path),workspace=join(site,"workspace"),runtime=join(workspace,"p83");
 await mkdir(publicDir,{recursive:true});await mkdir(runtime);
 await writeFile(join(publicDir,"receipt-guide.css"),await readFile(new URL("./v15-es.css",import.meta.url)),{flag:"wx"});
 const read=p=>readFile(new URL(p,new URL("../preview/receipt-es/",import.meta.url)),"utf8");
 const write=(p,data)=>writeFile(p,data,{flag:"wx"});
 const source=await read("./index.html"),
  css=source.match(/<style>([\s\S]*?)<\/style>/)[1],
  markup=source.match(/<main>[\s\S]*?<\/main>/)[0].replace("<main>","<main id=\"main-content\">").replace("BUSINESS DOCUMENT STUDIO / LOCAL QA","BUSINESS DOCUMENT STUDIO / RECIBOS DE PAGO");
 const navCss="nav{display:flex;flex-wrap:wrap;gap:.75rem}nav a{color:#702338}nav a:focus-visible,.skip-link:focus-visible{outline:3px solid #702338}.skip-link:not(:focus){position:absolute;clip-path:inset(50%);white-space:nowrap}\n";
 await write(join(runtime,"view.css"),css.replace("@media print{main>", "@media print{.skip-link{display:none}main>")+navCss);
 await write(join(runtime,"paper.mjs"),await read("../v15-print-paper.mjs"));
 const paperCss=await read("../paper.css");
 assert.equal(paperCss.split("margin:15mm").length,3);
 await write(join(runtime,"paper.css"),paperCss.replaceAll("margin:15mm","margin:14mm"));
 for(const n of ["files","library","receipt","link-core","link-source","linked-ui","ui","route"]){
  let module=(await read("./"+n+".mjs")).replaceAll("../../core/","../core/");
  if(n==="ui"){
   const inline="$('paperCSS').textContent='@page{size:'+$('paper').value+';margin:14mm}'";
   assert.ok(module.includes(inline));
   module="import {selectPrintPaper} from './paper.mjs';\n"+module.replace(inline,"selectPrintPaper($('paper').value)");
  }
  await write(join(runtime,n+".mjs"),module);
 }
 await write(join(runtime,"view.mjs"),"export const content="+JSON.stringify(markup)+";\n");
 await write(join(runtime,"mount.mjs"),"import {content} from './view.mjs';\nimport {loadPrintPaper} from './paper.mjs';\nimport {requireReceiptES} from './route.mjs';\n"+
  "requireReceiptES();\n"+
  "const template=document.createElement('template');template.innerHTML=content;\n"+
  "for(const n of document.querySelectorAll('link[rel=stylesheet]'))n.remove();\n"+
  "document.head.append(Object.assign(document.createElement('link'),{rel:'stylesheet',href:'/workspace/p83/view.css'}));await loadPrintPaper();\n"+
  "const nav=document.createElement('nav'); nav.setAttribute('aria-label','Herramientas de recibos');\n"+
  "for(const [href,textContent] of [['/es/generador-de-recibos/','Información del recibo'],['/es/generador-de-facturas/','Preparar una factura'],['/workspace/receipt-generator/','Editor en inglés']])nav.append(Object.assign(document.createElement('a'),{href,textContent}));\n"+
  "const main=template.content.querySelector('main');main.hidden=true;main.prepend(nav);document.body.replaceChildren(Object.assign(document.createElement('a'),{href:'#main-content',textContent:'Saltar al contenido',className:'skip-link'}),template.content);\n"+
  "document.documentElement.lang='es-US';document.title='Generador de recibos de pago | Business Document Studio';document.body.dataset.p83Variant='es-US';\n"+
  "await import('./ui.mjs');await import('./linked-ui.mjs');main.hidden=false;\n");
 // Run the unchanged English initializer synchronously after its static imports.
 // A dynamic import let window.load overtake the original document-type preset.
 const entry=join(workspace,"settlements.mjs");
 const legacy=await readFile(entry,"utf8");
 const imports=legacy.match(/^(?:import [^\n]+;\n)+/u)?.[0];
 assert.ok(imports&&legacy.slice(imports.length).startsWith("const $=id=>"),"Unexpected settlement module entry");
 await writeFile(entry, imports+`
const receiptQuery=new URLSearchParams(location.search);
if(location.pathname==='/workspace/receipt-generator/'&&receiptQuery.getAll('lang').length===1&&receiptQuery.get('lang')==='es-US'&&globalThis.isSecureContext){
 const originalMain=document.querySelector('main');
 originalMain.inert=true;
 originalMain.setAttribute('aria-busy','true');
 const loading=document.createElement('p');
 loading.id='receipt-es-loading';
 loading.lang='es-US';
 loading.setAttribute('role','status');
 loading.textContent='Cargando el editor de recibos…';
 originalMain.before(loading);
 void import('./p83/mount.mjs').catch(()=>{
  loading.remove();
  const main=document.querySelector('main');
  const explanation=document.createElement('p');
  explanation.setAttribute('role','alert');
  explanation.textContent='No se pudo abrir el editor de recibos. Recarga esta página para volver a intentarlo.';
  main.lang='es-US';
  main.hidden=false;
  main.inert=false;
  main.removeAttribute('aria-busy');
  main.replaceChildren(explanation);
 });
}else{
 initializeLegacySettlement();
}
function initializeLegacySettlement(){
`+legacy.slice(imports.length)+"\n}\n");
 const demo=receiptView({...fixture,confirmed:true,fictional:true},"es-US","2026-12-19");
 await write(join(publicDir,"ejemplo-carta.pdf"),pdfView(demo,"es-US","letter"));
 await write(join(publicDir,"ejemplo-a4.pdf"),pdfView(demo,"es-US","a4"));
 await write(join(publicDir,"ejemplo.docx"),docxView(demo,"es-US","letter"));
 await write(join(publicDir,"ejemplo.xlsx"),xlsxView(demo,"es-US","letter"));
 const article='<!doctype html><html lang="es-US"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Generador de recibos de pago | Business Document Studio</title><meta name="description" content="Prepara una constancia en español de un pago que ya recibiste. Revisa el importe, la fecha y la referencia antes de descargar."><link rel="stylesheet" href="./receipt-guide.css"></head><body><main class="wrap" id="main-content"><nav aria-label="Otros documentos"><a href="/es/generador-de-facturas/">Facturas</a> · <a href="/es/plantillas-de-facturas/">Plantillas</a> · <a lang="en-US" href="/receipt-generator/">English information</a></nav><p class="rubric">COBROS DE PEQUEÑOS NEGOCIOS EN EE. UU.</p><h1>Generador de recibos de pago</h1><p class="intro">Deja por escrito lo que ya recibiste. No es una factura, no verifica el banco y no vuelve a cobrar.</p><p><a href="/workspace/receipt-generator/?lang=es-US">Abrir el editor de recibos</a></p><section><h2>La factura era de $250. Te enviaron $125.</h2><p>Si el 19 de diciembre de 2026 confirmaste ese pago, el recibo de este ejemplo debe mostrar $125.00, no los $250 de la factura. Si ya lo anotaste en el registro de este navegador, elige ese pago confirmado: el recibo usa la información existente y no crea otro movimiento. Si todavía no hay un registro, puedes redactar una constancia manual después de comprobar que el dinero sí llegó.</p><p>El número de tu recibo identifica el documento que entregas. La referencia del pago es el dato que conservas para encontrar la operación: por ejemplo, un código no confidencial de la transferencia. No incluyas números de tarjeta, cuenta bancaria ni contraseñas.</p></section><section><h2>Comprueba lo que va a leer el cliente</h2><p>Identifica quién recibió y quién pagó, cuánto, en qué moneda, cuándo y por qué concepto. Una transferencia pendiente, anulada o con reembolso no equivale a un pago confirmado. Revisa el registro antes de emitir otra constancia. Estos archivos llevan datos ficticios y sirven solo para practicar.</p><p><a href="ejemplo-carta.pdf" download>PDF Carta</a> · <a href="ejemplo-a4.pdf" download>PDF A4</a> · <a href="ejemplo.docx" download>Word editable</a> · <a href="ejemplo.xlsx" download>Excel editable</a></p><p><cite>Referencia de vocabulario: IRS, ¿Qué tipo de registros debo mantener?</cite></p></section><section><h2>¿Quieres cobrar, en vez de dar constancia?</h2><p>Prepara una <a href="/es/generador-de-facturas/">factura</a> para pedir el pago. La copia del recibo se genera en este navegador. No envía dinero ni un mensaje al cliente.</p></section></main></body></html>';
 assert.match(article,/<meta name="robots" content="noindex,nofollow">/);
 assert.doesNotMatch(article,/<script\b|<form\b|\bhreflang=/i);
 await write(join(publicDir,"index.html"),article);
}

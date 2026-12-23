import {invoiceFiles,esPath} from "./invoice-es-landing.mjs";
import {spanishInvoiceExample,invoiceSnapshot} from "../core/invoice-es.mjs";
import {makePdf} from "../preview/es-exports.mjs";
import {makeDocx,makeFormulaXlsx} from "../preview/es-exports.mjs";
export const catalogPath="/es/plantillas-de-facturas/",receiptPath="/es/generador-de-recibos/";
const cleaning={...spanishInvoiceExample(),number:"LIM-DEMO-02",business:"Limpieza Ejemplo (ficticio)",customer:"Oficina de demostración",lines:[
 {description:"Visitas de limpieza del 3 y 10 de diciembre",quantity:"2",price:"85",taxRate:"0"},
 {description:"Lavado de ventanas autorizado el 10 de diciembre",quantity:"1",price:"35",taxRate:"0"}]};
const design={...spanishInvoiceExample(),number:"DIS-DEMO-03",business:"Diseño Ejemplo (ficticio)",customer:"Cafetería de demostración",lines:[
 {description:"Diseño de menú a precio fijo, con una revisión",quantity:"1",price:"300",taxRate:"0"},
 {description:"Adaptación adicional para pantalla, en horas",quantity:"1.5",price:"60",taxRate:"0"}]};
export const cases=[
 ["taller","Taller",spanishInvoiceExample(),"El precio corresponde a cada revisión. Compruebe si el impuesto se suma al precio o ya está incluido."],
 ["limpieza","Limpieza de oficinas",cleaning,"Dos visitas cubren el servicio normal. El lavado de ventanas se autorizó una sola vez y se factura por separado."],
 ["diseno","Diseño gráfico",design,"La primera revisión está incluida en el precio fijo. Solo la adaptación para pantalla se cobra por hora. Una hora y media se escribe 1.5."]
];
export function catalogFiles(){
 const files=Object.fromEntries(Object.entries(invoiceFiles()).filter(([name])=>name.startsWith("blank-")));
 for(const [key,,doc] of cases){
  const s=invoiceSnapshot(doc);
  files[key+"-carta.pdf"]=makePdf(doc,s,{paper:"letter"});
  files[key+"-a4.pdf"]=makePdf(doc,s,{paper:"a4"});
  files[key+".docx"]=makeDocx(doc,s);
  files[key+".xlsx"]=makeFormulaXlsx(doc,s);
 }
 return files;
}
export function catalogContent(){
 const links=key=>'<div class="receipt-actions">'+[["pdf","PDF Carta",key?key+"-carta.pdf":"blank-letter.pdf"],["pdf","PDF A4",key?key+"-a4.pdf":"blank-a4.pdf"],["docx","Word",key?key+".docx":"blank-template.docx"],["xlsx","Excel con fórmulas",key?key+".xlsx":"blank-template.xlsx"]].map(([format,label,file])=>'<a class="secondary" data-format="'+format+'" download href="'+catalogPath+file+'">'+label+'</a>').join("")+'</div>';
 return `<div class="es-catalog">
 <div class="details"><label>Sector del ejemplo<select id="sector"><option value="">Todos los sectores</option>${cases.map(([k,name])=>'<option value="'+k+'">'+name+'</option>').join("")}</select></label>
 <label>Formato de descarga<select id="format"><option value="">Todos los formatos</option><option value="pdf">PDF</option><option value="docx">Word</option><option value="xlsx">Excel</option></select></label></div>
 <section class="group"><h2>Factura en blanco para cualquier sector</h2><p>El PDF se llena a mano. En Word, escriba los importes y calcule el total. En Excel, cambie cantidades y precios sin borrar las fórmulas. Compruebe el resultado antes de compartirlo.</p>${links("")}</section>
 <p>Los siguientes ejemplos contienen datos ficticios. El filtro de sector solo cambia los ejemplos.</p>
 ${cases.map(([key,name,d,tip])=>{
 const s=invoiceSnapshot(d);
 return '<article class="group" data-sector="'+key+'"><h2>'+name+'</h2><p>'+tip+'</p><div class="sample"><dl>'+d.lines.map(l=>'<div><dt>'+l.description+'</dt><dd>'+l.quantity+' × $'+Number(l.price).toFixed(2)+'</dd></div>').join("")+'<div><dt>Impuesto del ejemplo</dt><dd>$'+s.tax+'</dd></div><div><dt>Total en USD</dt><dd><strong>$'+s.total+'</strong></dd></div></dl></div>'+links(key)+'</article>';
 }).join("")}</div>`;
}
export function catalogLanding(crumb,link){
 return crumb+'<section class="hero"><h1>Plantillas de facturas en español</h1><p>Compare el cobro por unidad, por visita o por proyecto. Elija un ejemplo para revisar los cálculos o descargue una factura en blanco para su negocio.</p>'+link+'</section>'+catalogContent()+'<p><a href="'+esPath+'">Crear una factura</a> · <a href="'+receiptPath+'">Preparar un recibo de pago</a> · <a href="/invoice-templates/" lang="en">English templates</a></p>';
}

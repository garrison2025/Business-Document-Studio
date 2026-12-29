import {spanishInvoiceExample,invoiceSnapshot} from "../core/invoice-es.mjs";
import {blankInvoice,blankSnapshot} from "../core/templates.mjs";
import {makePdf} from "../preview/es-exports.mjs";
import {makeDocx,makeFormulaXlsx} from "../preview/es-exports.mjs";
import {structuredDocx} from "../preview/structured-export.mjs";
import {makeStructuredBlankPdf} from "../preview/structured-pdf.mjs";

export const esPath="/es/generador-de-facturas/";
export function invoiceFiles(){
 const demo=spanishInvoiceExample(), totals=invoiceSnapshot(demo);
 const form={
  language:"es-US",rows:[["Documento","FACTURA"],...["Número de factura","Fecha de emisión","Negocio y contacto","Cliente y contacto","Fecha de vencimiento","Moneda"].map(k=>[k,""])],
  items:[["Descripción","Cantidad","Precio unitario","Impuesto %","Importe"],...Array.from({length:5},()=>Array(5).fill(""))],
  totals:[["Subtotal",""],["Impuesto",""],["Total",""]],notice:"Verifique los importes y la fecha de vencimiento antes de enviar la factura."
 };
 const files={
  "blank-template.docx":structuredDocx(form,{notesLabel:"Notas"}),
  "blank-template.xlsx":makeFormulaXlsx({...blankInvoice(),language:"es-US"},blankSnapshot()),
  "example-template.docx":makeDocx(demo,totals),
  "example-template.xlsx":makeFormulaXlsx(demo,totals)
 };
 for(const paper of ["letter","a4"]){
  files["blank-"+paper+".pdf"]=makeStructuredBlankPdf(form,{paper,language:"es-US",compactFields:true,caption:"PLANTILLA PARA COMPLETAR A MANO",footer:form.notice});
  files["example-"+paper+".pdf"]=makePdf(demo,totals,{paper});
 }
 return files;
}
export function invoiceLanding(crumb,entry){
 const file=(name,label)=>'<a class="secondary" download href="'+esPath+name+'">'+label+'</a>';
 return crumb+`<section class="hero"><h1>Generador de facturas gratis</h1>
 <p>Prepare una factura en dólares para su cliente. Puede trabajar en español y enviar el archivo con los encabezados en inglés. Los nombres y las descripciones se conservan tal como los escribió.</p>
 <div class="receipt-actions">${entry}<a href="#papel" class="secondary">Descargar una plantilla en blanco</a></div>
 <p class="small">Los borradores se guardan en este navegador. Descargue una copia antes de borrar los datos del sitio o cambiar de equipo.</p></section>
 <section class="group"><h2>¿Por qué el total es de $64.92?</h2>
 <p>Un taller realiza tres revisiones a $19.99 cada una. En la partida «Revisión y ajuste», escriba <strong>3</strong> en cantidad y <strong>19.99</strong> en precio unitario. Use el punto decimal.</p>
 <div class="sample"><dl><div><dt>Subtotal por las tres revisiones</dt><dd>$59.97</dd></div><div><dt>Impuesto adicional del 8.25%</dt><dd>$4.95</dd></div><div><dt>Total en USD</dt><dd><strong>$64.92</strong></dd></div></dl></div>
 <p>El impuesto se calcula sobre $59.97 y se redondea a centavos. El 8.25% es un dato ficticio. El editor no determina qué tasa corresponde a su operación. Si el precio ya incluye el impuesto, seleccione la opción de impuesto incluido para evitar sumarlo dos veces.</p>
 <details><summary>Descargar el ejemplo del taller</summary><p>Estos archivos contienen datos ficticios. No los envíe como una solicitud de pago.</p><div class="receipt-actions">
 ${file("example-letter.pdf","Ejemplo PDF Carta")}${file("example-a4.pdf","Ejemplo PDF A4")}${file("example-template.docx","Ejemplo Word")}${file("example-template.xlsx","Ejemplo Excel")}</div></details></section>
 <section class="group" id="papel"><h2>Plantillas en blanco</h2>
 <p>¿Solo se hicieron dos revisiones? Cambie la cantidad a 2 en el editor. Con el mismo impuesto del ejemplo, el subtotal baja a $39.98 y el total a $43.28. Compruebe el importe antes de imprimir. Para empezar en papel, descargue una hoja en blanco.</p>
 <div class="receipt-actions">${file("blank-letter.pdf","PDF Carta (EE. UU.)")}${file("blank-a4.pdf","PDF A4")}${file("blank-template.docx","Word (.docx)")}${file("blank-template.xlsx","Excel con fórmulas (.xlsx)")}</div></section>
 <section class="group"><h2>¿Su cliente necesita una copia en inglés?</h2><p>Abra la misma factura y cambie el idioma del documento. Revise el número y la fecha de vencimiento en ambas copias. Si el cliente necesita la descripción del servicio en los dos idiomas, escriba ambos textos en la misma partida para que el servicio se cobre una sola vez.</p>
 <p>Descargar la factura no la envía ni confirma el pago. Cuando reciba el dinero, registre el importe recibido y conserve la referencia del pago.</p>
 <p><a href="/es/plantillas-de-facturas/">Ver ejemplos de taller, limpieza y diseño por formato</a> · <a href="/es/generador-de-recibos/">Crear un recibo de pago</a></p><h2>Herramientas en inglés</h2><p><a lang="en" href="/invoice-generator/">Invoice generator</a> · <a href="/invoice-templates/">Plantillas de facturas</a> · <a href="/invoice-tracker/">Seguimiento de cobros</a></p></section>`;
}

import {dueDate,invoice} from "../../core/calculations.mjs";
import {detailFields} from "../../core/document-details.mjs";
import {makeFormulaXlsx,xml,zip} from "../../preview/exports.mjs";
import {escapePdfText,installPdfFonts,safePdfText} from "../../preview/pdf-fonts.mjs";

const money=new Intl.NumberFormat("es-US",{style:"currency",currency:"USD"});
const dateCopy=new Intl.DateTimeFormat("es-US",{timeZone:"UTC",year:"numeric",month:"long",day:"numeric"});
const headings=["Descripción","Cantidad","Precio unitario","Impuesto %","Importe"];
const totals=["Subtotal","Impuesto sobre las ventas","Total"];
const receiptsNote="La factura indica un importe por cobrar. No confirma que el cliente haya pagado.";
const products=[
 {id:"limpieza-residencial",label:"Limpieza residencial",number:"F-ES-082-L",business:"Limpieza Río Claro, LLC",customer:"Paola Núñez",
  detail:"Visita y frecuencia",job:"Una visita, 3 ventanas interiores",purchaseOrder:"LC-104",
  guide:"Registre las visitas realizadas y los servicios que se cobran por unidad. Si pactó una tarifa fija por visita, use una línea por visita y no vuelva a sumar las mismas tareas.",
  exampleNotes:"El presupuesto incluye solo las ventanas interiores indicadas.",
  lines:[{description:"Lavado de ventanas interiores",quantity:"3",price:"19.99",taxRate:"8.25"}]},
 {id:"servicios-creativos",label:"Servicios creativos",number:"F-ES-082-C",business:"Estudio Diseño Nítido, LLC",customer:"Óscar Muñoz",
  detail:"Proyecto y entregables",job:"Edición de fotografías, dos rondas",purchaseOrder:"EN-208",
  guide:"Indique qué entregó y separe las rondas de revisión adicionales. Si cobra por hora, anote las horas aprobadas; si acordó un precio por pieza, indique la cantidad de piezas.",
  exampleNotes:"La revisión adicional se aprobó por separado.",
  lines:[{description:"Edición de fotografías",quantity:"2",price:"95",taxRate:"0"},{description:"Revisión adicional",quantity:"1",price:"25",taxRate:"0"}]}
].map(o=>Object.freeze({...o,lines:Object.freeze(o.lines.map(Object.freeze))}));
export const templates=Object.freeze(products);
const blankLine=Object.freeze({description:"",quantity:"0",price:"0",taxRate:"0"});
const known=(id,variant)=>{if(variant!=="blanco"&&variant!=="ejemplo")throw Error("Variante no compatible.");
 const template=templates.find(t=>t.id===id);if(!template)throw Error("Plantilla no compatible.");return template;};
export function templateDocument(id,variant,{quantity}={}){
 const template=known(id,variant),example=variant==="ejemplo";
 if(quantity!==undefined&&(!example||!/^\d{1,4}$/.test(quantity)))throw Error("Cantidad de prueba inválida.");
 const lines=Array.from({length:5},(_,i)=>example&&template.lines[i]?{...template.lines[i],...(i===0&&quantity!==undefined?{quantity}:{} )}:{...blankLine});
 const d={kind:"invoice",style:"classic",currency:"USD",example:false,business:example?template.business:"",customer:example?template.customer:"",number:example?template.number:"",
  issueDate:example?"2026-12-19":"",dueDate:example?"2027-01-18":"",notes:example?template.exampleNotes:"",purchaseOrderNumber:example?template.purchaseOrder:"",
  discount:"0",shipping:"0",shippingRate:"0",inclusive:false,lines};
 const s=invoice({...d,shipping_rate:"0",dp:2,details:true});
 const displayDate=val=>val?dateCopy.format(new Date(dueDate({date:val,net_days:0})+"T00:00:00Z")):"";
 const rows=[["Factura n.º",d.number],["Emisor",d.business],["Cliente",d.customer],
  ["Fecha de emisión",displayDate(d.issueDate)],["Fecha de vencimiento",displayDate(d.dueDate)],
  ["Moneda","USD"],[template.detail,example?template.job:""],["Orden de compra",d.purchaseOrderNumber]];
 const items=lines.map((l,i)=>l.description?[l.description,l.quantity,money.format(l.price),l.taxRate+" %",money.format(s.gross[i])]:["","","","",""]);
 return {template,d,s,example,rows,items,amounts:totals.map((k,i)=>[k,example?money.format([s.subtotal,s.tax,s.total][i]):""])};
}
const fixedRoute="/es/plantillas-de-facturas/";
export const media=Object.freeze({
 docx:"application/vnd.openxmlformats-officedocument.wordprocessingml.document",
 xlsx:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
 pdf:"application/pdf"
});
export function assetPlan(){
 return templates.flatMap(({id})=>["blanco","ejemplo"].flatMap(variant=>[
  ...["letter","a4"].map(paper=>({id,variant,format:"pdf",paper,name:"factura-"+id+"-"+variant+"-"+(paper==="letter"?"carta":"a4")+".pdf"})),
  ...["docx","xlsx"].map(format=>({id,variant,format,name:"factura-"+id+"-"+variant+"."+format}))
 ]));
}
const variantLabel=model=>model.example?"Ejemplo ficticio":"Plantilla en blanco";
const lineLabels=new Map([
 ["INVOICE","FACTURA"],["From","Emisor"],["To","Cliente"],["Issued","Fecha de emisión"],["Due","Fecha de vencimiento"],["Currency","Moneda"],
 ["Description",headings[0]],["Quantity",headings[1]],["Unit price",headings[2]],["Tax %",headings[3]],["Gross",headings[4]],["Allocated discount","Descuento asignado"],["Net","Importe neto"],["Tax",totals[1]],
 ["Gross minor","Importe en centavos"],["Floor","Base entera"],["Remainder","Resto"],["Rank","Orden"],["Scaled product","Producto a escala"],
 ["Document discount input","Descuento general (entrada)"],["Shipping input","Envío (entrada)"],["Shipping rounded","Envío redondeado"],["Total tax",totals[1]],["Notes","Notas"],
 ["Edit quantity, price, tax, document discount and shipping. Allocation uses largest remainder; ties go to the first row.","Edite cantidad, precio, tasa, descuento y envío. Los restos mayores reciben primero el reparto; en caso de empate, tiene prioridad la primera línea."],
 ["Excel and Sheets use spreadsheet arithmetic. Verify recalculated totals before issuing. Do not edit formula cells or insert/delete rows.","Compruebe los totales recalculados antes de emitir. No edite celdas de fórmula ni agregue o elimine filas en este archivo."],
 ["Workbook limits: 4 decimal places for quantity and price; 6 for tax and adjustments. Subtotal plus shipping <= 90000.00. Some quantity/price combinations have a lower product limit. Use snapshot for larger or more precise inputs. A #N/A error means an input is outside the supported range.","Límites: 4 decimales en cantidad y precio; 6 en tasa y ajustes. Subtotal más envío: hasta 90,000.00 USD; algunas combinaciones admiten menos. Un error #N/A indica un dato fuera del intervalo."],
 ...Object.entries({
  "Business address":"Dirección del emisor","Business contact":"Contacto del emisor","Business email":"Correo del emisor","Business phone":"Teléfono del emisor",
  "Customer address":"Dirección del cliente","Customer contact":"Contacto del cliente","Customer email":"Correo del cliente","Customer phone":"Teléfono del cliente",
  "Purchase order":"Orden de compra","Purchase order / reference":"Orden de compra o referencia"
 })
]);
for (const [,label] of detailFields) if(!lineLabels.has(label)) throw Error("Falta localizar un campo de factura: "+label);
// Consumer is the exact project-produced ZIP (stored entries), never an upload/archive from the user.
function storedEntries(bytes){
 const files={},view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),u16=i=>view.getUint16(i,true),u32=i=>view.getUint32(i,true),decode=new TextDecoder("utf-8",{fatal:true});
 let p=0;while(p+30<=bytes.length&&u32(p)===0x04034b50){
  if(u16(p+8)||u16(p+6)!==0x800)throw Error("No se reconoce el paquete de plantilla.");
  const size=u32(p+18),length=u16(p+26),start=p+30+length+u16(p+28);
  const file=decode.decode(bytes.subarray(p+30,p+30+length));
  if(!file||Object.hasOwn(files,file)||start+size>bytes.length||size!==u32(p+22))throw Error("Paquete de plantilla inválido.");
  files[file]=decode.decode(bytes.subarray(start,start+size));p=start+size;
 }
 if(p+4>bytes.length||u32(p)!==0x02014b50)throw Error("Falta el índice del paquete de plantilla.");
 return files;
}
function toSerial(date){return (Date.parse(date+"T00:00:00Z")-Date.UTC(1899,11,30))/86400000}
function beforeTag(input,close,suffix){if(input.split(close).length!==2)throw Error("Estructura inesperada: "+close);return input.replace(close,suffix+close);}
function xlsx(model){
 const notes=model.template.detail+": "+(model.example?model.template.job+"\n"+model.d.notes:"");
 const p=storedEntries(makeFormulaXlsx({...model.d,notes},model.s));
 const workbook="xl/workbook.xml",worksheet="xl/worksheets/sheet1.xml",styles="xl/styles.xml";
 p[workbook]=p[workbook].replaceAll("Editable document","Factura editable");
 if((p[workbook].match(/Factura editable/g)||[]).length!==2)throw Error("Falta localizar el nombre de hoja y el área de impresión.");
 const textCount=new Set();
 p[worksheet]=p[worksheet].replace(/<t xml:space="preserve">([^<]*)<\/t>/g,(full,raw)=>{
  for(const [src,dst] of lineLabels) if(xml(src)===raw){textCount.add(src);return '<t xml:space="preserve">'+xml(src==="INVOICE"?"FACTURA | "+variantLabel(model):dst)+'</t>';}
  return full;
 });
 for(const required of ["INVOICE","From","To","Issued","Due","Description","Quantity","Unit price","Tax","Total tax","Notes","Edit quantity, price, tax, document discount and shipping. Allocation uses largest remainder; ties go to the first row."])if(!textCount.has(required))throw Error("No se localizó "+required);
 // Date entry cells are real serial dates, with a neutral four-digit year print style.
 p[styles]=beforeTag(p[styles].replace('<numFmts count="2">','<numFmts count="3">'),"</numFmts>",'<numFmt numFmtId="166" formatCode="yyyy-mm-dd"/>');
 p[styles]=beforeTag(p[styles].replace('<cellXfs count="9">','<cellXfs count="10">'),"</cellXfs>",'<xf numFmtId="166" fontId="0" fillId="3" borderId="1" xfId="0" applyNumberFormat="1"/>');
 for(const [ref,date] of [["B4",model.d.issueDate],["B5",model.d.dueDate]]){
  const pattern=new RegExp('<c r="'+ref+'"[^>]*>[\\s\\S]*?<\\/c>','g');
  if((p[worksheet].match(pattern)||[]).length!==1)throw Error("Falta la fecha en "+ref);
  p[worksheet]=p[worksheet].replace(pattern,date?'<c r="'+ref+'" s="9"><v>'+toSerial(date)+'</v></c>':'<c r="'+ref+'" s="9"/>');
 }
 if(!model.example)p[worksheet]=p[worksheet].replace("<cols>",'<sheetViews><sheetView workbookViewId="0" showZeros="0"/></sheetViews><cols>');
 // The native calculation engine's formula XML and the scale/precision limits above are untouched.
 return zip(p);
}
const wordNS="http://schemas.openxmlformats.org/wordprocessingml/2006/main";
function docx(model){
 const para=(s,bold=false,size=22,ink="24303A",after=95)=>'<w:p><w:pPr><w:spacing w:after="'+after+'"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial"/><w:lang w:val="es-US"/>'+(bold?"<w:b/>":"")+'<w:color w:val="'+ink+'"/><w:sz w:val="'+size+'"/></w:rPr><w:t xml:space="preserve">'+xml(s)+'</w:t></w:r></w:p>';
 const table=(rows,widths,header=false)=>'<w:tbl><w:tblPr><w:tblW w:w="'+widths.reduce((a,b)=>a+b,0)+'" w:type="dxa"/><w:tblLayout w:type="fixed"/><w:tblBorders><w:insideH w:val="single" w:sz="6" w:color="DDD1C4"/><w:bottom w:val="single" w:sz="6" w:color="DDD1C4"/></w:tblBorders></w:tblPr><w:tblGrid>'+widths.map(w=>'<w:gridCol w:w="'+w+'"/>').join("")+'</w:tblGrid>'+rows.map((row,i)=>'<w:tr><w:trPr><w:cantSplit/>'+(header&&i===0?"<w:tblHeader/>":"")+'</w:trPr>'+widths.map((w,j)=>'<w:tc><w:tcPr><w:tcW w:w="'+w+'" w:type="dxa"/>'+(header&&i===0?'<w:shd w:val="clear" w:fill="F1E4D9"/>':"")+'</w:tcPr>'+para(row[j]||"",header&&i===0,20,"24303A",70)+'</w:tc>').join("")+'</w:tr>').join("")+'</w:tbl>';
 const content=para("FACTURA",true,44,"722927",150)+para(model.template.label+" | "+variantLabel(model),true,23,"722927",180)+
 table(model.rows,[3300,6800])+para("")+table([headings,...model.items],[3900,1100,1700,1500,1900],true)+para("")+
 table(model.amounts,[6700,3400])+para("Notas: "+model.d.notes,false,22,"24303A",130)+para(receiptsNote,false,19,"4D4A46");
 return zip({"[Content_Types].xml":'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
 "_rels/.rels":'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
 "word/document.xml":'<?xml version="1.0" encoding="utf-8"?><w:document xmlns:w="'+wordNS+'"><w:body>'+content+'<w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="830" w:right="940" w:bottom="830" w:left="940" w:header="520" w:footer="520" w:gutter="0"/></w:sectPr></w:body></w:document>'});
}
function pdf(model,paper){
 if(paper!=="letter"&&paper!=="a4")throw Error("Tamaño de papel no compatible.");
 const [W,H]=paper==="letter"?[612,792]:[595,842],M=39,end=W-M,C=end-M;
 const out=[];
 const ink="0.16 0.19 0.21",red="0.45 0.16 0.15",rule="0.76 0.69 0.62";
 const txt=(value,x,y,size=10,{bold=false,color=ink,max=end-x}={})=>{
  const v=safePdfText(value);
  if(v.length*size*.6>max+.02)throw Error("Texto demasiado ancho: "+v);
  out.push(color+" rg BT /"+(bold?"F2":"F1")+" "+size+" Tf 1 0 0 1 "+x+" "+y+" Tm ("+escapePdfText(v)+") Tj ET");
 };
 const line=(x1,y,x2)=>out.push(rule+" RG 0.65 w "+x1+" "+y+" m "+x2+" "+y+" l S");
 const centeredY=H-61;txt("FACTURA",M,centeredY,31,{bold:true,color:red});txt(model.template.label,M,centeredY-25,13,{bold:true});txt(variantLabel(model),M,centeredY-44,10);
 let y=centeredY-72;
 for(const [label,value] of model.rows){txt(label,M,y,10,{bold:true,max:182});txt(value,M+186,y);line(M+184,y-4,end);y-=23;}
 y-=25;
 out.push("0.95 0.90 0.86 rg "+M+" "+(y-7)+" "+C+" 22 re f");
 const offsets=[6,201,262,350,430];
 const compact=["Descripción","Cant.","Precio unit.","Impuesto %","Importe"];
 compact.forEach((v,i)=>txt(v,M+offsets[i],y,9,{bold:true,max:(i<4?offsets[i+1]-offsets[i]:C-offsets[4])-3}));
 y-=29;
 for(const row of model.items){row.forEach((v,i)=>txt(v,M+offsets[i],y,9,{max:(i<4?offsets[i+1]-offsets[i]:C-offsets[4])-3}));line(M,y-8,end);y-=25;}
 y-=13;
 for(const [k,v] of model.amounts){txt(k,M+235,y,10,{bold:k==="Total",max:174});txt(v,M+430,y,10,{bold:k==="Total"});line(M+430,y-5,end);y-=24;}
 y-=10;txt("Notas",M,y,10,{bold:true});y-=17;txt(model.d.notes,M,y,10);line(M,y-5,end);y-=34;
 txt(receiptsNote,M,y,9);txt(paper==="letter"?"Carta (EE. UU.)":"A4",M,29,8);
 const stream=out.join("\n");
 const objs=[null,"<< /Type /Catalog /Pages 2 0 R /Lang (es-US) >>","<< /Type /Pages /Count 1 /Kids [5 0 R] >>",null,null,
 "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 "+W+" "+H+"] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents 6 0 R >>","<< /Length "+stream.length+" >>\nstream\n"+stream+"\nendstream"];
 installPdfFonts(objs);
 let data="%PDF-1.4\n%\xe2\xe3\xcf\xd3\n";const xref=[0];
 for(const [i,obj] of objs.entries())if(i){xref.push(data.length);data+=i+" 0 obj\n"+obj+"\nendobj\n";}
 const head=data.length;
 data+="xref\n0 "+objs.length+"\n0000000000 65535 f \n"+xref.slice(1).map(i=>String(i).padStart(10,"0")+" 00000 n ").join("\n")+"\ntrailer\n<< /Size "+objs.length+" /Root 1 0 R >>\nstartxref\n"+head+"\n%%EOF\n";
 return Uint8Array.from(data,ch=>ch.charCodeAt(0));
}
export function makeAsset(spec){
 const m=templateDocument(spec.id,spec.variant);
 if(spec.format==="pdf")return pdf(m,spec.paper);
 if(spec.format==="xlsx")return xlsx(m);
 if(spec.format==="docx")return docx(m);
 throw Error("Formato no compatible.");
}
export function htmlDocument(){
 const files=assetPlan();
 const sectionEach=templates.map(t=>{
  const m=templateDocument(t.id,"ejemplo");
  const fieldClass=t.id;
  const boxes=["blanco","ejemplo"].map(variant=>'<div class="download-group"><h3>'+variantLabel({example:variant==="ejemplo"})+'</h3><ul>'+files.filter(a=>a.id===t.id&&a.variant===variant).map(a=>{
   const label=a.format==="pdf"?(a.paper==="letter"?"PDF para imprimir, Carta (EE. UU.)":"PDF para imprimir, A4"):a.format==="docx"?"Word editable (DOCX)":"Excel con fórmulas (XLSX)";
   return '<li data-format="'+a.format+'"><a download href="./archivos/'+xml(a.name)+'">'+label+' <span class="sr-only">— '+xml(t.label)+', '+(variant==="blanco"?"en blanco":"ejemplo ficticio")+'</span></a></li>';
  }).join("")+'</ul></div>').join("");
  const dl=m.rows.map(([k,v])=>"<div><dt>"+xml(k)+"</dt><dd>"+xml(v)+"</dd></div>").join("");
  return '<section class="template" data-industry="'+fieldClass+'" aria-labelledby="'+t.id+'"><p class="rubric">Factura en USD</p><h2 id="'+t.id+'">'+xml(t.label)+'</h2><p>'+xml(t.guide)+'</p><p><a class="editor-cta" href="/workspace/invoice-generator/?lang=es-US&amp;template='+xml(t.id)+'">Editar factura de '+xml(t.label.toLowerCase())+'</a></p>'+boxes+
   '<details><summary>Ver ejemplo ficticio: '+xml(t.label.toLowerCase())+'</summary><figure class="preview-art"><img src="./previews/'+xml(t.id)+'.webp" width="527" height="682" loading="lazy" alt="Factura de '+xml(t.label.toLowerCase())+' con los campos y el total del ejemplo ficticio."><figcaption>Imagen generada a partir del PDF descargable en tamaño Carta (EE. UU.).</figcaption></figure><div class="paper"><p class="rubric">Ejemplo ficticio, no se puede cobrar</p><dl>'+dl+'</dl><ul class="lines">'+m.items.filter(row=>row[0]).map(([description,q,price,rate,sum])=>'<li><strong>'+xml(description)+'</strong><br>'+xml(q+" × "+price+" · "+rate+" de impuesto · "+sum)+'</li>').join("")+
   '</ul><dl class="totals">'+m.amounts.map(([k,v])=>"<div><dt>"+xml(k)+"</dt><dd>"+xml(v)+"</dd></div>").join("")+'</dl><p>'+xml(m.d.notes)+'</p></div></details></section>';
 }).join("");
 return '<!doctype html>\n<html lang="es-US"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'self\'; style-src \'self\'; img-src \'self\'; form-action \'none\'; connect-src \'none\'; base-uri \'none\'"><title>Plantillas de facturas gratis en español | Business Document Studio</title><meta name="description" content="Descargue plantillas de factura en español para pequeños negocios de EE. UU. en Word, Excel con fórmulas y PDF listo para imprimir."><link rel="stylesheet" href="./p82.css"><script src="./p82.js" defer></script></head><body><header class="band"><div class="wrap"><span class="brand">Business Document Studio</span></div></header><main class="wrap" id="main-content"><p class="rubric">Recursos para pequeños negocios en EE. UU.</p><h1>Plantillas de facturas en español</h1><nav aria-label="Herramientas de facturación"><a href="/es/generador-de-facturas/">Generador de facturas</a> · <a href="/workspace/invoice-generator/?lang=es-US">Abrir el editor</a> · <a href="/es/generador-de-recibos/">Recibos (pagos recibidos)</a></nav><p class="intro">Elija la plantilla que se parezca a su trabajo y empiece por el archivo en blanco. Si quiere ver cómo describir un servicio, abra el ejemplo ficticio antes de descargar.</p><aside class="remark"><strong>Word</strong> permite editar texto; <strong>Excel</strong> recalcula importes a partir de los campos editables; <strong>PDF</strong> es para imprimir y completar a mano. La tasa de impuesto del ejemplo es solo ilustrativa. Indique la tasa que corresponda a su operación; la plantilla no la determina ni registra pagos.</aside><div class="filters" aria-label="Filtros de plantillas" hidden><label for="industry">Tipo de negocio<select id="industry"><option value="">Todos</option>'+templates.map(t=>'<option value="'+t.id+'">'+xml(t.label)+'</option>').join("")+'</select></label><label for="format">Formato<select id="format"><option value="">Todos</option><option value="pdf">PDF para imprimir</option><option value="docx">Word editable</option><option value="xlsx">Excel con fórmulas</option></select></label><button type="button" id="reset">Quitar filtros</button></div><p id="results" aria-live="polite" role="status"></p><div id="templates">'+sectionEach+'</div><footer><p>'+xml(receiptsNote)+' Los archivos en blanco no contienen datos de clientes. Puede guardar la copia en su dispositivo.</p></footer></main></body></html>\n';
}
export {fixedRoute};

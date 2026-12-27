import {selectRequested} from "./saved-index.mjs";
import {newSpanishInvoice,spanishInvoiceExample,invoiceSnapshot,localInvoiceRecord} from "./core/invoice-es.mjs";
import {cleanDocument} from "./core/documents.mjs";
import {label,documentLanguage,localDetails} from "./core/document-language.mjs";
import {detailRows,detailFields} from "./core/document-details.mjs";
import {listDocuments,saveDocument,issueDocument} from "./document-store.mjs";
import {makePdf} from "./es-exports.mjs";
import {makeDocx,makeXlsx,makeFormulaXlsx,formulaCompatible} from "./es-exports.mjs";
const $=id=>document.getElementById(id),form=$("editor"),el=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n};
const dictionary={title:"Invoice generator",intro:"Prepare a US-dollar invoice. Your data stays in this browser.",ui:"Interface language",drafts:"Invoice drafts",shared:"Drafts are stored in the site's shared document library.",saved:"Saved invoices",open:"Open",new:"New invoice",sample:"Fictional example",details:"Invoice details",items:"Products or services",decimal:"Use a decimal point, for example 19.99. Enter the tax rate applicable to your transaction.",add:"Add line",adjustments:"Adjustments and terms",inclusive:"Prices include tax",notes:"Notes and terms",save:"Save draft",issue:"Confirm invoice for tracking",preview:"Preview",paper:"PDF paper size",pdf:"Download PDF",word:"Download Word",xlsx:"Excel (values)",formula:"Excel (formulas)",print:"Print",disclaimer:"Downloading does not send an invoice or record payment. Verify the applicable tax rate independently."};
const spanish={fileLanguage:"Idioma del documento",business:"Negocio",customer:"Cliente",number:"Número de factura",issueDate:"Fecha de emisión",dueDate:"Fecha de vencimiento",currency:"Moneda",description:"Descripción",quantity:"Cantidad",price:"Precio unitario",taxRate:"Impuesto %",discount:"Descuento de factura",shipping:"Envío",shippingRate:"Impuesto de envío %",lineDiscountMode:"Tipo de descuento",lineDiscount:"Descuento por partida",none:"Ninguno",amount:"Importe",percent:"Porcentaje",remove:"Eliminar partida",line:"Partida",choose:"Seleccionar borrador",unsaved:"Cambios sin guardar",saved:"Guardado en este navegador",invalid:"Revise fechas, cantidades, precios, descuentos e impuestos. Use un punto decimal.",required:"Ingrese negocio, cliente, número y descripción de cada partida.",conflict:"No se pudo guardar o abrir el borrador. Si cambió en otra pestaña, vuelva a abrirlo. Los cambios actuales siguen aquí.",discard:"¿Descartar los cambios no guardados?",confirmIssue:"¿Confirmar esta factura real para seguimiento? No se registrará un pago ni se enviará la factura.",issued:"Factura confirmada. No se registró ningún pago.",example:"Ejemplo ficticio: no se puede guardar ni emitir.",savedExample:"Cree una factura nueva para usar sus propios datos.",exported:"Archivo generado.",exportError:"No se pudo generar el archivo. Revise los datos o use la opción de impresión.",readonly:"Factura confirmada; no se puede modificar.",noSelection:"Seleccione un borrador.",businessAddress:"Dirección del negocio",businessContact:"Contacto del negocio",customerAddress:"Dirección del cliente",customerContact:"Contacto del cliente",purchaseOrderNumber:"Orden de compra / referencia"};
const english={fileLanguage:"Document language",business:"Business",customer:"Customer",number:"Invoice number",issueDate:"Issue date",dueDate:"Due date",currency:"Currency",description:"Description",quantity:"Quantity",price:"Unit price",taxRate:"Tax %",discount:"Document discount",shipping:"Shipping",shippingRate:"Shipping tax %",lineDiscountMode:"Line discount type",lineDiscount:"Line discount",none:"None",amount:"Amount",percent:"Percent",remove:"Remove line",line:"Line",choose:"Select draft",unsaved:"Unsaved changes",saved:"Saved in this browser",invalid:"Check dates, quantities, prices, discounts and taxes. Use a decimal point.",required:"Enter business, customer, number and every line description.",conflict:"Could not save or open the draft. If it changed in another tab, reopen it. Your current edits remain here.",discard:"Discard unsaved changes?",confirmIssue:"Confirm this real invoice for tracking? No payment will be recorded and no invoice sent.",issued:"Invoice confirmed. No payment was recorded.",example:"Fictional example: cannot be saved or issued.",savedExample:"Create a new invoice to use your own details.",exported:"File generated.",exportError:"Could not generate the file. Check values or use Print.",readonly:"Confirmed invoice; it cannot be edited.",noSelection:"Select a draft.",businessAddress:"Business address",businessContact:"Business contact",customerAddress:"Customer address",customerContact:"Customer contact",purchaseOrderNumber:"Purchase order / reference"};
const initial=Object.fromEntries([...document.querySelectorAll("[data-copy]")].map(n=>[n.dataset.copy,n.textContent]));
let ui="es-US",active=null,records=[],base=null,dirty=false,example=false,busy=false,valid=null,snapshot=null;
const tr=k=>(ui==="es-US"?spanish:english)[k]??(ui==="es-US"?initial:dictionary)[k]??k;
const today=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-")};
const staticFields=[["number",64],["issueDate",10,"date"],["dueDate",10,"date"],["business",160],["customer",160],...detailFields.map(([k,,max])=>[k,max])];
const lineFields=[["description",500],["quantity",25],["price",25],["taxRate",25]];
function field(parent,key,max,type="text",choices=null,id=key){
 const l=el("label"),s=el("span",tr(key)),input=el(choices?"select":"input");s.dataset.dynamic=key;l.append(s,input);input.id=id;
 if(choices)for(const [value,text,trans] of choices){const opt=new Option(trans?tr(text):text,value);if(trans)opt.dataset.dynamic=text;input.append(opt)}
 else{input.type=type;input.maxLength=max;if(["quantity","price","taxRate","discount","shipping","shippingRate","lineDiscount"].includes(key))input.inputMode="decimal"}
 parent.append(l);return input;
}
field($("details"),"fileLanguage",0,"text",[["es-US","Español (EE. UU.)"],["en-US","English (US)"]],"language");
field($("details"),"currency",0,"text",["USD","EUR","GBP","CAD","AUD","JPY","KWD"].map(x=>[x,x]));
for(const [k,max,type] of staticFields)field($("details"),k,max,type);
for(const k of ["discount","shipping","shippingRate"])field($("adjustments"),k,25);
function addLine(value={description:"",quantity:"1",price:"0",taxRate:"0"}){
 const r=el("fieldset"),legend=el("legend"),grid=el("div");r.className="es-item";grid.className="es-fields";r.append(legend,grid);$("items").append(r);
 for(const [k,max] of lineFields){const n=field(grid,k,max,"text",null,"");n.removeAttribute("id");n.dataset.key=k;n.value=value[k]}
 const mode=field(grid,"lineDiscountMode",0,"text",[["none","none",true],["amount","amount",true],["percent","percent",true]],"");mode.removeAttribute("id");mode.dataset.key="mode";mode.value=value.discountPercent!==undefined?"percent":value.lineDiscount!==undefined?"amount":"none";
 const v=field(grid,"lineDiscount",25,"text",null,"");v.removeAttribute("id");v.dataset.key="discount";v.value=value.discountPercent??value.lineDiscount??"0";
 const b=el("button",tr("remove"));b.dataset.dynamic="remove";b.type="button";b.onclick=()=>{if($("items").children.length>1){r.remove();renumber();changed()}};r.append(b);renumber();
}
function renumber(){[...$("items").children].forEach((r,i)=>{r.querySelector("legend").textContent=tr("line")+" "+(i+1);r.querySelector("button").disabled=$("items").children.length<=1||!!(active?.status==="issued")});$("add").disabled=$("items").children.length>=1000||active?.status==="issued"}
function say(key,extra=""){$("status").textContent=tr(key)+(extra?" · "+extra:"");$("status").dataset.status=key;$("status").dataset.extra=extra}
function read(){
 const d={...base,language:$("language").value,currency:$("currency").value,notes:$("notes").value,inclusive:$("inclusive").checked,example:false};
 for(const [k] of staticFields)d[k]=$(k).value;
 for(const k of ["discount","shipping","shippingRate"])d[k]=$(k).value;
 d.lines=[...$("items").children].map(r=>{const x=Object.fromEntries(lineFields.map(([k])=>[k,r.querySelector('[data-key="'+k+'"]').value])),mode=r.querySelector('[data-key="mode"]').value,v=r.querySelector('[data-key="discount"]').value;if(mode==="amount")x.lineDiscount=v;else if(mode==="percent")x.discountPercent=v;return x});
 return d;
}
function load(d,record=null,fictional=false){
 base=d;active=record;dirty=false;example=fictional;for(const [k] of staticFields)$(k).value=d[k]??"";for(const k of ["currency","discount","shipping","shippingRate","notes"])$(k).value=d[k];$("language").value=documentLanguage(d);$("inclusive").checked=d.inclusive;
 $("items").replaceChildren();d.lines.forEach(addLine);for(const n of form.querySelectorAll("input,select,textarea,button"))n.disabled=record?.status==="issued";renumber();say(fictional?"example":record?.status==="issued"?"issued":record?"saved":"unsaved",record?"r"+record.revision:"");render()
}
function render(){
 const d=read(),paper=$("paper");paper.replaceChildren();valid=null;snapshot=null;$("error").textContent="";$("exportStatus").textContent="";
 try{valid=cleanDocument(d);snapshot=invoiceSnapshot(valid)}catch{$("error").textContent=tr("invalid")}
 if(valid){
  if(d.logo){const img=el("img");img.src="data:image/png;base64,"+d.logo;img.alt="Logo";img.className="es-logo";paper.append(img)}
  paper.append(el("h3",label(d,"INVOICE")+" "+d.number));const dl=el("dl");for(const [k,v] of [[label(d,"From"),d.business],[label(d,"To"),d.customer],[label(d,"Issued"),d.issueDate],[label(d,"Due"),d.dueDate],[label(d,"Currency"),d.currency],...localDetails(d,detailRows(d))])dl.append(el("dt",k),el("dd",v));paper.append(dl);
  const table=el("table"),head=el("thead"),hr=el("tr"),body=el("tbody");
  for(const k of ["Description","Quantity","Unit price","Tax %","Gross"]){const th=el("th",label(d,k));th.scope="col";hr.append(th)}head.append(hr);
  for(const [i,r] of d.lines.entries()){const row=el("tr");for(const v of [r.description,r.quantity,r.price,r.taxRate+"%",snapshot.gross[i]])row.append(el("td",v));body.append(row)}table.append(head,body);paper.append(table);
  const totals=el("dl");for(const [k,v] of [["Subtotal",snapshot.subtotal],["Line discounts",snapshot.line_discount_total],["Document discount",snapshot.document_discount],["Shipping",snapshot.shipping],[d.inclusive?"Tax included":"Tax",snapshot.tax],["Total",snapshot.total]]){const dt=el("dt",label(d,k)),dd=el("dd",d.currency+" "+v);if(k==="Total")dd.className="es-total";totals.append(dt,dd)}paper.append(totals,el("p",label(d,"Notes")+": "+d.notes));
 }
 const ready=valid&&snapshot&&d.business.trim()&&d.customer.trim()&&d.number.trim()&&d.lines.every(x=>x.description.trim())&&!example;
 for(const k of ["pdf","word","xlsx","print"])$(k).disabled=!ready;
 $("formula").disabled=!ready||!formulaCompatible(d);$("save").disabled=example||!valid||active?.status==="issued"||busy;$("issue").disabled=!ready||!active||dirty||active.status==="issued"||busy;
}
function changed(){dirty=true;say(example?"example":"unsaved");render()}
form.addEventListener("input",changed);form.addEventListener("change",changed);form.addEventListener("submit",e=>e.preventDefault());
$("add").onclick=()=>{if($("items").children.length<1000){addLine();changed()}};
function updateLocale(){
 document.documentElement.lang=ui;
 const menu=document.querySelector(".workspace-menu"),navLabel=["Directorio de herramientas","Crear documento","Documentos por sector","Recibos y notas de crédito","Pedidos y entregas","Seguimiento de facturas","Plantillas","Calculadoras"];
 if(menu){const summary=menu.querySelector("summary");summary.textContent=ui==="es-US"?"Herramientas":"Tools";const links=[...menu.querySelectorAll("nav a")];for(const [i,a] of links.entries()){if(!a.dataset.english)a.dataset.english=a.textContent;const names={"Public tool directory":"Directorio de herramientas","Quick Create":"Crear documento","Industry documents":"Documentos por sector","Receipts & credit notes":"Recibos y notas de crédito","Orders & deliveries":"Pedidos y entregas","Invoice tracker":"Seguimiento de facturas","Templates":"Plantillas","Calculators":"Calculadoras"};a.textContent=ui==="es-US"?(names[a.dataset.english]??a.dataset.english):a.dataset.english;}}
 document.querySelectorAll("[data-copy]").forEach(n=>n.textContent=tr(n.dataset.copy));document.querySelectorAll("[data-dynamic]").forEach(n=>n.textContent=tr(n.dataset.dynamic));renumber();if($("status").dataset.status)say($("status").dataset.status,$("status").dataset.extra);refreshSelect();render()
}
$("uiLanguage").onchange=()=>{ui=$("uiLanguage").value;updateLocale()};
function refreshSelect(){const value=$("records").value;$("records").replaceChildren(new Option(tr("choose"),""),...records.map(r=>new Option((r.document.number||"—")+" · "+r.document.business+" · r"+r.revision,r.id)));$("records").value=active?.id??value}
async function refresh(){records=(await listDocuments()).filter(localInvoiceRecord);refreshSelect();selectRequested($("records"));}
const discard=()=>!dirty||confirm(tr("discard"));
async function run(fn){if(busy)return;busy=true;const locks=[...form.querySelectorAll("input,select,textarea,button"),...["new","open","sample","records","uiLanguage"].map($)].map(n=>[n,n.disabled]);for(const [n] of locks)n.disabled=true;try{await fn()}catch{say("conflict")}finally{busy=false;for(const [n,v] of locks)n.disabled=v||form.contains(n)&&active?.status==="issued";renumber();render()}}
$("new").onclick=()=>{if(discard())load(newSpanishInvoice(today()))};
$("sample").onclick=()=>{if(discard())load(spanishInvoiceExample(),null,true)};
$("open").onclick=()=>{const id=$("records").value;if(!id){say("noSelection");return}if(discard())run(async()=>{await refresh();const r=records.find(x=>x.id===id);if(!r)throw Error("Missing draft");load(r.document,r)})};
$("save").onclick=()=>run(async()=>{if(example)return;const saved=await saveDocument(read(),active);active=saved;dirty=false;say("saved","r"+saved.revision);await refresh()});
$("issue").onclick=()=>{if(!example&&active&&!dirty&&confirm(tr("confirmIssue")))run(async()=>{const saved=await issueDocument(active,read(),today());load(saved.document,saved);await refresh()})};
async function logoPixels(d){if(!d.logo)return null;const img=el("img");img.src="data:image/png;base64,"+d.logo;await img.decode();const c=el("canvas");c.width=img.naturalWidth;c.height=img.naturalHeight;const ctx=c.getContext("2d");ctx.drawImage(img,0,0);return {width:c.width,height:c.height,rgba:ctx.getImageData(0,0,c.width,c.height).data}}
function download(bytes,type,ext,d){const url=URL.createObjectURL(new Blob([bytes],{type})),a=el("a");a.href=url;a.download=(d.number.replace(/[^A-Za-z0-9_-]/g,"_").slice(0,64)||"factura")+"."+ext;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1500)}
for(const [id,ext,type,fn] of [["pdf","pdf","application/pdf",async(d,s)=>makePdf(d,s,{paper:$("paperSize").value,logoPixels:await logoPixels(d)})],["word","docx","application/vnd.openxmlformats-officedocument.wordprocessingml.document",makeDocx],["xlsx","xlsx","application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",makeXlsx],["formula","xlsx","application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",makeFormulaXlsx]])$(id).onclick=async()=>{try{const d=cleanDocument(read()),s=invoiceSnapshot(d);if(example)return;download(await fn(d,s),type,ext,d);$("exportStatus").textContent=tr("exported")}catch{$("exportStatus").textContent=tr("exportError")}};
$("print").onclick=()=>window.print();
window.addEventListener("beforeunload",e=>{if(dirty||busy){e.preventDefault();e.returnValue=""}});
load(newSpanishInvoice(today()));updateLocale();refresh().catch(()=>say("conflict"));

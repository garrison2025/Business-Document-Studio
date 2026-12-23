import {paymentLabel,manualReceipt,trackedReceipt,receiptDocument} from "./core/receipt-es.mjs";
import {allInvoices} from "./tracker-store.mjs";
import {downloadStructured} from "./structured-export.mjs";
const $=id=>document.getElementById(id),form=$("payment"),source=$("source"),paper=$("receipt");
const today=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-")};
const node=(tag,text)=>{const n=document.createElement(tag);n.textContent=text;return n};
let current=null,reviewedRevision=null,version=0,outputSequence=0;
$("date").max=today();
function render(){
 paper.replaceChildren();paper.dataset.size=$("size").value;paper.lang=$("language").value;
 $("word").disabled=$("print").disabled=!current;
 if(!current)return;
 const d=receiptDocument(current,paper.lang),list=document.createElement("dl");
 for(const [label,value] of d.rows.slice(1)){const group=document.createElement("div");group.append(node("dt",label),node("dd",value));list.append(group)}
 paper.append(node("h2",d.rows[0][1]),list,node("p",d.notice));
}
function clear(){version++;current=null;reviewedRevision=null;$("status").textContent="";render()}
form.oninput=e=>{clear();if(e.target!==$("confirmed"))$("confirmed").checked=false};
form.onsubmit=e=>{
 e.preventDefault();clear();
 try{current=manualReceipt({...Object.fromEntries(new FormData(form)),confirmed:$("confirmed").checked},today());render();$("status").textContent="Recibo preparado. No se añadió ningún pago."}
 catch{$("status").textContent="Revise los campos. Use un importe positivo con punto decimal y hasta dos decimales. La fecha no puede ser futura."}
};
$("language").onchange=$("size").onchange=()=>{outputSequence++;render()};
window.addEventListener("pagehide",()=>{version++;outputSequence++});
const ids=new Map();
async function refresh(){
 clear();form.hidden=!!source.value;
 if(!source.value)return;
 const id=version,[invoice,payment]=ids.get(source.value);
 try{
  const record=(await allInvoices()).find(r=>r.id===invoice);
  if(version!==id)return;
  current=trackedReceipt(record,payment,today());reviewedRevision=record.revision;render();$("status").textContent="Pago confirmado. Esta copia no modifica el historial.";
 }catch{if(version===id)$("status").textContent="No se encontró el pago confirmado. Actualice la página."}
}
source.onchange=()=>{$("confirmed").checked=false;refresh()};
window.addEventListener("pageshow",e=>{if(e.persisted)refresh()});
async function output(print){
 const selected=source.value,snapshot=current,revision=reviewedRevision,view=version,sequence=++outputSequence,language=paper.lang,size=$("size").value;
 if(!snapshot)return;
 const unchanged=()=>view===version&&sequence===outputSequence&&source.value===selected&&current===snapshot&&paper.lang===language&&$("size").value===size;
 if(selected){
  const idsAtClick=ids.get(selected);if(!idsAtClick)return;
  const [invoice,payment]=idsAtClick;
  try{
   const record=(await allInvoices()).find(r=>r.id===invoice);
   if(!unchanged())return;
   if(snapshot.invoiceId!==invoice||snapshot.paymentId!==payment||!record||record.status!=="issued"||!Number.isSafeInteger(record.revision))throw Error("Unverifiable receipt");
   const latest=trackedReceipt(record,payment,today());
   if(record.revision!==revision||JSON.stringify(latest)!==JSON.stringify(snapshot)){
    version++;current=latest;reviewedRevision=record.revision;render();
    $("status").textContent="El pago ha cambiado. Revise la vista previa y vuelva a elegir la descarga o la impresión.";return;
   }
  }catch{if(unchanged()){clear();$("status").textContent="No se pudo verificar este pago. Vuelva a seleccionarlo antes de descargar o imprimir."}return}
 }
 if(!unchanged())return;
 if(print)window.print();
 else downloadStructured(receiptDocument(snapshot,language),snapshot.id,"docx");
}
$("word").onclick=()=>output(false);$("print").onclick=()=>output(true);
try{
 for(const inv of await allInvoices())for(const e of inv.events){
  if(e.kind!=="payment"||!e.confirmed)continue;
  const key=String(ids.size+1);ids.set(key,[inv.id,e.id]);
  source.add(new Option([inv.number,inv.customer,e.date,inv.currency+" "+paymentLabel(e.amount,inv.currency),e.reference,e.id].filter(Boolean).join(" · "),key));
 }
 $("trackerInfo").textContent=ids.size?"Los pagos guardados se consultan sin modificarlos.":"No hay pagos confirmados en este navegador.";
}catch{$("trackerInfo").textContent="No se pudo consultar el historial local. Puede completar el recibo a mano."}

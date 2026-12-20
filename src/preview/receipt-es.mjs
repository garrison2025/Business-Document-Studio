import {paymentLabel,manualReceipt,trackedReceipt,receiptDocument} from "./core/receipt-es.mjs";
import {allInvoices} from "./tracker-store.mjs";
import {downloadStructured} from "./structured-export.mjs";
const $=id=>document.getElementById(id),form=$("payment"),source=$("source"),paper=$("receipt");
const today=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-")};
const node=(tag,text)=>{const n=document.createElement(tag);n.textContent=text;return n};
let current=null,version=0;
$("date").max=today();
function render(){
 paper.replaceChildren();paper.dataset.size=$("size").value;paper.lang=$("language").value;
 $("word").disabled=$("print").disabled=!current;
 if(!current)return;
 const d=receiptDocument(current,paper.lang),list=document.createElement("dl");
 for(const [label,value] of d.rows.slice(1)){const group=document.createElement("div");group.append(node("dt",label),node("dd",value));list.append(group)}
 paper.append(node("h2",d.rows[0][1]),list,node("p",d.notice));
}
function clear(){version++;current=null;$("status").textContent="";render()}
form.oninput=e=>{clear();if(e.target!==$("confirmed"))$("confirmed").checked=false};
form.onsubmit=e=>{
 e.preventDefault();clear();
 try{current=manualReceipt({...Object.fromEntries(new FormData(form)),confirmed:$("confirmed").checked},today());render();$("status").textContent="Recibo preparado. No se añadió ningún pago."}
 catch{$("status").textContent="Revise los campos. Use un importe positivo con punto decimal y hasta dos decimales. La fecha no puede ser futura."}
};
$("language").onchange=$("size").onchange=render;
const ids=new Map();
async function refresh(){
 clear();form.hidden=!!source.value;
 if(!source.value)return;
 const id=version,[invoice,payment]=ids.get(source.value);
 try{
  const record=(await allInvoices()).find(r=>r.id===invoice);
  if(version!==id)return;
  current=trackedReceipt(record,payment,today());render();$("status").textContent="Pago confirmado. Esta copia no modifica el historial.";
 }catch{if(version===id)$("status").textContent="No se encontró el pago confirmado. Actualice la página."}
}
source.onchange=()=>{$("confirmed").checked=false;refresh()};
window.addEventListener("pageshow",e=>{if(e.persisted)refresh()});
async function output(print){
 if(source.value)await refresh();
 if(!current)return;
 if(print)window.print();
 else downloadStructured(receiptDocument(current,paper.lang),current.id,"docx");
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

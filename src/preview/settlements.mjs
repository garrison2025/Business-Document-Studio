import {compileSettlement,settlementRows,calculateCreditItems} from "./core/settlements.mjs";
import {downloadStructured} from "./structured-export.mjs";
const $=id=>document.getElementById(id),v=id=>$(id).value,today=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-")};
function node(tag,text){const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n}
function add(){if($("stLines").children.length>=500)return;const row=node("div");row.className="op-row";for(const [label,k,def] of [["Description","description",""],["Qty","quantity","1"],["Unit price","price","0"],["Tax %","taxRate","0"]]){const l=node("label",label),i=node("input");i.dataset.key=k;i.value=def;i.maxLength=k==="description"?500:25;if(k!=="description")i.inputMode="decimal";l.append(i);row.append(l)}const b=node("button","×");b.type="button";b.setAttribute("aria-label","Remove item");b.onclick=event=>{
 const keyboard=event.detail===0&&document.activeElement===b;
 const next=keyboard?(row.nextElementSibling||row.previousElementSibling):null;
 row.remove();
 const lines=$("stLines");
 if(!lines.children.length)add();
 $("stConfirmed").checked=false;
 render();
 if(keyboard){
  const target=(next||lines.firstElementChild)?.querySelector('[data-key="description"]');
  if(target&&!target.disabled){
   target.focus({preventScroll:true});
   const {top,bottom}=target.getBoundingClientRect();
   if(top<0||bottom>window.innerHeight)target.scrollIntoView({block:"center",inline:"nearest"});
  }
 }
};row.append(b);$("stLines").append(row)}
function read(){return {kind:v("stKind"),creditMode:$("stCreditMode")?.value||"amount",number:v("stNumber"),from:v("stFrom"),to:v("stTo"),date:v("stDate"),currency:v("stCurrency"),amount:v("stAmount"),reference:v("stReference"),method:v("stMethod"),purpose:v("stPurpose"),tendered:v("stTendered"),property:v("stProperty"),periodStart:v("stStart"),periodEnd:v("stEnd"),rentDue:v("stRentDue"),originalDate:v("stOriginalDate"),originalTotal:v("stOriginalTotal"),priorCredit:v("stPriorCredit"),reason:v("stReason"),discount:v("stDiscount"),inclusive:$("stInclusive").checked,notes:v("stNotes"),confirmed:$("stConfirmed").checked,lines:[...$("stLines").children].map(r=>Object.fromEntries([...r.querySelectorAll("input")].map(i=>[i.dataset.key,i.value])))}}
let current=null,wasItemized=false;
const itemized=()=>v("stKind")==="credit"&&$("stCreditMode")?.value==="itemized";
function render(){if(itemized()){try{$("stAmount").value=calculateCreditItems(read()).total}catch{$("stAmount").value=""}}const box=$("stPaper");box.replaceChildren();box.classList.remove("preview-empty");try{current=compileSettlement(read(),today());const data=settlementRows(current);box.append(node("h2",current.title.toUpperCase()));for(const r of data.rows.slice(1)){const p=node("p",r.join(": "));if(["Amount received","Credit amount"].includes(r[0]))p.className="op-total";box.append(p)}if(data.items.length){const t=node("table"),h=node("thead"),tr=node("tr");for(const cell of data.items[0])tr.append(node("th",cell));h.append(tr);t.append(h);const b=node("tbody");for(const row of data.items.slice(1)){const tr=node("tr");for(const c of row)tr.append(node("td",c));b.append(tr)}t.append(b);box.append(t)}if(data.notes)box.append(node("p","Notes: "+data.notes));box.append(node("p",data.notice));$("stError").textContent=""}catch(e){current=null;box.classList.add("preview-empty");box.append(node("h2","Your transaction preview"),node("p","Enter the actual parties, date, purpose and amount. Confirm only a transaction that really occurred."),node("p","No document is generated until the required details are valid."));$("stError").textContent=e.message}for(const id of ["stWord","stPrint","stExcel"])$(id).disabled=!current}
function sync(){const k=v("stKind"),credit=k==="credit",items=itemized();for(const kind of ["cash","rent","credit"])$(kind+"Fields").hidden=k!==kind;$("salesFields").hidden=k!=="sales"&&!items;if($("stItemHeading"))$("stItemHeading").textContent=items?"Credited items":"Sale items";$("stAmount").readOnly=items;if(wasItemized&&!items)$("stAmount").value="";wasItemized=items;$("methodWrap").hidden=credit||k==="cash";$("purposeWrap").hidden=k!=="receipt"&&k!=="cash";$("stFromLabel").textContent=credit?"Issued by":"Received by";$("stToLabel").textContent=credit?"Customer":"Received from";$("stAmountLabel").textContent=items?"Calculated credit amount":credit?"Credit amount":"Amount received";$("stConfirmed").checked=false;render()}
$("stKind").onchange=sync;if($("stCreditMode"))$("stCreditMode").onchange=sync;$("stAdd").onclick=()=>{add();$("stConfirmed").checked=false;render()};for(const event of ["input","change"])$("stEditor").addEventListener(event,e=>{if(e.target.id!=="stKind"){if(e.target.id!=="stConfirmed")$("stConfirmed").checked=false;render()}});
$("stPrint").onclick=()=>{render();if(current)window.print()};
for(const [id,format] of [["stWord","docx"],["stExcel","xlsx"]])$(id).onclick=()=>{render();if(!current)return;try{downloadStructured(settlementRows(current),current.number,format);$("stStatus").textContent="Document generated locally."}catch(e){$("stStatus").textContent=e.message}};
for(const id of ["stDate","stStart","stEnd","stOriginalDate"])$(id).value=today();$("stDate").max=today();add();if(["receipt","cash","rent","sales","credit"].includes(document.body.dataset.preset))$("stKind").value=document.body.dataset.preset;sync();

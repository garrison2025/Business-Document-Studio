import {compileSettlement,settlementRows} from "./core/settlements.mjs";
import {downloadStructured} from "./structured-export.mjs";
const $=id=>document.getElementById(id),v=id=>$(id).value,today=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-")};
function node(tag,text){const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n}
function focusDescription(row){
 const target=row?.querySelector('[data-key="description"]');
 if(target&&!target.disabled){
  target.focus({preventScroll:true});
  const {top,bottom}=target.getBoundingClientRect();
  if(top<0||bottom>window.innerHeight)target.scrollIntoView({block:"center",inline:"nearest"});
 }
}
function add(){if($("stLines").children.length>=500)return;const row=node("div");row.className="op-row";for(const [label,k,def] of [["Description","description",""],["Qty","quantity","1"],["Unit price","price","0"],["Tax %","taxRate","0"]]){const l=node("label",label),i=node("input");i.dataset.key=k;i.value=def;i.maxLength=k==="description"?500:25;if(k!=="description")i.inputMode="decimal";l.append(i);row.append(l)}const b=node("button","×");b.type="button";b.setAttribute("aria-label","Remove item");b.onclick=event=>{
 const keyboard=event.detail===0&&document.activeElement===b;
 const next=keyboard?(row.nextElementSibling||row.previousElementSibling):null;
 row.remove();
 const lines=$("stLines");
 if(!lines.children.length)add();
 $("stConfirmed").checked=false;
 render();
 if(keyboard)focusDescription(next||lines.firstElementChild);
};row.append(b);$("stLines").append(row);return row}
function read(){return {kind:v("stKind"),number:v("stNumber"),from:v("stFrom"),to:v("stTo"),date:v("stDate"),currency:v("stCurrency"),amount:v("stAmount"),reference:v("stReference"),method:v("stMethod"),purpose:v("stPurpose"),tendered:v("stTendered"),property:v("stProperty"),periodStart:v("stStart"),periodEnd:v("stEnd"),rentDue:v("stRentDue"),originalDate:v("stOriginalDate"),originalTotal:v("stOriginalTotal"),priorCredit:v("stPriorCredit"),reason:v("stReason"),discount:v("stDiscount"),inclusive:$("stInclusive").checked,notes:v("stNotes"),confirmed:$("stConfirmed").checked,lines:[...$("stLines").children].map(r=>Object.fromEntries([...r.querySelectorAll("input")].map(i=>[i.dataset.key,i.value])))}}
let current=null;
function showSettlementError(message){
 const alert=$("stError");
 // Keep one live alert while pointing the two credit-specific rules at the actionable fields.
 if(alert.textContent!==message)alert.textContent=message;
 const invalid=v("stKind")!=="credit"?"":message==="Credit exceeds remaining creditable invoice amount"?"stAmount":
  message==="Credit date cannot precede original invoice"?"stDate":"";
 for(const id of ["stAmount","stDate"]){
  const field=$(id),description=field.getAttribute("aria-describedby");
  const refs=(description||"").split(/\s+/).filter(x=>x&&x!==alert.id);
  if(id===invalid){if(field.getAttribute("aria-invalid")!=="true")field.setAttribute("aria-invalid","true");refs.push(alert.id);}
  else if((description||"").split(/\s+/).includes(alert.id))field.removeAttribute("aria-invalid");
  const next=refs.length?refs.join(" "):null;
  if(next!==description){if(next===null)field.removeAttribute("aria-describedby");else field.setAttribute("aria-describedby",next);}
 }
}
function render(){const box=$("stPaper");box.replaceChildren();box.classList.remove("preview-empty");try{current=compileSettlement(read(),today());const data=settlementRows(current);box.append(node("h2",current.title.toUpperCase()));for(const r of data.rows.slice(1)){const p=node("p",r.join(": "));if(["Amount received","Credit amount"].includes(r[0]))p.className="op-total";box.append(p)}if(data.items.length){const t=node("table"),h=node("thead"),tr=node("tr");for(const cell of data.items[0])tr.append(node("th",cell));h.append(tr);t.append(h);const b=node("tbody");for(const row of data.items.slice(1)){const tr=node("tr");for(const c of row)tr.append(node("td",c));b.append(tr)}t.append(b);box.append(t)}if(data.notes)box.append(node("p","Notes: "+data.notes));box.append(node("p",data.notice));showSettlementError("")}catch(e){current=null;box.classList.add("preview-empty");box.append(node("h2","Your transaction preview"),node("p","Enter the actual parties, date, purpose and amount. Confirm only a transaction that really occurred."),node("p","No document is generated until the required details are valid."));showSettlementError(e.message)}for(const id of ["stWord","stPrint","stExcel"])$(id).disabled=!current}
function sync(){const k=v("stKind"),credit=k==="credit";for(const kind of ["cash","rent","sales","credit"])$(kind+"Fields").hidden=k!==kind;$("methodWrap").hidden=credit||k==="cash";$("purposeWrap").hidden=k!=="receipt";$("stFromLabel").textContent=credit?"Issued by":"Received by";$("stToLabel").textContent=credit?"Customer":"Received from";$("stAmountLabel").textContent=credit?"Credit amount":"Amount received";$("stConfirmed").checked=false;render()}
$("stKind").onchange=sync;$("stAdd").onclick=event=>{const keyboard=event.detail===0&&document.activeElement===$("stAdd"),row=add();$("stConfirmed").checked=false;render();if(keyboard)focusDescription(row)};for(const event of ["input","change"])$("stEditor").addEventListener(event,e=>{if(e.target.id!=="stKind"){if(e.target.id!=="stConfirmed")$("stConfirmed").checked=false;render()}});
$("stPrint").onclick=()=>{render();if(current)window.print()};
for(const [id,format] of [["stWord","docx"],["stExcel","xlsx"]])$(id).onclick=()=>{render();if(!current)return;try{downloadStructured(settlementRows(current),current.number,format);$("stStatus").textContent="Document generated locally."}catch(e){$("stStatus").textContent=e.message}};
for(const id of ["stDate","stStart","stEnd","stOriginalDate"])$(id).value=today();$("stDate").max=today();add();if(["receipt","cash","rent","sales","credit"].includes(document.body.dataset.preset))$("stKind").value=document.body.dataset.preset;sync();

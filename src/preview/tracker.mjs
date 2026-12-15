import {projectLedger} from "./core/ledger.mjs";
import {trackerSummary,receiptFor} from "./core/tracker.mjs";
import {parseBackup} from "./core/backup.mjs";
import {allInvoices,recordEvent,importBackup} from "./tracker-store.mjs";
const $=id=>document.getElementById(id), today=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-")};
let records=[],selected=null;
function el(tag,value,cls){const e=document.createElement(tag);if(value!==undefined)e.textContent=value;if(cls)e.className=cls;return e}
const message=(s,error=false)=>{$("trackerStatus").textContent=error?"":s;$("trackerError").textContent=error?s:""};
function hideReceipt(){$("receiptPanel").hidden=true;$("receipt").replaceChildren()}
function render(){
 const summary=$("summary");summary.replaceChildren();
 for(const g of trackerSummary(records,today())){const a=el("article");a.append(el("h2",g.currency+" · "+g.count+" invoices"));const dl=el("dl");for(const [k,v] of [["Invoiced",g.total],["Net received",g.netPaid],["Outstanding",g.due],["Overdue",g.overdue],["Overpaid",g.overpayment]]){const row=el("div");row.append(el("dt",k),el("dd",g.currency+" "+v));dl.append(row)}a.append(dl);summary.append(a)}
 const q=$("search").value.trim().toLowerCase(),filter=$("filter").value,currency=$("currencyFilter").value,list=$("list");list.replaceChildren();let count=0;
 for(const r of records){const s=projectLedger(r,r.events,today());if(q&&![r.number,r.business,r.customer].some(v=>v.toLowerCase().includes(q)))continue;if(currency&&r.currency!==currency)continue;if(filter&&(filter==="overdue"?!s.overdue:s.state!==filter))continue;count++;
 const row=el("div",undefined,"invoice-row"),a=el("div"),b=el("div");a.append(el("strong",r.number+" · "+r.customer),el("p",r.business+" · Due "+r.dueDate));b.append(el("strong",r.currency+" "+s.due),el("p",s.state+(s.overdue?" · overdue":"")));const btn=el("button","View ledger");btn.type="button";btn.onclick=()=>{selected=r.id;hideReceipt();renderDetail()};row.append(a,b,btn);list.append(row)}
 if(!count)list.append(el("p",records.length?"No invoices match these filters.":"No tracked invoices. Create an invoice in Quick Create, then add it to the tracker.","muted"));
 renderDetail();
}
function renderDetail(){
 const r=records.find(x=>x.id===selected);$("detail").hidden=!r;if(!r)return;
 const s=projectLedger(r,r.events,today());$("detailTitle").textContent=r.number+" · "+r.customer;$("detailBalance").textContent="Outstanding: "+r.currency+" "+s.due+" · "+s.state;
 const list=$("events");list.replaceChildren();
 if(!r.events.length)list.append(el("p","No confirmed transactions.","muted"));
 for(const e of r.events){const row=el("div",undefined,"event-row");row.append(el("span",e.date+" · "+e.kind+" · "+r.currency+" "+e.amount+(e.reference?" · "+e.reference:"")));if(e.kind==="payment"){const b=el("button","Receipt");b.type="button";b.onclick=()=>showReceipt(r,e.id);row.append(b)}list.append(row)}
 originalChoices();
}
function originalChoices(){const r=records.find(x=>x.id===selected),kind=$("eventKind").value,reverse=kind==="refund"||kind==="credit-reversal";$("originalLabel").hidden=!reverse;$("original").replaceChildren();if(r&&reverse){for(const e of r.events.filter(e=>e.kind===(kind==="refund"?"payment":"credit"))){const o=el("option",e.date+" · "+e.amount+" · "+e.id.slice(0,8));o.value=e.id;$("original").append(o)}}}
function showReceipt(r,paymentId){const v=receiptFor(r,paymentId,today()),box=$("receipt");box.replaceChildren();for(const [k,val] of [["Receipt reference",v.id],["Invoice",v.invoiceNumber],["Received by",v.business],["Received from",v.customer],["Payment date",v.paymentDate],["Original payment",v.currency+" "+v.receivedAmount],["Refunds recorded",v.currency+" "+v.refundedAmount],["Method",v.method],["Reference",v.reference]]){const p=el("p");p.append(el("strong",k+": "),document.createTextNode(val));box.append(p)}$("receiptPanel").hidden=false}
async function load(){try{records=await allInvoices();render()}catch(e){message(e.message,true)}}
for(const id of ["search","filter","currencyFilter"])$(id).addEventListener(id==="search"?"input":"change",render);
$("refresh").onclick=()=>{hideReceipt();load()};$("eventKind").onchange=originalChoices;$("printReceipt").onclick=()=>window.print();
$("record").onclick=async()=>{const r=records.find(x=>x.id===selected);if(!r)return;const b=$("record");b.disabled=true;try{if(!$("confirmed").checked)throw Error("Confirm the actual transaction first.");const event={kind:$("eventKind").value,amount:$("amount").value,date:$("eventDate").value,confirmed:true,reversesId:$("original").value,method:$("method").value,reference:$("reference").value};await recordEvent(r.id,r.revision,event,today());$("amount").value="";$("confirmed").checked=false;$("reference").value="";hideReceipt();await load();message("Transaction recorded locally.")}catch(e){message(e.message,true)}finally{b.disabled=false}};
$("backup").onclick=async()=>{try{const fresh=await allInvoices(),url=URL.createObjectURL(new Blob([JSON.stringify({schemaVersion:1,exportedAt:new Date().toISOString(),invoices:fresh},null,2)],{type:"application/json"}));const a=el("a");a.href=url;a.download="invoice-tracker-backup.json";document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1500);message("Export generated. Store it securely.")}catch(e){message(e.message,true)}};
$("restoreBackup").onclick=()=>$("backupFile").click();
$("backupFile").onchange=async()=>{const file=$("backupFile").files[0];$("backupFile").value="";if(!file)return;const b=$("restoreBackup");b.disabled=true;try{if(file.size>10*1024*1024)throw Error("Backup exceeds 10 MB");const raw=await file.text(),rows=parseBackup(raw,today());if(!rows.length)throw Error("Backup contains no invoices");if(!confirm("Import "+rows.length+" validated invoices? Existing records are not overwritten. Conflicts abort the entire import."))return;const count=await importBackup(raw,today());hideReceipt();selected=null;await load();message("Imported "+count+" invoices.")}catch(e){message(e.message,true)}finally{b.disabled=false}};
$("eventDate").value=today();$("eventDate").max=today();load();

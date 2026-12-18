import {hasLinkedCredits,availableLinkedLines} from "./core/linked-credit.mjs";
import {makeTrackerRegister,readTrackerRegister,MIME as XLSX_MIME} from "./tracker-register.mjs";
import {parseTrackerCsv,guessedMapping,analyzeTrackerCsv,writeTrackerCsv,csvFields,maxBytes} from "./core/tracker-csv.mjs";
import {downloadStructured} from "./structured-export.mjs";
import {projectLedger} from "./core/ledger.mjs";
import {trackerSummary,receiptRows,creditRows,previewTrackedCredit} from "./core/tracker.mjs";
import {parseBackup} from "./core/backup.mjs";
import * as store from "./tracker-store.mjs";
const {addCsvInvoices,recordEvent,importBackup,voidInvoice}=store;
function allInvoices(){return store.workspaceDbVersion===9&&typeof store.readWorkspaceInvoicesV9==="function"?store.readWorkspaceInvoicesV9():Promise.reject(Error("Workspace files are from different versions. Reload the latest workspace; saved data has not been removed."));}
const $=id=>document.getElementById(id), today=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-")};
let records=[],selected=null,shownDocument=null,busy=false,linkedContext=null,linkedGeneration=0,receiptGeneration=0;
function el(tag,value,cls){const e=document.createElement(tag);if(value!==undefined)e.textContent=value;if(cls)e.className=cls;return e}
const noPartial=r=>{if(r.some(x=>x.formalReplacement||hasLinkedCredits(x)))throw Error("This workspace has linked credits or formal replacements. Export the full library JSON from Quick Create to retain their links.");return r};
const message=(s,error=false)=>{$("trackerStatus").textContent=error?"":s;$("trackerError").textContent=error?s:""};
function hideReceipt(){receiptGeneration++;shownDocument=null;$("receiptPanel").hidden=true;$("receipt").replaceChildren()}
function invalidateTransaction(){$("confirmed").checked=false}
function invalidateVoid(){$("voidConfirmed").checked=false}
function resetTransaction(){
 clearLinkedCredit();invalidateTransaction();invalidateVoid();
 $("eventKind").value="payment";$("eventDate").value=today();$("voidDate").value=today();
 for(const id of ["amount","method","reference","creditReason","voidBy","voidReason"])$(id).value="";
 $("original").replaceChildren();$("voidPanel").open=false;
}
function render(){
 const summary=$("summary");summary.replaceChildren();
 for(const g of trackerSummary(records,today())){const a=el("article");a.append(el("h2",g.currency+" · "+g.count+" invoices"));const dl=el("dl");for(const [k,v] of [["Invoiced",g.total],["Net received",g.netPaid],["Outstanding",g.due],["Overdue",g.overdue],["Overpaid",g.overpayment]]){const row=el("div");row.append(el("dt",k),el("dd",g.currency+" "+v));dl.append(row)}a.append(dl);summary.append(a)}
 const q=$("search").value.trim().toLowerCase(),filter=$("filter").value,currency=$("currencyFilter").value,list=$("list");list.replaceChildren();let count=0;
 for(const r of records){const s=projectLedger(r,r.events,today());if(q&&![r.number,r.business,r.customer].some(v=>v.toLowerCase().includes(q)))continue;if(currency&&r.currency!==currency)continue;if(filter&&(filter==="overdue"?!s.overdue:s.state!==filter))continue;count++;
 const row=el("div",undefined,"invoice-row"),a=el("div"),b=el("div");a.append(el("strong",r.number+" · "+r.customer),el("p",r.business+" · Due "+r.dueDate));b.append(el("strong",r.currency+" "+s.due),el("p",s.state+(s.overdue?" · overdue":"")));const btn=el("button","View ledger");btn.type="button";btn.onclick=()=>{if(busy)return;if(selected!==r.id)resetTransaction();selected=r.id;hideReceipt();renderDetail()};row.append(a,b,btn);list.append(row)}
 if(!count)list.append(el("p",records.length?"No invoices match these filters.":"No tracked invoices. Create an invoice in Quick Create, then add it to the tracker.","muted"));
 renderDetail();
}
function renderDetail(){
 const r=records.find(x=>x.id===selected);$("detail").hidden=!r;if(!r)return;
 const s=projectLedger(r,r.events,today());$("detailTitle").textContent=r.number+" · "+r.customer;$("detailBalance").textContent="Outstanding: "+r.currency+" "+s.due+" · "+s.state;
 const list=$("events");list.replaceChildren();
 if(!r.events.length)list.append(el("p","No confirmed transactions.","muted"));
 for(const e of r.events){const row=el("div",undefined,"event-row");row.append(el("span",e.date+" · "+e.kind+" · "+r.currency+" "+e.amount+(e.reference?" · "+e.reference:"")));if(["payment","credit"].includes(e.kind)){const b=el("button",e.kind==="payment"?"Receipt":"Credit note");b.type="button";b.onclick=()=>showReceipt(r,e.id,e.kind);row.append(b)}list.append(row)}
 $("transactionPanel").hidden=r.status!=="issued";$("voidPanel").hidden=r.status!=="issued"||r.events.length>0;
 $("voidDetails").textContent=r.voidInfo?"Voided "+r.voidInfo.date+" · "+r.voidInfo.by+" · "+r.voidInfo.reason:"";
 originalChoices();
}
function originalChoices(){const r=records.find(x=>x.id===selected),kind=$("eventKind").value,reverse=kind==="refund"||kind==="credit-reversal";$("creditReasonWrap").hidden=!["credit","linked-credit"].includes(kind);$("referenceLabel").textContent=["credit","linked-credit"].includes(kind)?"Credit note number":"Reference";$("originalLabel").hidden=!reverse;const original=$("original"),previous=original.value;original.replaceChildren();if(r&&reverse){const candidates=r.events.filter(e=>e.kind===(kind==="refund"?"payment":"credit"));if(candidates.length!==1)original.append(new Option("Choose original transaction",""));for(const e of candidates){const o=el("option",e.date+" · "+e.amount+" · "+e.id.slice(0,8));o.value=e.id;original.append(o)}if(previous&&candidates.some(e=>e.id===previous))original.value=previous;}if(original.value!==previous)invalidateTransaction()}
function clearLinkedCredit(){
 linkedGeneration++;linkedContext=null;
 if($("linkedCreditPanel")){$("linkedCreditPanel").hidden=true;$("linkedCreditItems").replaceChildren();$("linkedCreditStatus").textContent="";}
 if($("amount").readOnly)$("amount").value="";$("amount").readOnly=false;
}
function linkedRequests(){return [...$("linkedCreditItems").querySelectorAll("input")].filter(i=>i.value.trim()!==""&&!/^(?:0+(?:\.0*)?|\.0+)$/.test(i.value.trim())).map(i=>({id:i.dataset.lineId,quantity:i.value.trim()}))}
function updateLinkedAmount(){
 invalidateTransaction();$("amount").value="";
 try{if(!linkedContext)throw Error("Load the original invoice first");const requests=linkedRequests();
 if(!requests.length){$("linkedCreditStatus").textContent="Enter a credit quantity.";return}
 const plan=previewTrackedCredit(linkedContext.record,linkedContext.sourceDocument,requests);$("amount").value=plan.amount;$("linkedCreditStatus").textContent="Credit: "+plan.currency+" "+plan.amount+" · tax "+plan.tax;
 }catch(e){$("linkedCreditStatus").textContent=e.message}
}
async function loadLinkedItems(){
 clearLinkedCredit();const r=records.find(x=>x.id===selected);
 if(!r||$("eventKind").value!=="linked-credit"||!$("linkedCreditPanel"))return;
 const generation=linkedGeneration;$("linkedCreditPanel").hidden=false;$("amount").value="";$("amount").readOnly=true;$("linkedCreditStatus").textContent="Loading original invoice…";
 try{if(typeof store.linkedCreditContext!=="function")throw Error("Reload the latest workspace.");
 const context=await store.linkedCreditContext(r.id,r.revision);
 if(generation!==linkedGeneration||selected!==r.id||$("eventKind").value!=="linked-credit")return;
 const lines=availableLinkedLines(context.record,context.sourceDocument);linkedContext=context;
 for(const l of lines){const label=el("label",l.description+" · remaining "+l.remaining),input=el("input");input.dataset.lineId=l.id;input.inputMode="decimal";input.maxLength=25;input.disabled=l.remaining==="0";input.addEventListener("input",updateLinkedAmount);input.addEventListener("change",updateLinkedAmount);label.append(input);$("linkedCreditItems").append(label)}
 $("linkedCreditStatus").textContent="Enter a credit quantity.";
 }catch(e){if(generation===linkedGeneration)$("linkedCreditStatus").textContent=e.message}
}
async function showReceipt(r,eventId,kind="payment"){
 try{const generation=++receiptGeneration;let source=null;if(kind==="credit"&&r.events.find(e=>e.id===eventId)?.linkedItems!==undefined){source=(await store.linkedCreditContext(r.id,r.revision)).sourceDocument;if(generation!==receiptGeneration||selected!==r.id)return}
 const data=kind==="credit"?creditRows(r,eventId,today(),source):receiptRows(r,eventId,today()),box=$("receipt");box.replaceChildren();
 $("receiptTitle").textContent=data.rows[0][1];
 for(const [k,val] of data.rows.slice(1)){const p=el("p");p.append(el("strong",k+": "),document.createTextNode(val));box.append(p)}for(const row of data.items.slice(1))box.append(el("p",row.join(" · ")));box.append(el("p",data.notice));
 shownDocument={data,number:(kind==="credit"?"credit-":"receipt-")+eventId};$("receiptPanel").hidden=false;
 }catch(e){message(e.message,true)}
}
async function load(){try{const before=records.find(r=>r.id===selected);const fresh=await allInvoices(),after=fresh.find(r=>r.id===selected);if(before&&(!after||before.revision!==after.revision||before.status!==after.status)){invalidateTransaction();invalidateVoid();hideReceipt();clearLinkedCredit()}records=fresh;render();if($("eventKind").value==="linked-credit"&&!linkedContext)loadLinkedItems()}catch(e){invalidateTransaction();invalidateVoid();message(e.message,true)}}
for(const id of ["search","filter","currencyFilter"])$(id).addEventListener(id==="search"?"input":"change",render);
$("refresh").onclick=()=>{invalidateTransaction();invalidateVoid();hideReceipt();clearLinkedCredit();load()}; $("eventKind").onchange=()=>{invalidateTransaction();originalChoices();loadLinkedItems()};
for(const id of ["amount","eventDate","original","method","reference","creditReason"])for(const type of ["input","change"])$(id).addEventListener(type,invalidateTransaction);
for(const id of ["voidDate","voidBy","voidReason"])for(const type of ["input","change"])$(id).addEventListener(type,invalidateVoid);$("printReceipt").onclick=()=>window.print();
$("record").onclick=async()=>{const r=records.find(x=>x.id===selected);if(!r||busy)return;busy=true;const b=$("record");b.disabled=true;try{if(!$("confirmed").checked)throw Error("Confirm the actual transaction first.");const linked=$("eventKind").value==="linked-credit";if(linked&&(!linkedContext||linkedContext.record.id!==r.id||linkedContext.record.revision!==r.revision||!$("amount").value))throw Error("Enter valid original invoice credit quantities first");const event={kind:linked?"credit":$("eventKind").value,amount:$("amount").value,date:$("eventDate").value,confirmed:true,reversesId:$("original").value,method:$("method").value,reference:$("reference").value,...(["credit","linked-credit"].includes($("eventKind").value)?{reason:$("creditReason").value}:{}),...(linked?{linkedItems:linkedRequests()}: {})};invalidateTransaction();await recordEvent(r.id,r.revision,event,today());clearLinkedCredit();$("amount").value="";$("reference").value="";$("creditReason").value="";hideReceipt();await load();message("Transaction recorded locally.")}catch(e){invalidateTransaction();message(e.message,true);const alert=$("trackerError");alert.tabIndex=-1;alert.focus({preventScroll:true});alert.scrollIntoView({block:"center"})}finally{b.disabled=false;busy=false}};
$("backup").onclick=async()=>{try{const fresh=noPartial(await allInvoices()),url=URL.createObjectURL(new Blob([JSON.stringify({schemaVersion:1,exportedAt:new Date().toISOString(),invoices:fresh},null,2)],{type:"application/json"}));const a=el("a");a.href=url;a.download="invoice-tracker-backup.json";document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1500);message("Export generated. Store it securely.")}catch(e){message(e.message,true)}};
$("restoreBackup").onclick=()=>$("backupFile").click();
$("backupFile").onchange=async()=>{const file=$("backupFile").files[0];$("backupFile").value="";if(!file)return;const b=$("restoreBackup");b.disabled=true;try{if(file.size>10*1024*1024)throw Error("Backup exceeds 10 MB");const raw=await file.text(),rows=parseBackup(raw,today());if(!rows.length)throw Error("Backup contains no invoices");if(!confirm("Import "+rows.length+" validated invoices? Existing records are not overwritten. Conflicts abort the entire import."))return;const count=await importBackup(raw,today());hideReceipt();resetTransaction();selected=null;await load();message("Imported "+count+" invoices.")}catch(e){message(e.message,true)}finally{b.disabled=false}};
$("eventDate").value=today();$("eventDate").max=today();load();

$("voidDate").value=today();$("voidDate").max=today();
$("voidInvoice").onclick=async()=>{
 const r=records.find(x=>x.id===selected);if(!r||busy)return;
 if(!$("voidConfirmed").checked){message("Confirm the actual cancellation first.",true);return}
 if(!confirm("Void this invoice permanently? Its original number and document are retained. No payments or credits are removed."))return;invalidateVoid();
 busy=true;$("voidInvoice").disabled=true;
 try{await voidInvoice(r.id,r.revision,{date:$("voidDate").value,by:$("voidBy").value,reason:$("voidReason").value},today());$("voidConfirmed").checked=false;$("voidBy").value="";$("voidReason").value="";hideReceipt();await load();message("Invoice voided locally. Original record retained.")}
 catch(e){message(e.message,true)}finally{busy=false;$("voidInvoice").disabled=false}
};
for(const [id,format] of [["receiptWord","docx"],["receiptExcel","xlsx"]])$(id).onclick=()=>{if(!shownDocument)return;try{downloadStructured(shownDocument.data,shownDocument.number,format);message("Ledger document generated locally.")}catch(e){message(e.message,true)}};

let csvParsed,csvResult,csvGeneration=0,csvBusy=false;
const csvMessage=s=>$("trackerCsvStatus").textContent=s;
function invalidateCsv(){csvResult=null;$("trackerCsvCommit").disabled=true;$("trackerCsvIssues").replaceChildren();$("trackerCsvRows").replaceChildren()}
$("trackerCsvInput").onchange=async()=>{
 const file=$("trackerCsvInput").files[0],generation=++csvGeneration;csvParsed=null;invalidateCsv();
 $("trackerCsvPreview").disabled=true;$("trackerCsvMapping").replaceChildren();csvMessage("");
 if(!file)return;
 try{
  if(file.size>maxBytes)throw Error("The file exceeds 2 MB.");
  const bytes=new Uint8Array(await file.arrayBuffer()),xlsx=/\.xlsx$/i.test(file.name);
  const parsed=xlsx?await readTrackerRegister(bytes):parseTrackerCsv(new TextDecoder("utf-8",{fatal:true}).decode(bytes));
  if(generation!==csvGeneration)return;csvParsed=parsed;const guesses=guessedMapping(parsed.header);
  for(const [key,title] of csvFields){
   const label=el("label",title+" "),select=el("select");select.id="trackerCsvMap-"+key;
   select.append(new Option("Choose column","-1"),...csvParsed.header.map((h,i)=>new Option(String(i+1)+". "+h,String(i))));
   select.value=String(guesses[key]);select.onchange=()=>{csvGeneration++;invalidateCsv();csvMessage("Mapping changed. Preview again.")};label.append(select);$("trackerCsvMapping").append(label);
  }
  csvMessage(csvParsed.rows.length+" data rows loaded. Select or review the mapping.");$("trackerCsvPreview").disabled=false;
 }catch(e){if(generation===csvGeneration)csvMessage(e.message)}
};
$("trackerCsvPreview").onclick=async()=>{
 if(!csvParsed||csvBusy)return;invalidateCsv();
 const generation=++csvGeneration,parsed=csvParsed,mapping=Object.fromEntries(csvFields.map(([key])=>[key,Number($("trackerCsvMap-"+key).value)]));
 try{const existing=await allInvoices();if(generation!==csvGeneration)return;csvResult=analyzeTrackerCsv(parsed,mapping,existing,today());
  const {valid,issues}=csvResult;csvMessage(valid.length+" valid; "+issues.length+" rejected. Nothing has been imported.");
  $("trackerCsvIssues").append(...issues.map(issue=>el("li","Line "+issue.line+": "+issue.message)));
  if(valid.length){const preview=el("ul");for(const row of valid.slice(0,5))preview.append(el("li",row.number+" · "+row.business+" → "+row.customer+" · "+row.currency+" "+row.total+" · "+row.issueDate+" → "+row.dueDate));
   $("trackerCsvRows").append(el("p","First "+Math.min(5,valid.length)+" valid rows (review before importing):"),preview)}
  $("trackerCsvCommit").disabled=!valid.length;
 }catch(e){if(generation===csvGeneration)csvMessage(e.message)}
};
$("trackerCsvCommit").onclick=async()=>{
 if(!csvResult?.valid.length||csvBusy)return;
 const valid=csvResult.valid;
 if(!confirm("Import "+valid.length+" already-issued invoices on this device? Rejected rows will be skipped. Nothing existing will be overwritten."))return;
 csvBusy=true;$("trackerCsvCommit").disabled=true;$("trackerCsvInput").disabled=true;$("trackerCsvPreview").disabled=true;
 try{const n=await addCsvInvoices(valid,today());invalidateCsv();await load();csvMessage(n+" issued invoices imported on this device.")}
 catch(e){invalidateCsv();csvMessage(e.message)}
 finally{csvBusy=false;$("trackerCsvInput").disabled=false;$("trackerCsvPreview").disabled=!csvParsed}
};
$("trackerCsvExport").onclick=async()=>{
 try{const data=writeTrackerCsv(noPartial(await allInvoices())),url=URL.createObjectURL(new Blob([data],{type:"text/csv;charset=utf-8"})),a=el("a");a.href=url;a.download="invoice-tracker.csv";document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1500);csvMessage("CSV generated on this device. Store it privately.")}
 catch(e){csvMessage(e.message)}
};

$("trackerXlsxExport").onclick=async()=>{
 try{const data=makeTrackerRegister(noPartial(await allInvoices())),url=URL.createObjectURL(new Blob([data],{type:XLSX_MIME})),a=el("a");a.href=url;a.download="invoice-register.xlsx";document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1500);csvMessage("XLSX register generated on this device. Store it privately.")}
 catch(e){csvMessage(e.message)}
};

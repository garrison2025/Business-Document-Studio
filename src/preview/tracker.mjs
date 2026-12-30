import {collections,bulkInvoices} from "./collections.mjs";
import {makeTrackerRegister,readTrackerRegister,MIME as XLSX_MIME} from "./tracker-register.mjs";
import {parseTrackerCsv,guessedMapping,analyzeTrackerCsv,writeTrackerCsv,csvFields,maxBytes} from "./core/tracker-csv.mjs";
import {downloadStructured} from "./structured-export.mjs";
import {projectLedger} from "./core/ledger.mjs";
import {trackerSummary,receiptRows,creditRows} from "./core/tracker.mjs";
import {parseBackup} from "./core/backup.mjs";
import {addCsvInvoices,allInvoices,recordEvent,importBackup,voidInvoice} from "./tracker-store.mjs";
const $=id=>document.getElementById(id), today=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-")};
let records=[],selected=null,shownDocument=null,busy=false;
function el(tag,value,cls){const e=document.createElement(tag);if(value!==undefined)e.textContent=value;if(cls)e.className=cls;return e}
const message=(s,error=false)=>{$("trackerStatus").textContent=error?"":s;$("trackerError").textContent=error?s:""};
function hideReceipt(){shownDocument=null;$("receiptPanel").hidden=true;$("receipt").replaceChildren()}
function clearLedgerDraft(){
 const date=today();
 for(const id of ["amount","method","reference","creditReason","voidBy","voidReason"])$(id).value="";
 $("eventKind").value="payment";
 for(const id of ["eventDate","voidDate"]){$(id).value=date;$(id).max=date}
 $("confirmed").checked=false;$("voidConfirmed").checked=false;$("voidPanel").open=false;
 message("");
}
function revealLedgerHeading(title,nonPointer){
 title.focus({preventScroll:true});
 if(nonPointer&&document.activeElement===title){
  const {top,bottom,height}=title.getBoundingClientRect(),view=document.documentElement.clientHeight;
  // Leave pointer/visible selections on the existing nearest path.
  if(height>0&&height<=view&&(top<0||bottom>view)){
   title.scrollIntoView({block:"center",inline:"nearest",behavior:"instant"});
   return;
  }
 }
 title.scrollIntoView({block:"nearest"});
}
const tools=collections({$,el,today,render,message,verifyLedger});
function render(){
 const base=records.filter(r=>{
  const q=$("search").value.trim().toLowerCase(),f=$("filter").value,c=$("currencyFilter").value,m=$("issueMonth").value;
  const s=projectLedger(r,r.events,today());
  return (!q||[r.number,r.business,r.customer].some(v=>v.toLowerCase().includes(q)))&&(!c||r.currency===c)&&(!m||r.issueDate.startsWith(m))&&(!f||(f==="overdue"?s.overdue:s.state===f));
 });
 const visible=tools.update(records,base);
 // All filters, including aging buckets, pass through here before the next write.
 if(selected!==null&&!visible.some(r=>r.id===selected)){
  selected=null;
  clearLedgerDraft();
  hideReceipt();
  $("detail").hidden=true;
  $("detailTitle").textContent=$("detailBalance").textContent=$("mailText").value="";
  $("events").replaceChildren();

  tools.resetReminder();
  message("The selected invoice is outside these results. Open a ledger to record a transaction.");
 }
 $("scope").textContent=(visible.length===records.length?"All invoices":"Filtered invoices")+" · "+visible.length+" of "+records.length+" · Totals exclude voids.";

 const summary=$("summary");summary.replaceChildren();
 for(const g of trackerSummary(visible,today())){const a=el("article");a.append(el("h2",g.currency+" · "+g.count+" invoices"));const dl=el("dl");for(const [k,v] of [["Invoiced",g.total],["Net received",g.netPaid],["Outstanding",g.due],["Overdue",g.overdue],["Overpaid",g.overpayment]]){const row=el("div");row.append(el("dt",k),el("dd",g.currency+" "+v));dl.append(row)}a.append(dl);summary.append(a)}
 const list=$("list");list.replaceChildren();let count=0;
 for(const r of visible){const s=projectLedger(r,r.events,today());count++;
 const row=el("div",undefined,"invoice-row"),a=el("div"),b=el("div");a.append(el("strong",r.number+" · "+r.customer),el("p",r.business+" · Due "+r.dueDate));b.append(el("strong",r.currency+" "+s.due),el("p",s.state+(s.overdue?" · overdue":"")));const btn=el("button","View ledger");btn.type="button";btn.onclick=event=>{if(selected!==r.id)clearLedgerDraft();selected=r.id;hideReceipt();renderDetail();revealLedgerHeading($("detailTitle"),event.detail===0)};tools.checkbox(a,r);row.append(a,b,btn);list.append(row)}
 if(!count)list.append(el("p",records.length?"No invoices match these filters.":"No tracked invoices. Create an invoice in Quick Create, then add it to the tracker.","muted"));
 renderDetail();
}
function renderDetail(){
 const r=records.find(x=>x.id===selected);$("detail").hidden=!r;if(!r)return;
 const s=projectLedger(r,r.events,today());$("detailTitle").textContent=r.number+" · "+r.customer;$("detailBalance").textContent="Outstanding: "+r.currency+" "+s.due+" · "+s.state;
 tools.reminder(r,s);
 const list=$("events");list.replaceChildren();
 if(!r.events.length)list.append(el("p","No confirmed transactions.","muted"));
 for(const e of r.events){const row=el("div",undefined,"event-row");row.append(el("span",e.date+" · "+e.kind+" · "+r.currency+" "+e.amount+(e.reference?" · "+e.reference:"")));if(["payment","credit"].includes(e.kind)){const b=el("button",e.kind==="payment"?"Receipt":"Credit note");b.type="button";b.onclick=()=>showReceipt(r,e.id,e.kind);row.append(b)}list.append(row)}
 $("transactionPanel").hidden=r.status!=="issued";$("voidPanel").hidden=r.status!=="issued"||r.events.length>0;
 $("voidDetails").textContent=r.voidInfo?"Voided "+r.voidInfo.date+" · "+r.voidInfo.by+" · "+r.voidInfo.reason:"";
 originalChoices();
}
function originalChoices(){const r=records.find(x=>x.id===selected),kind=$("eventKind").value,reverse=kind==="refund"||kind==="credit-reversal";$("creditReasonWrap").hidden=kind!=="credit";$("referenceLabel").textContent=kind==="credit"?"Credit note number":"Reference";$("originalLabel").hidden=!reverse;$("original").replaceChildren();if(r&&reverse){for(const e of r.events.filter(e=>e.kind===(kind==="refund"?"payment":"credit"))){const o=el("option",e.date+" · "+e.amount+" · "+e.id.slice(0,8));o.value=e.id;$("original").append(o)}}}
function showReceipt(r,eventId,kind="payment"){
 try{const data=kind==="credit"?creditRows(r,eventId,today()):receiptRows(r,eventId,today()),box=$("receipt");box.replaceChildren();
 $("receiptTitle").textContent=data.rows[0][1];
 for(const [k,val] of data.rows.slice(1)){const p=el("p");p.append(el("strong",k+": "),document.createTextNode(val));box.append(p)}box.append(el("p",data.notice));
 shownDocument={data,number:(kind==="credit"?"credit-":"receipt-")+eventId};$("receiptPanel").hidden=false;
 }catch(e){message(e.message,true)}
}
function backupInfo(){
 const raw=JSON.stringify(records);
 $("ledgerBackup").textContent="Tracker JSON only · "+records.length+" invoices · "+new Blob([raw]).size.toLocaleString()+" bytes before formatting. Use full backup to move your library.";
}
// Only signal invalidation. Invoice details stay in IndexedDB.
let channel,readVersion=0;
try{channel=new BroadcastChannel("ibk-ledger");channel.onmessage=()=>load(true)}catch{}
async function publishChange(){
 channel?.postMessage("changed");
 await load();
}
async function load(background=false){
 const version=++readVersion;
 try{
  const fresh=await allInvoices();
  if(version!==readVersion)return false;
  if(background&&JSON.stringify(fresh)===JSON.stringify(records))return true;
  const before=records.find(x=>x.id===selected),after=fresh.find(x=>x.id===selected);
  if(before&&before.revision!==after?.revision){
   hideReceipt();
   $("confirmed").checked=$("voidConfirmed").checked=false;
   if(background)message("Ledger updated. Review the new balance before continuing.");
  }
  const original=$("original").value;
  records=fresh;backupInfo();render();
  if(background&&original&&after?.id===selected)$("original").value=original;
  return true;
 }catch(e){message(e.message,true);return false}
}
async function verifyLedger(row){
 if(!await load(true))return false;
 return selected===row.id&&records.some(r=>r.id===row.id&&r.revision===row.revision);
}
window.addEventListener("focus",()=>load(true));
window.addEventListener("pageshow",event=>{if(event.persisted)load(true)});
document.addEventListener("visibilitychange",()=>{if(!document.hidden)load(true)});
for(const id of ["search","filter","currencyFilter","issueMonth"])$(id).addEventListener(id==="search"?"input":"change",tools.reset);
$("refresh").onclick=()=>{hideReceipt();load()};$("eventKind").onchange=originalChoices;$("printReceipt").onclick=()=>window.print();
function reviewText(value,limit){
 return typeof value==="string"?value.slice(0,limit).normalize("NFKC").trim().toLowerCase():"";
}
function decimalKey(value){
 const [whole,fraction=""]=value.split(".");
 return whole.replace(/^0+(?=\d)/,"")+":"+fraction.replace(/0+$/,"");
}
function matchingManualPayment(record,input,asOf){
 if(input.kind!=="payment")return null;
 const reference=reviewText(input.reference,120);
 if(!reference)return null;
 const method=reviewText(input.method,80);
 const matches=record.events.filter(e=>e.kind==="payment"&&e.confirmed===true&&e.invoiceId===record.id&&e.currency===record.currency&&e.date===input.date&&reviewText(e.reference,120)===reference&&reviewText(e.method,80)===method);
 if(!matches.length)return null;
 // Use the actual ledger's date, currency precision and amount validation locally.
 // This isolated projection is not an event write and does not affect replay/import.
 const amount=projectLedger(record,[{...input,id:"manual-payment-review",invoiceId:record.id,currency:record.currency}],asOf).paid;
 const key=decimalKey(amount);
 return matches.some(e=>decimalKey(e.amount)===key)?amount:null;
}
$("record").onclick=async()=>{
 const r=records.find(x=>x.id===selected);if(!r||busy)return;
 busy=true;const b=$("record");b.disabled=true;
 try{
  if(!$("confirmed").checked)throw Error("Confirm the actual transaction first.");
  const event={kind:$("eventKind").value,amount:$("amount").value,date:$("eventDate").value,confirmed:true,reversesId:$("original").value,method:$("method").value,reference:$("reference").value,...($("eventKind").value==="credit"?{reason:$("creditReason").value}:{})},asOf=today();
  const match=matchingManualPayment(r,event,asOf);
  if(match!==null&&!confirm("Possible duplicate payment: this invoice already has a "+r.currency+" "+match+" payment on "+event.date+" with the same method and reference. Record this separately only if a second payment actually occurred. Cancel leaves the ledger unchanged. This only records it locally; it does not move money.")){
   $("confirmed").checked=false;$("confirmed").focus({preventScroll:true});
   message("Possible duplicate canceled. No payment was recorded.");return;
  }
  // Keep the original observed revision. A write in another tab while the confirmation
  // is open must still reject instead of applying this approval to a different ledger.
  await recordEvent(r.id,r.revision,event,asOf);
  $("amount").value="";$("confirmed").checked=false;$("reference").value="";$("creditReason").value="";
  hideReceipt();await publishChange();message("Transaction recorded locally.");
 }catch(e){message(e.message,true);const alert=$("trackerError");alert.tabIndex=-1;alert.focus({preventScroll:true});alert.scrollIntoView({block:"center"})}
 finally{b.disabled=false;busy=false}
};
$("backup").onclick=async()=>{try{const fresh=await allInvoices(),blob=new Blob([JSON.stringify({schemaVersion:1,exportedAt:new Date().toISOString(),invoices:fresh},null,2)],{type:"application/json"});
 const url=URL.createObjectURL(blob);const a=el("a");a.href=url;a.download="invoice-tracker-backup.json";document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1500);message("Export generated. Store it securely.")}catch(e){message(e.message,true)}};
$("restoreBackup").onclick=()=>$("backupFile").click();
$("backupFile").onchange=async()=>{const file=$("backupFile").files[0];$("backupFile").value="";if(!file)return;const b=$("restoreBackup");b.disabled=true;try{if(file.size>10*1024*1024)throw Error("Backup exceeds 10 MB");const raw=await file.text(),rows=parseBackup(raw,today());if(!rows.length)throw Error("Backup contains no invoices");if(!confirm("Import "+rows.length+" validated invoices? Existing records are not overwritten. Conflicts abort the entire import."))return;const count=await importBackup(raw,today());hideReceipt();selected=null;await publishChange();message("Imported "+count+" invoices.")}catch(e){message(e.message,true)}finally{b.disabled=false}};
$("eventDate").value=today();$("eventDate").max=today();load();

$("voidDate").value=today();$("voidDate").max=today();
$("voidInvoice").onclick=async()=>{
 const r=records.find(x=>x.id===selected);if(!r||busy)return;
 if(!$("voidConfirmed").checked){message("Confirm the actual cancellation first.",true);return}
 if(!confirm("Void this invoice permanently? Its original number and document are retained. No payments or credits are removed."))return;
 busy=true;$("voidInvoice").disabled=true;
 try{await voidInvoice(r.id,r.revision,{date:$("voidDate").value,by:$("voidBy").value,reason:$("voidReason").value},today());$("voidConfirmed").checked=false;$("voidBy").value="";$("voidReason").value="";hideReceipt();await publishChange();message("Invoice voided locally. Original record retained.")}
 catch(e){message(e.message,true)}finally{busy=false;$("voidInvoice").disabled=false}
};
for(const [id,format] of [["receiptWord","docx"],["receiptExcel","xlsx"]])$(id).onclick=()=>{if(!shownDocument)return;try{downloadStructured(shownDocument.data,shownDocument.number,format);message("Ledger document generated locally.")}catch(e){message(e.message,true)}};

let csvParsed,csvResult,csvGeneration=0,csvBusy=false;
const csvMessage=s=>$("trackerCsvStatus").textContent=s;
function invalidateCsv(){$("batchCreate").disabled=true;csvResult=null;$("trackerCsvCommit").disabled=true;$("trackerCsvIssues").replaceChildren();$("trackerCsvRows").replaceChildren()}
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
  $("batchCreate").disabled=!valid.length||valid.length>100||!!issues.length;
  if(valid.length>100||issues.length)csvMessage($("trackerCsvStatus").textContent+" For PDF generation, fix all rejected rows and limit the batch to 100.");
 }catch(e){if(generation===csvGeneration)csvMessage(e.message)}
};
$("batchCreate").onclick=async()=>{
 const preview=csvResult;
 if(!preview||csvBusy||$("batchCreate").disabled)return;
 try{
  const existing=await allInvoices();
  if(preview!==csvResult||csvBusy)return;
  const checked=analyzeTrackerCsv(csvParsed,Object.fromEntries(csvFields.map(([key])=>[key,Number($("trackerCsvMap-"+key).value)])),existing,today());
  if(checked.issues.length||JSON.stringify(checked.valid)!==JSON.stringify(preview.valid))throw Error("Invoices changed. Preview again.");
  bulkInvoices(checked.valid,$("batchDescription").value.trim());
  csvMessage(checked.valid.length+" PDFs generated. No ledger entries created.");
 }catch(e){csvMessage(e.message)}
};
$("trackerCsvCommit").onclick=async()=>{
 if(!csvResult?.valid.length||csvBusy)return;
 const valid=csvResult.valid;
 if(!confirm("Import "+valid.length+" already-issued invoices on this device? Rejected rows will be skipped. Nothing existing will be overwritten."))return;
 csvBusy=true;$("trackerCsvCommit").disabled=true;$("trackerCsvInput").disabled=true;$("trackerCsvPreview").disabled=true;
 try{const n=await addCsvInvoices(valid,today());invalidateCsv();await publishChange();csvMessage(n+" issued invoices imported on this device.")}
 catch(e){invalidateCsv();csvMessage(e.message)}
 finally{csvBusy=false;$("trackerCsvInput").disabled=false;$("trackerCsvPreview").disabled=!csvParsed}
};
$("trackerCsvExport").onclick=async()=>{
 try{const data=writeTrackerCsv(await allInvoices()),url=URL.createObjectURL(new Blob([data],{type:"text/csv;charset=utf-8"})),a=el("a");a.href=url;a.download="invoice-tracker.csv";document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1500);csvMessage("CSV generated on this device. Store it privately.")}
 catch(e){csvMessage(e.message)}
};

$("trackerXlsxExport").onclick=async()=>{
 try{const data=makeTrackerRegister(await allInvoices()),url=URL.createObjectURL(new Blob([data],{type:XLSX_MIME})),a=el("a");a.href=url;a.download="invoice-register.xlsx";document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1500);csvMessage("XLSX register generated on this device. Store it privately.")}
 catch(e){csvMessage(e.message)}
};

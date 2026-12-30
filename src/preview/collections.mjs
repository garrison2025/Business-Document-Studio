import {invoice} from "./core/calculations.mjs";
import {dp} from "./core/tracker.mjs";
import {account,age,ageLabels,aging,statement} from "./core/receivables.mjs";
import {trackerSummary,receiptRows} from "./core/tracker.mjs";
import {calculate} from "./core/documents.mjs";
import {projectLedger} from "./core/ledger.mjs";
import {listDocuments} from "./document-store.mjs";
import {listLibrary} from "./library-store.mjs";
import {downloadStructured} from "./structured-export.mjs";
import {reportPdf} from "./report-pdf.mjs";
import {makePdf} from "./es-exports.mjs";
import {zip} from "./exports.mjs";
import {logoData} from "./core/document-logo.mjs";
function download(bytes,name,type){
 const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([bytes],{type}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000);
}
async function pixels(d){
 if(!d.logo)return null;
 const {bytes,width,height}=logoData(d.logo),img=await createImageBitmap(new Blob([bytes],{type:"image/png"}));
 try{const canvas=document.createElement("canvas");canvas.width=width;canvas.height=height;
 const ctx=canvas.getContext("2d");ctx.drawImage(img,0,0);return {width,height,rgba:ctx.getImageData(0,0,width,height).data}}finally{img.close()}
}
export function collections({$,el,today,render,message,verifyLedger}){
 const editor=new URL("./index.html",import.meta.url);
 $("backupLink").href=editor+"#backupHealth";
 let bucket=null,all=[],visible=[],docs=[],parties=[],report,chosen=new Set();
 const reset=()=>{bucket=null;render()};
 function route(){
  $("clients").hidden=location.hash!=="#clients";
  if(!$("clients").hidden){showAccount();$("clients").scrollIntoView()}
 }
 window.addEventListener("hashchange",route);route();
 $("fromDay").value=today().slice(0,4)+"-01-01";$("toDay").value=$("toDay").max=today();
 function showAccount(){
  if($("clients").hidden)return;
  const id=$("account").value,rows=all.filter(r=>account(r)===id);
  const history=$("clientHistory"),view=$("statementView");
  history.replaceChildren();view.replaceChildren();report=null;
  $("createFor").disabled=!id;
  $("statementPdf").disabled=$("statementExcel").disabled=true;
  if(!id){history.textContent="Save a customer or track an invoice to get started.";return}
  const [business,customer,currency]=JSON.parse(id);
  const related=docs.filter(r=>account(r.document)===id&&!r.trackerId);
  const total=trackerSummary(rows,today())[0];
  const latest=rows.flatMap(r=>[r.issueDate,...r.events.map(e=>e.date),r.voidInfo?.date||""]).sort().at(-1);
  history.append(el("p",currency+" · Invoiced "+(total?.total||"0")+" · Net received "+(total?.netPaid||"0")+" · Outstanding "+(total?.due||"0")+" · Last transaction "+(latest||"—")));
  const details=el("details");details.append(el("summary","Invoice, quote & estimate history ("+(rows.length+related.length)+")"));
  for(const r of rows)details.append(el("p",[r.issueDate,r.number,r.total,projectLedger(r,r.events,today()).state].join(" · ")));
  for(const r of related)details.append(el("p",[r.document.issueDate,r.kind,r.document.number||"Unnumbered",calculate(r.document).total,r.quoteLifecycle?.state||r.status].join(" · ")));
  history.append(details);
  $("createFor").onclick=()=>{try{sessionStorage.setItem("bds:new-customer",JSON.stringify({business,customer,currency}));location.assign(editor+"#new-customer")}catch(e){message(e.message,true)}};
  if(!rows.length){view.textContent="No tracked invoices.";return}
  try{
   if($("toDay").value>today())throw Error("Choose today or earlier.");
   report=statement(rows,$("fromDay").value,$("toDay").value);
   const table=el("table");
   for(const cells of [...report.rows.slice(5),...report.items]){
    const tr=el("tr");for(const v of cells)tr.append(el(cells[1]==="Invoice #"||cells[0].includes("balance")?"th":"td",v));table.append(tr);
   }
   view.append(table,el("p",report.notice));$("statementPdf").disabled=$("statementExcel").disabled=false;
  }catch(e){view.textContent=e.message}
 }
 function accounts(){
  const keys=new Set([...all.map(account),...docs.map(r=>account(r.document))].filter(k=>JSON.parse(k)[1]?.trim()));
  const known=new Set([...keys].map(k=>JSON.parse(k)[1]));
  for(const p of parties)if(p.kind==="customer"&&!known.has(p.name))keys.add(JSON.stringify(["",p.name,"USD"]));
  const select=$("account"),prev=select.value;
  select.replaceChildren(...[...keys].map(k=>{const [b,c,u]=JSON.parse(k);return new Option([c,b,u].filter(Boolean).join(" · "),k)}).sort((a,b)=>a.text.localeCompare(b.text)));
  if(keys.has(prev))select.value=prev;
  showAccount();
 }
 Promise.all([listDocuments(),listLibrary()]).then(([d,p])=>{docs=d;parties=p;accounts()}).catch(e=>message(e.message,true));
 for(const id of ["account","fromDay","toDay"])$(id).onchange=showAccount;
 $("statementPdf").onclick=()=>{try{download(reportPdf(report),"statement.pdf","application/pdf")}catch(e){alert(e.message)}};
 $("statementExcel").onclick=()=>downloadStructured(report,"statement","xlsx");
 function count(){
  $("bundle").disabled=!chosen.size;
  $("bundle").textContent="Download PDFs + receipts ("+chosen.size+")";
  $("selectVisible").textContent=chosen.size?"Clear selection":"Select visible";
 }
 $("selectVisible").onclick=()=>{chosen=chosen.size?new Set():new Set(visible.filter(r=>r.status==="issued").map(r=>r.id));render()};
 $("bundle").onclick=async()=>{
  const rows=visible.filter(r=>chosen.has(r.id)),files={};let size=0;
  function add(name,data){
   if((size+=data.length)>60*1024*1024)throw Error("Archive exceeds 60 MB. Select fewer invoices.");
   files[name+".pdf"]=data;
  }
  $("bundle").disabled=true;
  try{
   const sources=new Map((await listDocuments()).map(r=>[r.id,r]));
   for(const [i,r] of rows.entries()){
    const key=String(i+1).padStart(3,"0")+"-",source=sources.get(r.sourceDocumentId);
    if(source?.trackerId===r.id&&source.status==="issued"){
     const d=source.document;add(key+"invoice",makePdf(d,invoice({lines:d.lines,discount:d.discount,shipping:d.shipping,shipping_rate:d.shippingRate,inclusive:d.inclusive,dp:dp[d.currency],details:true}),{logoPixels:await pixels(d)}));
    }else add(key+"summary",reportPdf({rows:[["Document","Invoice summary"],["Number",r.number],["Business",r.business],["Customer",r.customer],["Issued",r.issueDate],["Due",r.dueDate],["Total",r.currency+" "+r.total]],notice:"Ledger summary only. Original line items are unavailable."}));
    for(const [j,e] of r.events.entries())if(e.kind==="payment")add(key+"receipt-"+(j+1),reportPdf(receiptRows(r,e.id,today())));
   }
   download(zip(files),"invoices-and-receipts.zip","application/zip");
  }catch(e){message(e.message,true);alert(e.message)}finally{count()}
 };
 function update(records,base){
  if(all!==records){all=records;accounts()}
  const a=$("aging");a.replaceChildren(el("h3","Accounts receivable aging · "+today()));
  for(const [c,amounts] of aging(base,today())){
   const row=el("div",undefined,"age-row");
   amounts.forEach((amount,i)=>{
    const b=el("button",ageLabels[i]+" · "+c+" "+amount),active=bucket?.c===c&&bucket.i===i;
    b.disabled=!Number(amount)&&!active;b.setAttribute("aria-pressed",String(active));
    b.onclick=()=>{bucket=active?null:{c,i};render()};row.append(b);
   });a.append(row);
  }
  if(bucket){const b=el("button","Clear aging filter");b.onclick=reset;a.append(b)}
  else if(!base.length||a.childElementCount===1)a.append(el("p","No open balances."));
  visible=bucket?base.filter(r=>r.currency===bucket.c&&r.status==="issued"&&age(r,today())===bucket.i&&Number(projectLedger(r,r.events,today()).due)>0):base;
  chosen=new Set(visible.filter(r=>r.status==="issued"&&chosen.has(r.id)).map(r=>r.id));count();return visible;
 }
 function checkbox(a,r){
  if(r.status!=="issued")return;
  const box=el("input");box.type="checkbox";box.checked=chosen.has(r.id);box.setAttribute("aria-label","Export "+r.number);
  box.onchange=()=>{if(box.checked)chosen.add(r.id);else chosen.delete(r.id);count()};a.prepend(box);
 }
 let previous;
 function reminder(r,s){
  const stage=$("stage"),body=$("mailText");
  $("reminders").hidden=r.status!=="issued"||!Number(s.due);
  const key=JSON.stringify([r.id,r.revision,s.due,today()]);
  if(previous===key)return;previous=key;
  stage.selectedIndex=s.overdue?1:0;
  if($("reminders").hidden){
   body.value="";$("copied").textContent="";
   $("copyMail").onclick=$("openMail").onclick=stage.onchange=null;
   return;
  }
  async function current(){
   if(await verifyLedger(r)&&previous===key&&!$("reminders").hidden)return true;
   message("Reminder paused. Refresh and review the latest balance before trying again.",true);
   return false;
  }
  $("openMail").onclick=async()=>{
   if(await current())location.href="mailto:?subject="+encodeURIComponent(stage.value+" · "+r.number)+"&body="+encodeURIComponent(body.value);
  };
  function link(){$("copied").textContent=""}
  function fill(){
   const request=["A quick reminder about your upcoming payment.","Could you check on this outstanding invoice?","Please confirm when we can expect payment.","This is our final reminder. Please pay the balance or contact us to resolve it today."][stage.selectedIndex];
   body.value=["Hello "+r.customer+",","",request,"Invoice "+r.number+" · "+r.currency+" "+s.due+" outstanding · Due "+r.dueDate,"","If you have already paid, please send the payment reference.","Thank you,",r.business].join("\n");link();
  }
  body.oninput=link;stage.onchange=fill;fill();
  $("copyMail").onclick=async()=>{if(!await current())return;try{await navigator.clipboard.writeText(body.value);$("copied").textContent="Copied"}catch{body.select();$("copied").textContent="Press Ctrl+C or Cmd+C"}};
 }
 return {reset,update,checkbox,reminder,resetReminder(){previous=null}};
}

export function bulkInvoices(rows,description){
 if(!description||!rows.length||rows.length>100)throw Error("Enter a description and preview 1–100 valid invoices.");
 const files={};let size=0;
 for(const [i,r] of rows.entries()){
  if(!Number(r.total))throw Error("Review the zero amount for invoice "+r.number+".");
  const lines=[{description,quantity:"1",price:r.total,taxRate:"0"}];
  const doc={...r,lines,style:"classic",notes:"",shipping:"0",discount:"0",shippingRate:"0",inclusive:false};
  const pdf=makePdf(doc,invoice({lines,dp:dp[r.currency],details:true}));
  if((size+=pdf.length)>60*1024*1024)throw Error("Select a smaller batch.");
  files["invoice-"+String(i+1).padStart(3,"0")+".pdf"]=pdf;
 }
 download(zip(files),"generated-invoices.zip","application/zip");
}

import {assertDocumentBackupSize} from "./core/document-backup.mjs";
import {days,nextDate} from "./core/receivables.mjs";
import {newDocument} from "./core/documents.mjs";
import {tx,listDocuments,exportDocumentBackup} from "./document-store.mjs";
import {allInvoices} from "./tracker-store.mjs";
import {listLibrary} from "./library-store.mjs";
import {parseFullBackup} from "./core/freight-workspace-backup.mjs";
import {requireStableRowGeneration} from "./core/r51-storage-compat.mjs";
const $=id=>document.getElementById(id);
import {scheduleKey as key} from "./core/freight-workspace-backup.mjs";
function hasPaymentInstructions(notes){
 // "Check the address" and "business card design" are not payment methods.
 const methods=/\b(?:ach|paypal|venmo|zelle|cash app|bank (?:transfer|details|account)|wire transfer|credit card|debit card|checks? payable|cheques? payable)\b/i;
 const instructions=/\b(?:pay(?:able)? (?:by|via|to|at|online|in|within|using)|payments? (?:by|via|to|at|due|link)|remit (?:to|by|via|payment)|(?:send|mail) (?:a |your )?(?:check|cheque|payment)|(?:checks?|cheques?|cards?|cash) (?:accepted|only)|(?:accept|accepts) (?:checks?|cheques?|cards?|cash))\b/i;
 return methods.test(notes)||instructions.test(notes)||/^(?:check|cheque|cash|wire|card)[.!]?$/i.test(notes.trim());
}
function schedules(mode,work){
 return tx(["workspace","documents"],mode,(t,q,done)=>{
  const store=t.objectStore("workspace"),docs=t.objectStore("documents");
  q(store.get(key),(rows=[])=>work(rows,docs,t,q,result=>q(store.put(rows,key),()=>done(result)),done));
 });
}
const next=s=>nextDate(s.anchor,s.frequency,s.period);
const norm=s=>s.trim().normalize("NFKC").toLowerCase();
const size=raw=>new Blob([raw]).size.toLocaleString()+" bytes";
async function digest(raw){
 const bytes=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(raw));
 return Array.from(new Uint8Array(bytes)).join("-");
}
export function returning({today,read,active,dirty,append,openDraft,saveLine,render,refresh}){
 const section=document.createElement("section");
 section.className="panel repeat-tools";
 section.innerHTML='<details id="checks"><summary id="checkCount">Before sending</summary><ul id="issues"></ul></details><details id="recurring"><summary id="repeatCount">Recurring invoices</summary><p>Open a saved invoice to schedule drafts. Review each one before issuing. This device only.</p><label>Repeat from issue date<select id="frequency"><option value="weekly">Weekly</option><option selected value="monthly">Monthly</option><option value="quarterly">Quarterly</option></select></label><button type="button" id="plan">Schedule invoice</button><div id="plans"></div><p id="planStatus" role="status"></p></details><details id="backupHealth"><summary id="health">Local backup</summary><p id="inventory"></p><button type="button" id="backupNow">Export library backup</button><label>Verify a saved backup<input type="file" id="verifyBackup" accept=".json,application/json"></label><p id="verification" role="status">Select the saved JSON file to compare it with this workspace. Verification never imports data.</p><p>Moving computers? Save edits first. Store the JSON file securely. On the new device open Local document library → Import library backup, review the counts, then verify your documents and balances before clearing this device. Recurring reminders move with this backup. Stop the schedule on the old device to avoid duplicate drafts. Keep separate company profile backups.</p></details><a id="customersLink">Customer accounts &amp; statements</a>';
 $("documentPanel").parentElement.before(section);
 $("customersLink").href=new URL("./tracker.html#clients",import.meta.url);
 if(location.hash==="#backupHealth"){$("backupHealth").open=true;section.scrollIntoView()}
 $("backupNow").onclick=()=>$("exportDocumentBackup").click();
 const preview=document.createElement("p");preview.className="muted tiny";$("exportDocumentBackup").parentElement.before(preview);
 const reuse=document.createElement("details");reuse.className="repeat-tools";
 reuse.innerHTML='<summary>Reuse charges</summary><p>Units are saved with the description, e.g. Design (hour). Choose a suggestion to fill its rate and tax. Only matching currencies appear.</p><label>Line to save<select id="lineIndex"></select></label><label>Unit for saved charge (optional)<input id="savedUnit" maxlength="32" placeholder="hour, day, visit"></label><button type="button" id="saveAny">Save selected line</button><label>Saved and historical charges<select multiple size="4" id="charges"></select></label><button type="button" id="addMany">Add selected charges</button><p id="chargeStatus" role="status"></p><datalist id="suggestions"></datalist>';
 $("add").after(reuse);
 let rows=[],invoices=[],catalog=[],matches=[],version=0,lastCurrency;
 function fill(){
  const currency=$("currency").value;
  lastCurrency=currency;
  const unique=new Map();
  for(const e of [...catalog,...rows.flatMap(r=>r.document.lines.map(l=>({...l,currency:r.document.currency})))])
   if(e.currency===currency&&e.description.trim()&&!unique.has(norm(e.description)))unique.set(norm(e.description),e);
  matches=[...unique.values()];
  $("charges").replaceChildren(...matches.map((e,i)=>new Option(e.description+" · "+currency+" "+e.price+" · tax "+e.taxRate+"%",i)));
  $("suggestions").replaceChildren(...matches.map(e=>new Option(currency+" "+e.price,e.description)));
 }
 $("items").addEventListener("input",e=>{
  if(e.target.dataset.key!=="description"||$("add").disabled)return;
  const row=e.target.closest(".item"),found=matches.find(v=>norm(v.description)===norm(e.target.value));
  if(!found||!row)return;
  const rate=row.querySelector('[data-key="price"]'),tax=row.querySelector('[data-key="taxRate"]');
  if((Number(rate.value)||Number(tax.value))&&row.dataset.lastRate!==rate.value+"|"+tax.value)return;
  rate.value=found.price;tax.value=found.taxRate;row.dataset.lastRate=rate.value+"|"+tax.value;
 });
 $("saveAny").onclick=async()=>{
  try{
   const line=read().lines[Number($("lineIndex").value)],unit=$("savedUnit").value.trim();
   if(!line?.description.trim())throw Error("Enter a description first.");
   if(unit&&!line.description.endsWith(" ("+unit+")"))line.description+=" ("+unit+")";
   await saveLine(line);$("savedUnit").value="";await sync();$("chargeStatus").textContent="Saved to your local library."}
  catch(e){$("chargeStatus").textContent=e.name==="ConstraintError"?"Already saved.":e.message}
 };
 $("addMany").onclick=()=>{
  const selected=Array.from($("charges").selectedOptions,o=>matches[o.value]);
  if(!selected.length||$("add").disabled)return;
  const lines=read().lines,empty=lines.length===1&&!lines[0].description&&lines[0].price==="0"&&lines[0].quantity==="1"&&!lines[0].lineDiscount&&!lines[0].discountPercent;
  if(lines.length+selected.length-Number(empty)>1000){$("chargeStatus").textContent="Line limit reached.";return}
  if(empty)$("items").replaceChildren();
  for(const {description,price,taxRate} of selected)append({description,price,taxRate,quantity:"1"});
  render();$("chargeStatus").textContent="Added "+selected.length+" charges.";
 };
 function check(d,snapshot){
  if(lastCurrency!==d.currency)fill();
  const index=$("lineIndex"),old=index.selectedIndex;
  if(index.length!==d.lines.length||reuse.open&&d.lines.some((l,i)=>index.options[i].text!==(i+1)+" · "+(l.description||"Unnamed"))){
   index.replaceChildren(...d.lines.map((l,i)=>new Option((i+1)+" · "+(l.description||"Unnamed"),i)));index.selectedIndex=Math.max(0,Math.min(old,index.length-1));
  }
  $("addMany").disabled=$("add").disabled||d.example;$("saveAny").disabled=d.example;
  const warnings=[],risks=[];
  function review(text){warnings.push(text);risks.push(text)}
  if(!d.business.trim()||!d.customer.trim())warnings.push("Add business and customer names.");
  if(!d.number.trim())warnings.push("Enter a document number.");
  else if(d.kind==="invoice"&&[...invoices,...rows.filter(r=>r.kind==="invoice"&&r.id!==active()?.id).map(r=>r.document)].some(r=>(!r.id||r.id!==active()?.trackerId)&&norm(r.business)===norm(d.business)&&norm(r.number)===norm(d.number)))review("Invoice number already used by this business.");
  if(!d.issueDate||!d.dueDate||d.dueDate<d.issueDate)review("Check issue and due dates.");
  if(!snapshot||!Number(snapshot.total))review("Review the zero or invalid total.");
  if(d.lines.some(l=>!l.description.trim()))warnings.push("Complete every line description.");
  if(d.kind==="invoice"&&!hasPaymentInstructions(d.notes))warnings.push("Check payment instructions in Notes.");
  if(d.example||/\b(example|sample)\b/i.test([d.business,d.customer,d.number,d.notes,...d.lines.map(l=>l.description)].join(" ")))warnings.push("Remove example details.");
  $("checkCount").textContent="Before sending · "+(warnings.length?warnings.length+" to review":"Checks passed");
  $("issues").replaceChildren(...warnings.map(s=>{const li=document.createElement("li");li.textContent=s;return li}));
  return risks;
 }
 async function plans(){
  const rules=await schedules("readonly",(r,d,t,q,save,done)=>done(r));
  $("plans").replaceChildren();let due=0;
  for(const rule of rules){
   if(rule.stopped)continue;
   const date=next(rule),r=rows.find(x=>x.id===rule.id);
   const line=document.createElement("p"),create=document.createElement("button"),remove=document.createElement("button");
   line.textContent=(r?.document.customer||"Source missing")+" · "+rule.frequency+" · "+date+" ";
   create.type=remove.type="button";create.textContent="Create draft";remove.textContent="Stop";
   create.disabled=!r||!!r.voidInfo||date>today();if(!create.disabled)due++;
   create.onclick=()=>run(async()=>{
    if(dirty())throw Error("Save your edits first.");
    const draft=await schedules("readwrite",(rules,docs,t,q,save)=>{
     const current=rules.find(x=>x.id===rule.id);
     if(!current||current.stopped||current.frequency!==rule.frequency||current.anchor!==rule.anchor||current.period!==rule.period||next(current)!==date||date>today())throw Error("Schedule changed. Refresh before generating.");
     q(docs.get(rule.id),source=>{
      if(!source||source.revision!==r.revision||source.voidInfo||source.industryInput||source.status==="void")throw Error("Source changed or unavailable. Reload to review.");
      const d=source.document;
      if(d.allocationMode)requireStableRowGeneration(t);
      const dueDate=new Date(Date.parse(date)+days(d.dueDate,d.issueDate)*86400000).toISOString().slice(0,10);
      const draft=newDocument({...d,number:"",issueDate:date,dueDate},crypto.randomUUID());
      current.period++;q(docs.add(draft),()=>save(draft));
     });
    });
    await refresh();if(!dirty())openDraft(draft);return "New draft saved. Assign a new number and review the terms.";
   });
   remove.onclick=()=>run(async()=>{await schedules("readwrite",(rules,d,t,q,save)=>{const i=rules.findIndex(x=>x.id===rule.id);if(i>=0)rules[i].stopped=true;save()});return "Schedule stopped. Existing invoices are unchanged."});
   line.append(create,remove);$("plans").append(line);
  }
  $("repeatCount").textContent="Recurring invoices"+(due?" · "+due+" ready to draft":"");
  if(due)$("recurring").open=true;
 }
 async function run(fn){try{$("planStatus").textContent=await fn();await sync()}catch(e){$("planStatus").textContent=e.message;await sync()}}
 $("plan").onclick=()=>run(async()=>{
  const r=active();
  if(!r||dirty()||r.kind!=="invoice"||r.voidInfo||r.workOrderId||r.advancePayment||!r.document.customer.trim())throw Error("Open a saved, unchanged invoice with a customer and no linked deposit or work order.");
  const frequency=$("frequency").value;
  await schedules("readwrite",(rules,docs,t,q,save)=>{
   const prior=rules.find(x=>x.id===r.id);
   if(prior&&!prior.stopped)throw Error("Already scheduled.");
   if(prior){
    const last=nextDate(prior.anchor,prior.frequency,prior.period-1);
    prior.frequency=frequency;prior.period=1;prior.stopped=false;
    while(next(prior)<=last)prior.period++;
    save();return;
   }
   q(docs.get(r.id),source=>{
    if(!source||source.revision!==r.revision||source.voidInfo)throw Error("Reopen the saved invoice to schedule it.");
    rules.push({id:r.id,anchor:r.document.issueDate,frequency,period:1});save();
   });
  });return "Scheduled. Generate a draft when it becomes due.";
 });
 let healthVersion=0;
 $("verifyBackup").onchange=async event=>{
  const file=event.target.files[0];
  if(!file)return;
  event.target.value="";
  event.target.disabled=true;
  const status=$("verification");
  try{
   assertDocumentBackupSize(file.size);
   const saved=await file.text();
   const current=await exportDocumentBackup(today());
   if(saved!==current){
    status.textContent="This file does not match the current workspace. Export a new library backup and select that file. Nothing was imported.";
    return;
   }
   parseFullBackup(saved,today());
   localStorage.setItem("bds:backup-status",JSON.stringify({verified:true,time:Date.now(),hash:await digest(saved)}));
   status.textContent="Verified against your saved workspace. Keep the file in a safe place.";
  }catch{
   status.textContent="Unable to verify this file. Keep your data here and try again with the original JSON download.";
  }finally{
   event.target.disabled=false;
   queue();
  }
 };
 async function health(raw){
  const generation=++healthVersion;
  const parsed=parseFullBackup(raw,today()),hash=await digest(raw);
  const info=[parsed.documents.length+" documents",(parsed.schedules?.length||0)+" schedules",parsed.invoices.length+" invoices",parsed.operations.length+" operations",parsed.library.length+" saved entries",parsed.freight.length+" freight drafts",Number(!!parsed.quickDraft)+" quick draft",size(raw)].join(" · ");
  if(generation!==healthVersion)return;
  $("inventory").textContent=preview.textContent=info;

  const last=JSON.parse(localStorage.getItem("bds:backup-status")||"null");
  $("health").textContent="Last verified backup · "+(last?.verified===true?new Date(last.time).toLocaleString()+(last.hash!==hash?" · Unbacked changes":"")+(Date.now()-last.time>30*86400000?" · Backup overdue":""):"Never · Back up saved data");
 }
 let timer;
 async function sync(){
  const v=++version;
  try{
   const [docs,ledger,entries]=await Promise.all([listDocuments(),allInvoices(),listLibrary()]);
   if(v!==version)return;
   rows=docs.sort((a,b)=>b.document.issueDate.localeCompare(a.document.issueDate));invoices=ledger;catalog=entries.filter(e=>e.kind==="catalog");
   fill();check(read(),snapshotNow());await plans();
   const raw=await exportDocumentBackup(today());if(v===version)await health(raw);
  }catch(e){$("health").textContent="Backup status unavailable · "+e.message}
 }
 let snapshotNow=()=>null;
 reuse.ontoggle=()=>{if(reuse.open)check(read(),snapshotNow())};
 function queue(){clearTimeout(timer);timer=setTimeout(sync,350)}
 window.addEventListener("focus",queue);
 document.addEventListener("click",e=>{if(e.target.closest("#documentPanel button,#libraryPanel button,#issue,#save,#theme,#backupNow,#deleteDraft"))queue()});
 $("backupHealth").ontoggle=()=>{if($("backupHealth").open)queue()};
 return {check,health,queue,start(fn){snapshotNow=fn;sync()}};
}

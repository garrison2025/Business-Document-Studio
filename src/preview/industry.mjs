import {logoEditor} from "./logo-editor.mjs";
import {presetFor} from "./core/industry-presets.mjs";
import {saveContractorDeposit} from "./document-store.mjs";
import {depositRows} from "./core/advance-payment.mjs";
import {quoteLocked,quoteState,quoteTargets} from "./core/quote-lifecycle.mjs";
import {changeQuoteState,changeWork} from "./document-store.mjs";
import {industryInvoiceTarget,workProjection,workRows} from "./core/work-workflow.mjs";
import {calculate} from "./core/documents.mjs";
import {canonicalIndustry,industryTargets} from "./core/industry-workflow.mjs";
import {continueProgress,listDocuments,saveIndustry,deriveIndustryDocument,issueIndustry,deleteDocument} from "./document-store.mjs";
import {profiles,industryRoutes} from "./core/industry-config.mjs";
import {compileIndustry,industryRows,roofArea} from "./core/industry.mjs";
import {downloadStructured} from "./structured-export.mjs";
const $=id=>document.getElementById(id),v=id=>$(id).value,today=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-")};
function el(tag,text){const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n}
function field(label,key,value="",type="text"){const l=el("label",label),i=el("input");i.dataset.key=key;i.value=value;i.maxLength=type==="text"?500:25;if(type==="date")i.type="date";else if(type!=="text")i.inputMode="decimal";l.append(i);return l}
const route=()=>industryRoutes.find(r=>r.path===v("indPath")),profile=()=>profiles[route().industry];
for(const r of industryRoutes){const o=el("option",profiles[r.industry].name+" · "+r.kind);o.value=r.path;$("indPath").append(o)}
let roofQuantityHintId=0;
function addLine(data=null){if($("indLines").children.length>=500)return;const row=el("div");row.className="industry-line";const l=el("label","Charge type"),select=el("select");select.dataset.key="category";for(const [id,name,unit] of profile().charges){const o=el("option",name+" ("+unit+")");o.value=id;select.append(o)}l.append(select);const desc=field("Description","description",profile().charges[0][1]);const qty=field("Quantity","quantity","1","decimal");let roofHint;if(route().industry==="roofing"){qty.firstChild.replaceWith(el("span","Quantity"));roofHint=el("small");roofHint.id="indRoofQuantity"+(++roofQuantityHintId);roofHint.className="roof-quantity-hint";roofHint.hidden=true;roofHint.setAttribute("role","status")}
 row.append(l,desc,qty,field("Unit price","price","0","decimal"),field("Tax %","taxRate","0","decimal"),field("Line discount (amount)","lineDiscount","0","decimal"));if(route().industry==="roofing"||profile().sources){const l=el("label","Quantity source"),sel=el("select");sel.dataset.key="source";for(const [id,t] of [["manual","Manual"],...(route().industry==="roofing"?[["roof-area","Adjusted roof area (materials only)"]]:[["profile","Use matching industry details"]])]){const o=el("option",t);o.value=id;sel.append(o)}l.append(sel);row.append(l)}select.onchange=()=>{const source=row.querySelector('[data-key="source"]');if(source)source.value="manual";desc.querySelector("input").value=profile().charges.find(x=>x[0]===select.value)[1];render()};const b=el("button","Remove");b.type="button";b.onclick=event=>{
 const keyboard=event.detail===0&&document.activeElement===b;
 const next=keyboard?(row.nextElementSibling||row.previousElementSibling):null;
 row.remove();
 if(!$("indLines").children.length)addLine();
 render();
 if(keyboard){
  const target=(next||$("indLines").firstElementChild)?.querySelector('[data-key="description"]');
  if(target&&!target.disabled){
   target.focus({preventScroll:true});
   const {top,bottom}=target.getBoundingClientRect();
   if(top<0||bottom>window.innerHeight)target.scrollIntoView({block:"center",inline:"nearest"});
  }
 }
};row.append(b);if(roofHint)row.append(roofHint);$("indLines").append(row);if(data)for(const i of row.querySelectorAll("[data-key]"))if(data[i.dataset.key]!==undefined)i.value=data[i.dataset.key]}
const fieldsOf=n=>Object.fromEntries([...n.querySelectorAll("[data-key]")].map(i=>[i.dataset.key,i.value]));
const logo=logoEditor($("indLogo"),$("indLogoClear"),$("indLogoStatus"),()=>{render();scheduleAuto();});
function read(){return {...(logo.get()?{logo:logo.get()}:{}),path:v("indPath"),number:v("indNumber"),business:v("indBusiness"),customer:v("indCustomer"),date:v("indDate"),target:v("indTarget"),currency:v("indCurrency"),fields:fieldsOf($("indFields")),scope:v("indScope"),notes:v("indNotes"),mode:v("indMode"),progress:fieldsOf($("indProgress")),progressTax:$("indProgress").querySelector('[data-key="taxRate"]')?.value||"0",lines:[...$("indLines").children].map(fieldsOf),discount:v("indDiscount"),inclusive:$("indInclusive").checked}}
let current=null,active=null,busy=false,autoTimer,autoSaveInterruptedId=null;
function syncRoofQuantities(input){
 if(route().industry!=="roofing")return;
 let adjusted="";
 try{
  const value=roofArea(input.fields.area.trim(),input.fields.waste.trim()||"0");
  if(value!=="0")adjusted=value;
 }catch{}
 for(const row of $("indLines").children){
  const qty=row.querySelector('[data-key="quantity"]'),label=qty.previousElementSibling,hint=row.querySelector(".roof-quantity-hint");
  const isAdjusted=row.querySelector('[data-key="source"]').value==="roof-area";
  const material=row.querySelector('[data-key="category"]').value==="material";
  qty.readOnly=isAdjusted;
  const caption=isAdjusted?"Saved manual quantity":"Quantity";
  if(label.textContent!==caption)label.textContent=caption;
  if(isAdjusted)qty.setAttribute("aria-describedby",hint.id);else qty.removeAttribute("aria-describedby");
  hint.hidden=!isAdjusted;
  const frozen=quoteLocked(active)||active?.status==="issued"||!!active?.workOrderId;
  const explanation=!isAdjusted?"":(!material?"Adjusted roof area is only available for materials.":adjusted?"Calculated quantity: "+adjusted+" sq ft (measured area + waste).":"Enter a valid measured roof area and waste allowance to calculate quantity.")+(frozen?"":" Select Manual to use the saved quantity.");
  if(hint.textContent!==explanation)hint.textContent=explanation;
 }
}
function requireScope(input){
 const kind=route().kind;
 if(kind!=="invoice"&&!input.scope.trim())throw Error("Enter a scope for this "+kind+".");
 return input;
}
function render(){const box=$("indPaper");box.replaceChildren();box.classList.remove("preview-empty");try{const input=read();syncRoofQuantities(input);current=compileIndustry(requireScope(input));if(active?.status==="issued"){current={...current,status:active.voidInfo?"void":"issued",notice:active.voidInfo?"Voided invoice. Original record retained.":"Issued invoice snapshot. Payment status is tracked separately."}}if(quoteLocked(active)){current={...current,status:quoteState(active),notice:"Quote status recorded locally. No payment is implied."}}const d=rowsForCurrent();logo.attach(box);box.append(el("h2",current.title.toUpperCase()));for(const r of d.rows.slice(1))box.append(el("p",r.join(": ")));const t=el("table"),head=el("thead"),tr=el("tr");for(const cell of d.items[0])tr.append(el("th",cell));head.append(tr);t.append(head);const body=el("tbody");for(const row of d.items.slice(1)){const r=el("tr");for(const cell of row)r.append(el("td",cell));body.append(r)}t.append(body);box.append(t);for(const row of d.totals){const p=el("p",row.join(": "));if(row[0]==="Total")p.className="op-total";box.append(p)}if(d.notes)box.append(el("p","Notes: "+d.notes));box.append(el("p",d.notice));$("indError").textContent=""}catch(e){current=null;box.classList.add("preview-empty");box.append(el("h2","Your document preview"),el("p","Enter the document number, business, customer and applicable industry details. Review quantities, rates and taxes."),el("p","No document is generated until the required details are valid."));$("indError").textContent=e.message}for(const id of ["indWord","indPrint","indExcel"])$(id).disabled=!current||!!active?.voidInfo;controls()}
function syncMode(){const p=v("indMode")==="progress";$("indProgress").hidden=!p;$("indItems").hidden=p;render()}
function setup(){const r=route(),p=profile();$("indFields").replaceChildren(...p.fields.map(([k,label,type])=>field(label,k,"",type||"text")));$("indLines").replaceChildren();addLine();$("indMode").value="items";$("indModeWrap").hidden=!(r.kind==="invoice"&&r.industry==="construction");$("indProgress").replaceChildren(...[["Contract amount","contract","0"],["Approved changes","approved_change","0"],["Cumulative completion %","completion_percent","0"],["Prior gross billing","prior_gross","0"],["Retainage %","retainage_percent","0"],["Prior retainage held","prior_held","0"],["Retainage release","release","0"],["Tax %","taxRate","0"]].map(([l,k,value])=>field(l,k,value,"decimal")));$("indTargetLabel").textContent=r.kind==="invoice"?"Due date":"Valid until";$("indScope").required=r.kind!=="invoice";$("indScopeWrap").firstChild.nodeValue="Scope / assumptions / exclusions ("+($("indScope").required?"required":"optional")+")";const preset=presetFor(r.path);$("indPreset").hidden=!preset;$("indPreset").textContent=preset?"Apply "+preset.label+" preset":"";syncMode()}
if(industryRoutes.some(r=>r.path===document.body.dataset.preset))$("indPath").value=document.body.dataset.preset;
let previous=v("indPath");$("indPath").onchange=()=>{if(active){$("indPath").value=previous;return}if(!confirm("Switch industry tool? Industry fields and charge rows will be reset.")){$("indPath").value=previous;return}previous=v("indPath");logo.set(undefined);setup()};
$("indMode").onchange=syncMode;$("indAdd").onclick=()=>{addLine();render()};for(const event of ["input","change"])$("indEditor").addEventListener(event,e=>{if(!["indPath","indMode"].includes(e.target.id))render()});
$("indPrint").onclick=()=>{render();if(current)window.print()};
for(const [id,format] of [["indWord","docx"],["indExcel","xlsx"]])$(id).onclick=()=>{render();if(!current)return;try{downloadStructured(rowsForCurrent(),current.number,format);$("indStatus").textContent="Document generated locally."}catch(e){$("indStatus").textContent=e.message}};
$("indDate").value=today();$("indTarget").value=today();setup();

function dirty(){try{return !!active&&JSON.stringify(canonicalIndustry(read()).input)!==JSON.stringify(active.industryInput)}catch{return true}}
function controls(){
 const issued=active?.status==="issued"||quoteLocked(active),locked=busy||issued,changed=dirty();
 // Keep route locked while a saved identity is open.
 for(const x of $("indEditor").querySelectorAll("input,textarea,select,button")){
  if(x.closest("#indLibrary")||["indWord","indExcel","indPrint"].includes(x.id))continue;
  x.disabled=locked||(["indPath","indPreset"].includes(x.id)&&!!active)||!!active?.advancePayment&&["indBusiness","indCustomer","indCurrency"].includes(x.id)||!!active?.workOrderId&&!["indNumber","indDate","indTarget"].includes(x.id);
 }
 const opt=$("indAutoSave");
 opt.disabled=locked||active?.status!=="draft";
 if(issued||!active) stopAuto();
 const history=active?.industryHistory||[], historySelect=$("indHistory"), keyHistory=history.map(h=>h.revision).join(",");
 if(historySelect.dataset.key!==keyHistory){historySelect.dataset.key=keyHistory;historySelect.replaceChildren(...history.map(h=>new Option("Revision "+h.revision,String(h.revision))))}
 historySelect.disabled=locked||!!active?.workOrderId||!history.length;
 $("indRestore").disabled=historySelect.disabled;
 $("indNextPeriod").disabled=busy||active?.status!=="issued"||!!active.voidInfo||active.industryInput.mode!=="progress";
 logo.controls();
 $("indSave").disabled=locked;
 $("indNew").disabled=busy;$("indOpen").disabled=busy;$("indSaved").disabled=busy;
 $("indCopy").disabled=busy||!active||changed;
 $("indDelete").disabled=locked||!active||!!active.sourceDocumentId||!!active.advancePayment;
 $("indIssue").disabled=locked||!active||changed||active.kind!=="invoice"||!current;
 const targets=active&&!active.workOrder&&(!quoteLocked(active)||quoteState(active)==="accepted")?industryTargets(active.industryInput.path):[],key=targets.map(r=>r.path).join(",");
 if($("indConvertTarget").dataset.path!==key){$("indConvertTarget").dataset.path=key;$("indConvertTarget").replaceChildren(...targets.map(r=>new Option(r.kind,r.path)))}
 $("indConvertTarget").disabled=busy||changed||!targets.length;
 $("indConvert").disabled=busy||changed||!targets.length||!active?.document.number.trim();
 $("indRecord").textContent=active?(quoteLocked(active)?("Quote · "+quoteState(active)+" · Read-only"):active.status==="issued"?"Issued · Read-only":"Draft · Revision "+active.revision+(changed?" · Unsaved changes":""))+(active.workOrderId?" · Work-linked invoice; scope and charges locked":active.sourceDocumentId?" · Linked conversion":""):"No saved industry document open";updateQuoteControls();updateWorkControls();updateDepositControls();
}
let saved=[];
async function refresh(){saved=(await listDocuments()).filter(r=>r.industryInput);const select=$("indSaved"),id=active?.id||select.value;select.replaceChildren(new Option("Choose a saved industry document",""));for(const r of saved)select.append(new Option(profiles[industryRoutes.find(x=>x.path===r.industryInput.path).industry].name+" · "+r.kind+" · "+(r.document.number||"Unnumbered")+" · "+r.status,r.id));if(saved.some(r=>r.id===id))select.value=id}
function applyRecord(r){
 if(active?.id!==r.id)stopAuto();else if($("indAutoSave").checked)autoStatus("Automatic saving enabled for this draft.");
 active=r;autoSaveInterruptedId=null;const d=r.industryInput;logo.set(d.logo);$("indPath").value=d.path;previous=d.path;setup();
 for(const [id,k] of Object.entries({indNumber:"number",indBusiness:"business",indCustomer:"customer",indDate:"date",indTarget:"target",indCurrency:"currency",indScope:"scope",indNotes:"notes",indDiscount:"discount",indMode:"mode"}))$(id).value=d[k];
 $("indInclusive").checked=d.inclusive;
 for(const x of $("indFields").querySelectorAll("[data-key]"))x.value=d.fields[x.dataset.key]||"";
 for(const x of $("indProgress").querySelectorAll("[data-key]"))x.value=d.progress[x.dataset.key]||"0";
 $("indLines").replaceChildren();d.lines.forEach(addLine);syncMode();$("indSaved").value=r.id;
}
const message=s=>$("indLibraryStatus").textContent=s;
async function action(fn){
 if(busy)return;
 const resume=autoTimer!==undefined,selected=active;
 clearTimeout(autoTimer);autoTimer=undefined;busy=true;message("");controls();
 let completed=false;
 try{await fn();completed=true}catch(e){message(e.message)}
 finally{
  busy=false;render();
  // A canceled replacement or library refresh must not consume a pending save.
  if(completed&&resume&&active===selected)scheduleAuto();
 }
}
function autoStatus(text){$("indAutoStatus").textContent=text}
function stopAuto(){clearTimeout(autoTimer);autoTimer=undefined;if($("indAutoSave").checked){$("indAutoSave").checked=false;autoStatus("Automatic saving is off.")}}
function scheduleAuto(){
 clearTimeout(autoTimer);autoTimer=undefined;
 if(!$("indAutoSave").checked||busy||active?.status!=="draft"||quoteLocked(active)||!dirty())return;
 const selected=active;
 autoStatus("Unsaved changes; automatic save pending.");
 autoTimer=setTimeout(async()=>{
  autoTimer=undefined;
  if(active!==selected||busy||!$("indAutoSave").checked||!dirty())return;
  let input;
  try{input=read();canonicalIndustry(input)}catch{autoStatus("Automatic save paused: correct invalid fields.");return}
  busy=true;controls();
  try{active=await saveIndustry(input,selected);autoSaveInterruptedId=null;autoStatus("Automatically saved revision "+active.revision+".")}
  catch(e){autoSaveInterruptedId=selected.id;stopAuto();autoStatus("Automatic save stopped: "+e.message+" Your changes are still in the editor.")}
  finally{busy=false;render()}
 },2000);
}
$("indAutoSave").addEventListener("change",()=>{autoStatus($("indAutoSave").checked?"Automatic saving enabled for this draft.":"Automatic saving is off.");scheduleAuto()});
for(const type of ["input","change","click"]) $("indEditor").addEventListener(type,e=>{
 if(!e.target.closest("#indLibrary")&&(type!=="click"||e.target.closest("button")))scheduleAuto();
});
window.addEventListener("beforeunload",e=>{
 // A failed auto-save switches itself off, but the active draft may still have unsaved edits.
 if(($("indAutoSave").checked||active?.id===autoSaveInterruptedId)&&dirty()){e.preventDefault();e.returnValue=""}
});
$("indLibrary").addEventListener("toggle",()=>{if($("indLibrary").open)action(refresh)});
$("indRestore").onclick=async event=>{
 const button=event.currentTarget,keyboard=event.detail===0&&document.activeElement===button;
 let restored=false;
 await action(async()=>{
  if(active?.workOrderId)throw Error("Work-linked invoice history cannot be restored.");
  const target=active?.industryHistory?.find(h=>String(h.revision)===$("indHistory").value);
  if(!target||!confirm("Restore this revision as a new draft revision? Unsaved edits will be replaced."))return;
  active=await saveIndustry(target.input,active);applyRecord(active);restored=true;await refresh();message("Industry revision restored.");
 });
 // Keep the user in history without stealing focus if they moved it during the save.
 if(keyboard&&$("indLibrary").open&&[document.body,button].includes(document.activeElement)){
  const target=restored||button.disabled?$("indHistory"):button;
  if(!target.disabled){
   target.focus({preventScroll:true});
   const {top,bottom}=target.getBoundingClientRect();
   if(top<0||bottom>innerHeight)target.scrollIntoView({block:"nearest",inline:"nearest"});
  }
 }
};
$("indNextPeriod").onclick=()=>action(async()=>{
 if(!confirm("Create a linked draft for the next billing period? No invoice will be issued."))return;
 const date=today()<active.document.issueDate?active.document.issueDate:today();
 const next=await continueProgress(active,date);applyRecord(next);await refresh();message("Next billing period draft created.");
});
$("indSave").onclick=()=>action(async()=>{active=await saveIndustry(requireScope(read()),active);applyRecord(active);await refresh();message("Industry document saved.")});
$("indOpen").onclick=()=>action(async()=>{const id=$("indSaved").value;if(!confirm("Replace current editor contents? Unsaved edits will be lost."))return;await refresh();const r=saved.find(x=>x.id===id);if(!r)throw Error("Select a saved industry document.");applyRecord(r);message("Industry document opened.")});
$("indNew").onclick=()=>{if(busy||!confirm("Start a new blank industry document?"))return;active=null;logo.set(undefined);for(const id of ["indNumber","indBusiness","indCustomer","indScope","indNotes"])$(id).value="";$("indDate").value=today();$("indTarget").value=today();$("indDiscount").value="0";$("indInclusive").checked=false;setup();message("New blank document.")};
$("indCopy").onclick=()=>action(async()=>{if(dirty()||!active)throw Error("Save changes first.");const copiesIssuedInvoice=active.kind==="invoice"&&(active.status==="issued"||Boolean(active.trackerId));if(!confirm(copiesIssuedInvoice?"Create a separate draft with a new ID and a blank invoice number? This is not a correction. It will not change or void the original invoice or clear its outstanding balance.":"Create independent copy with a blank number?"))return;applyRecord(await deriveIndustryDocument(active,"copy",today()));await refresh();message(copiesIssuedInvoice?"Separate draft created. The original invoice and its outstanding balance are unchanged. Assign a new number.":"Independent industry copy created.")});
$("indConvert").onclick=()=>action(async()=>{if(dirty()||!active)throw Error("Save changes first.");if(!confirm("Create a linked draft with a blank number? No acceptance or payment is recorded."))return;applyRecord(await deriveIndustryDocument(active,$("indConvertTarget").value,today()));await refresh();message("Linked industry draft created.")});
$("indDelete").onclick=()=>action(async()=>{if(!active||!confirm("Delete this unlinked draft?"))return;await deleteDocument(active);active=null;logo.set(undefined);for(const id of ["indNumber","indBusiness","indCustomer","indScope","indNotes"])$(id).value="";$("indDiscount").value="0";$("indInclusive").checked=false;setup();await refresh();message("Industry draft deleted.")});
$("indIssue").onclick=()=>action(async()=>{if(!active||dirty()||!current)throw Error("Save complete invoice before issuing.");if(!confirm("Confirm this invoice has actually been issued. It will be locked and added to the tracker; nothing is sent."))return;applyRecord(await issueIndustry(active,read(),today()));await refresh();message("Industry invoice issued and added to tracker.")});

function updateQuoteControls(){
 const visible=active?.kind==="quote",targets=quoteTargets(active,today()),s=$("indQuoteTarget"),key=targets.join(",");
 $("indQuotePanel").hidden=!visible;
 if(s.dataset.key!==key){s.dataset.key=key;s.replaceChildren(...targets.map(x=>new Option(x,x)));$("indQuoteDate").value=today();$("indQuoteBy").value="";$("indQuoteReference").value=""}
 const locked=!visible||busy||dirty()||!targets.length;
 for(const id of ["indQuoteTarget","indQuoteDate","indQuoteBy","indQuoteReference","indQuoteConfirm"])$(id).disabled=locked;
 $("indQuoteEvents").textContent=active?.quoteLifecycle?.events.map(e=>e.state+" · "+e.date+" · "+e.by+" · "+e.reference).join(" | ")||"No confirmed quote events.";
}
$("indQuoteConfirm").onclick=()=>action(async()=>{
 if(!active||dirty())throw Error("Save quote changes first.");
 const next=$("indQuoteTarget").value;
 if(!confirm("Confirm this actual quote status? No message or payment will be sent."))return;
 applyRecord(await changeQuoteState(active,next,{date:$("indQuoteDate").value,by:$("indQuoteBy").value,reference:$("indQuoteReference").value},today()));await refresh();message("Quote status recorded: "+next+".");
});

function updateWorkControls(){
 const q=active,w=q?.workOrder,box=$("indWorkPanel");
 const visible=q?.kind==="quote"&&quoteState(q)==="accepted"&&!!industryInvoiceTarget(q);
 box.hidden=!visible;
 if(!visible){box.open=false;return}
 const mode=w?.status||"new",key=q.id+":"+mode+":"+(w?.revision??-1);
 if(box.dataset.key!==key){
  box.dataset.key=key;
  for(const id of ["indWorkNumber","indWorkScope","indWorkAssignee","indWorkDescription","indWorkBy","indWorkReference"])$(id).value="";
  $("indWorkDate").value=today();$("indWorkQty").value="1";$("indWorkRate").value="0";$("indWorkTax").value="0";
  $("indWorkCategory").replaceChildren(...profile().charges.map(([id,label,unit])=>new Option(label+" ("+unit+")",id)));
  $("indWorkChangeId").replaceChildren(new Option("Select approved change",""),...(w?.changes||[]).map(c=>new Option(c.number,c.id)));
 }
 $("indWorkDetails").hidden=!["new","open"].includes(mode);
 $("indWorkAssigneeWrap").hidden=mode!=="new";
 $("indWorkCharge").hidden=mode!=="open";
 $("indWorkEvidence").hidden=!["new","open"].includes(mode);
 $("indWorkStart").hidden=mode!=="new";$("indWorkAdd").hidden=mode!=="open";$("indWorkComplete").hidden=mode!=="open";
 $("indWorkInvoice").hidden=mode!=="completed";$("indWorkExport").hidden=!w;
 $("indWorkChangeFiles").hidden=!w?.changes.length;
 for(const x of box.querySelectorAll("input, textarea, select, button"))x.disabled=busy;
 $("indWorkCurrency").textContent="("+q.document.currency+")";
 $("indWorkInfo").textContent=w?("Work order "+w.number+" · "+mode+" · "+w.changes.length+" approved changes · "+q.document.currency+" "+calculate(workProjection(q,w)).total):"Start only after the work has been authorized. Record approved additional charges in the quote currency. This does not send a document, issue an invoice or record a payment.";
 $("indWorkChanges").replaceChildren(...(w?.changes||[]).map(c=>el("li",c.number+" · "+c.scope+" · "+c.approval.date+" · "+c.approval.by)));
}
const workEvidence=()=>({date:v("indWorkDate"),by:v("indWorkBy"),reference:v("indWorkReference")});
async function workAction(event,type,input){
 const button=event.currentTarget,keyboard=event.detail===0&&document.activeElement===button;
 let changed=false;
 await action(async()=>{
 if(!active||dirty())throw Error("Reopen the accepted quote first.");
 if(!confirm(type==="invoice"?"Create a linked draft from this completed work order? No invoice is issued and no payment is recorded.":"Confirm this work or change was actually authorized or completed?"))return;
 const result=await changeWork(active,type,input,today());applyRecord(result.invoice||result.quote);changed=true;await refresh();
 message({start:"Work order created.",change:"Approved change order recorded.",complete:"Work completion recorded.",invoice:"Work-linked industry invoice draft created."}[type]);
 });
 if(keyboard&&[document.body,button].includes(document.activeElement)){
  const next=changed?$({start:"indWorkNumber",change:"indWorkNumber",complete:"indWorkInvoice",invoice:"indNumber"}[type]):button;
  if(!next.disabled)next.focus();
 }
}
$("indWorkStart").onclick=e=>workAction(e,"start",{number:v("indWorkNumber"),scope:v("indWorkScope"),assignee:v("indWorkAssignee"),confirmation:workEvidence()});
$("indWorkAdd").onclick=e=>workAction(e,"change",{number:v("indWorkNumber"),scope:v("indWorkScope"),category:v("indWorkCategory"),line:{description:v("indWorkDescription"),quantity:v("indWorkQty"),price:v("indWorkRate"),taxRate:v("indWorkTax")},confirmation:workEvidence()});
$("indWorkComplete").onclick=e=>workAction(e,"complete",{confirmation:workEvidence()});
$("indWorkInvoice").onclick=e=>workAction(e,"invoice",{});
function exportWork(changeId=null){try{
 const w=active?.workOrder,c=changeId?w?.changes.find(x=>x.id===changeId):null;
 if(!w||changeId!==null&&!c)throw Error("Select an approved change.");
 downloadStructured(workRows(active,c?.id),c?.number||w.number,"docx");
 message("Work document generated locally.");
}catch(e){message(e.message)}}
$("indWorkExport").onclick=()=>exportWork();
$("indWorkChangeExport").onclick=()=>exportWork(v("indWorkChangeId"));
function rowsForCurrent(){
 const d={...industryRows(current),logo:logo.get()};if(active?.advancePayment&&current.path==="/invoice/contractor/"){
  const p=active.advancePayment;if(current.business.trim()!==p.business||current.customer.trim()!==p.customer||current.currency!==p.currency||current.date<p.date)throw Error("Deposit-linked parties, currency and earliest issue date cannot change.");
  d.rows.push(...depositRows(active,current.totals.total));
  d.notice+=" Deposit applied once; balances shown here exclude later tracker transactions.";
 }return d;
}
function updateDepositControls(){
 const visible=route()?.path==="/invoice/contractor/",p=active?.advancePayment;
 $("indDepositPanel").hidden=!visible;if(!visible)return;
 const key=active?.id||"";if($("indDepositPanel").dataset.key!==key){$("indDepositPanel").dataset.key=key;$("indDepositDate").value=today();$("indDepositAmount").value="";$("indDepositReference").value="";$("indDepositConfirmed").checked=false}
 const locked=busy||!active||active.status!=="draft"||dirty()||!!p;
 for(const id of ["indDepositDate","indDepositAmount","indDepositMethod","indDepositReference","indDepositConfirmed","indDepositSave"])$(id).disabled=locked;
 $("indDepositInfo").textContent=p?"Recorded payment "+p.id+" · "+p.currency+" "+p.amount+" · "+p.date+" · "+p.reference+(active.status==="issued"?" · linked at issuance":" · awaiting invoice issuance"):"Save the contractor invoice draft first. Record only a real payment; it does not reduce the invoice total.";
}
$("indDepositSave").onclick=()=>action(async()=>{
 if(!active||dirty()||!$("indDepositConfirmed").checked)throw Error("Save the draft and confirm actual payment.");
 if(!confirm("Record this actual pre-issue payment? The payment ID is retained and linked once when the invoice is issued. It cannot be deleted or transferred to another draft in this version."))return;
 applyRecord(await saveContractorDeposit(active,{date:v("indDepositDate"),amount:v("indDepositAmount"),method:v("indDepositMethod"),reference:v("indDepositReference"),confirmed:true},today()));await refresh();message("Confirmed deposit recorded.");
});

$("indPreset").onclick=()=>{
 if(active||busy)return;
 const p=presetFor(route().path);if(!p||!confirm("Apply this preset? Existing charge rows will be replaced by blank pricing rows."))return;
 $("indScope").value=p.scope;$("indLines").replaceChildren();
 for(const [category,description] of p.charges.length?p.charges:profile().charges.map(x=>[x[0],x[1]]))addLine({category,description,quantity:"1",price:"0",taxRate:"0",source:"manual"});
 render();
};

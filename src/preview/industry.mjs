import {commercialGoodsFields} from "./core/commercial-invoice.mjs";
import {isStaffingFee} from "./core/staffing-invoice.mjs";
import {logoEditor} from "./logo-editor.mjs";
import {presetFor} from "./core/industry-presets.mjs";
import {saveContractorDeposit} from "./document-store.mjs";
import {depositRows,supportsAdvancePayment} from "./core/advance-payment.mjs";
import {quoteLocked,quoteState,quoteTargets} from "./core/quote-lifecycle.mjs";
import {changeQuoteState} from "./document-store.mjs";
import {canonicalIndustry,industryTargets} from "./core/industry-workflow.mjs";
import {createManualSaveGuard,continueProgress,listDocuments,saveIndustry,deriveIndustryDocument,issueIndustry,deleteDocument} from "./document-store.mjs";
import {profiles,industryRoutes} from "./core/industry-config.mjs";
import {compileIndustry,industryRows,roofArea} from "./core/industry.mjs";
import {offersLandscapingFormula,landscapingWorkbook} from "./landscaping-formula.mjs";
import {downloadStructured} from "./structured-export.mjs";
const $=id=>document.getElementById(id),v=id=>$(id).value,today=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-")};
function el(tag,text){const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n}
function field(label,key,value="",type="text"){const l=el("label",label),i=el("input");i.dataset.key=key;i.value=value;i.maxLength=type==="text"?500:25;if(type==="date")i.type="date";else if(type!=="text")i.inputMode="decimal";l.append(i);return l}
function industryField([key,label,type]){
 if(type!=="repair-warranty-confirmation")return field(label,key,"",type||"text");
 const wrap=el("label",label),select=el("select");select.dataset.key=key;
 for(const [value,txt] of [["","Not confirmed"],["confirmed","Confirmed exact wording"]]){
  const option=el("option",txt);option.value=value;select.append(option);
 }
 wrap.append(select);return wrap;
}
const route=()=>industryRoutes.find(r=>r.path===v("indPath")),profile=()=>profiles[route().industry];
for(const r of industryRoutes){const o=el("option",profiles[r.industry].name+" · "+r.kind);o.value=r.path;$("indPath").append(o)}
let roofQuantityHintId=0;
function addLine(data=null){if($("indLines").children.length>=500)return;const row=el("div");row.className="industry-line";const l=el("label","Charge type"),select=el("select");select.dataset.key="category";for(const [id,name,unit] of profile().charges){const o=el("option",name+" ("+unit+")");o.value=id;select.append(o)}l.append(select);const desc=field("Description","description",profile().charges[0][1]);const qty=field("Quantity","quantity","1","decimal");let roofHint;if(route().industry==="roofing"){qty.firstChild.replaceWith(el("span","Quantity"));roofHint=el("small");roofHint.id="indRoofQuantity"+(++roofQuantityHintId);roofHint.className="roof-quantity-hint";roofHint.hidden=true;roofHint.setAttribute("role","status")}
 const code=route().industry==="staffing-agency"?field("Worker code","workerCode",data?.workerCode||""):null;
 if(code){
  code.className="staffing-worker";
  const input=code.querySelector("input");input.maxLength=32;input.placeholder="e.g. W-01";
 }
 const goodsFields=route().industry==="commercial-invoice"?commercialGoodsFields.map(([key,label,max])=>{const input=field(label,key,data?.[key]||"");input.className="commercial-goods-only";input.querySelector("input").maxLength=max;return input}):[];
 row.append(l,desc,...(code?[code]:[]),...goodsFields,qty,field("Unit price","price","0","decimal"),field("Tax %","taxRate","0","decimal"),field("Line discount (amount)","lineDiscount","0","decimal"));if(route().industry==="roofing"||profile().sources){const l=el("label","Quantity source"),sel=el("select");sel.dataset.key="source";for(const [id,t] of [["manual","Manual"],...(route().industry==="roofing"?[["roof-area","Adjusted roof area (materials only)"]]:[["profile",route().industry==="pressure-washing-invoice"?"Use recorded completed area":"Use matching industry details"]])]){const o=el("option",t);o.value=id;sel.append(o)}l.append(sel);row.append(l)}select.onchange=()=>{const source=row.querySelector('[data-key="source"]');if(source)source.value="manual";desc.querySelector("input").value=profile().charges.find(x=>x[0]===select.value)[1];if(code&&isStaffingFee(select.value)){code.querySelector("input").value="";qty.querySelector("input").value="1"}render()};const b=el("button","Remove");b.type="button";b.onclick=event=>{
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
function commercialTableLine(row){
 const values=fieldsOf(row);
 if(route().industry!=="commercial-invoice")return values;
 const hasGoods=values.category==="goods";
 for(const n of row.querySelectorAll(".commercial-goods-only"))n.hidden=!hasGoods;
 if(!hasGoods)for(const [key] of commercialGoodsFields)delete values[key];
 return values;
}
function read(){return {...(logo.get()?{logo:logo.get()}:{}),path:v("indPath"),number:v("indNumber"),business:v("indBusiness"),customer:v("indCustomer"),date:v("indDate"),target:v("indTarget"),currency:v("indCurrency"),fields:fieldsOf($("indFields")),scope:v("indScope"),notes:v("indNotes"),mode:v("indMode"),progress:fieldsOf($("indProgress")),progressTax:$("indProgress").querySelector('[data-key="taxRate"]')?.value||"0",lines:[...$("indLines").children].map(commercialTableLine),discount:v("indDiscount"),inclusive:$("indInclusive").checked}}
let current=null,active=null,busy=false,autoTimer,autoSaveInterruptedId=null;
const manualSave=createManualSaveGuard();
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
  const explanation=!isAdjusted?"":!material?"Adjusted roof area is only available for materials. Select Manual to use the saved quantity.":(adjusted?"Calculated quantity: "+adjusted+" sq ft (measured area + waste).":"Enter a valid measured roof area and waste allowance to calculate quantity.")+" Select Manual to use the saved quantity.";
  if(hint.textContent!==explanation)hint.textContent=explanation;
 }
}
function syncStaffingLines(){
 if(route().industry!=="staffing-agency")return;
 for(const row of $("indLines").children){
  const fee=isStaffingFee(row.querySelector('[data-key="category"]').value);
  row.querySelector(".staffing-worker").hidden=fee;
  row.querySelector('[data-key="quantity"]').readOnly=fee;
 }
}
function requireScope(input){
 const kind=route().kind;
 if(kind!=="invoice"&&!input.scope.trim())throw Error("Enter a scope for this "+kind+".");
 return input;
}
function render(){const box=$("indPaper");box.replaceChildren();box.classList.remove("preview-empty");try{syncStaffingLines();const input=read();syncRoofQuantities(input);current=compileIndustry(requireScope(input));if(active?.status==="issued"){current={...current,status:active.voidInfo?"void":"issued",notice:active.voidInfo?"Voided invoice. Original record retained.":"Issued invoice snapshot. Payment status is tracked separately."}}if(quoteLocked(active)){current={...current,status:quoteState(active),notice:"Quote status recorded locally. No payment is implied."}}const d=rowsForCurrent();logo.attach(box);box.append(el("h2",current.title.toUpperCase()));for(const r of d.rows.slice(1))box.append(el("p",r.join(": ")));const t=el("table"),head=el("thead"),tr=el("tr");for(const cell of d.items[0])tr.append(el("th",cell));head.append(tr);t.append(head);const body=el("tbody");for(const row of d.items.slice(1)){const r=el("tr");for(const cell of row)r.append(el("td",cell));body.append(r)}t.append(body);box.append(t);for(const row of d.totals){const p=el("p",row.join(": "));if(row[0]==="Total")p.className="op-total";box.append(p)}if(d.notes)box.append(el("p","Notes: "+d.notes));box.append(el("p",d.notice));$("indError").textContent=""}catch(e){current=null;box.classList.add("preview-empty");box.append(el("h2","Your document preview"),el("p","Enter the document number, business, customer and applicable industry details. Review quantities, rates and taxes."),el("p","No document is generated until the required details are valid."));$("indError").textContent=e.message}for(const id of ["indWord","indPrint","indExcel"])$(id).disabled=!current||!!active?.voidInfo;syncLandscapeFormula();controls()}
function syncMode(){const p=v("indMode")==="progress";$("indProgress").hidden=!p;$("indItems").hidden=p;render()}
const staffingEditorHelp=$("staffingInstructions");
const staffingHelp=staffingEditorHelp?.textContent;
function syncInteriorHeading(r){
 const heading=document.querySelector("[data-interior-heading]");if(!heading)return;
 const text=r.industry==="interior-design"?"Interior Design Invoice Generator":"Industry documents";
 heading.textContent=text;document.title=text+" | Document Studio";
}
function setup(){const r=route(),p=profile();syncInteriorHeading(r);if(staffingEditorHelp){
 const staffing=r.industry==="staffing-agency";
 document.querySelector("h1").textContent=staffing?"Staffing agency invoice":"Industry documents";
 document.title=(staffing?"Staffing agency invoice":"Industry documents")+" | Document Studio";
 staffingEditorHelp.textContent=staffing?staffingHelp:"Build a draft invoice, estimate or quotation with industry-specific charges and details.";
}$("indFields").replaceChildren(...p.fields.map(industryField));$("indLines").replaceChildren();addLine();$("indMode").value="items";$("indModeWrap").hidden=!(r.kind==="invoice"&&r.industry==="construction");$("indProgress").replaceChildren(...[["Contract amount","contract","0"],["Approved changes","approved_change","0"],["Cumulative completion %","completion_percent","0"],["Prior gross billing","prior_gross","0"],["Retainage %","retainage_percent","0"],["Prior retainage held","prior_held","0"],["Retainage release","release","0"],["Tax %","taxRate","0"]].map(([l,k,value])=>field(l,k,value,"decimal")));$("indTargetLabel").textContent=r.kind==="invoice"?"Due date":"Valid until";$("indScope").required=r.kind!=="invoice";$("indScopeWrap").firstChild.nodeValue="Scope / assumptions / exclusions ("+($("indScope").required?"required":"optional")+")";const preset=presetFor(r.path);$("indPreset").hidden=!preset;$("indPreset").textContent=preset?"Apply "+preset.label+" preset":"";syncMode()}
if(industryRoutes.some(r=>r.path===document.body.dataset.preset))$("indPath").value=document.body.dataset.preset;
let previous=v("indPath");$("indPath").onchange=()=>{if(active){$("indPath").value=previous;return}if(!confirm("Switch industry tool? Industry fields and charge rows will be reset.")){$("indPath").value=previous;return}previous=v("indPath");logo.set(undefined);setup()};
$("indMode").onchange=syncMode;$("indAdd").onclick=()=>{addLine();render()};for(const event of ["input","change"])$("indEditor").addEventListener(event,e=>{
 if(event==="input"&&route()?.industry==="computer-repair"&&e.target.dataset.key==="warrantyNote"){
  const confirmation=$("indFields").querySelector('[data-key="warrantyConfirmed"]');if(confirmation)confirmation.value="";
 }
 if(!["indPath","indMode"].includes(e.target.id))render();
});
const formulaButton=el("button","Excel with formulas (working copy)");
formulaButton.type="button";formulaButton.id="landscapingFormula";formulaButton.hidden=true;
$("indExcel").after(formulaButton);
function syncLandscapeFormula(){
 formulaButton.hidden=!offersLandscapingFormula(v("indPath"));formulaButton.disabled=!current||!!active?.voidInfo;
}
formulaButton.onclick=()=>{
 render();if(!current||active?.voidInfo||!offersLandscapingFormula(current.path))return;
 try{
  const b=landscapingWorkbook(current,logo.get()),url=URL.createObjectURL(new Blob([b],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}));
  const a=el("a");a.href=url;a.download=(current.number.replace(/[^a-zA-Z0-9_-]/g,"-").slice(0,64)||"landscaping")+"-editable.xlsx";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  $("indStatus").textContent="Editable formula workbook generated. This does not update your saved invoice or quote.";
 }catch(e){$("indStatus").textContent=e.message;}
};
syncLandscapeFormula();
$("indPrint").onclick=()=>{render();if(current)window.print()};
for(const [id,format] of [["indWord","docx"],["indExcel","xlsx"]])$(id).onclick=()=>{render();if(!current)return;try{downloadStructured(rowsForCurrent(),current.number,format);$("indStatus").textContent="Document generated locally."}catch(e){$("indStatus").textContent=e.message}};
$("indDate").value=today();$("indTarget").value=today();setup();

function dirty(){try{return !!active&&JSON.stringify(canonicalIndustry(read()).input)!==JSON.stringify(active.industryInput)}catch{return true}}
function controls(){
 const issued=active?.status==="issued"||quoteLocked(active),locked=busy||issued,changed=dirty();
 // Keep route locked while a saved identity is open.
 for(const x of $("indEditor").querySelectorAll("input,textarea,select,button")){
  if(x.closest("#indLibrary")||["indWord","indExcel","indPrint","landscapingFormula"].includes(x.id))continue;
  x.disabled=locked||(["indPath","indPreset"].includes(x.id)&&!!active)||!!active?.advancePayment&&["indBusiness","indCustomer","indCurrency"].includes(x.id);
 }
 const opt=$("indAutoSave");
 opt.disabled=locked||active?.status!=="draft";
 if(issued||!active) stopAuto();
 const history=active?.industryHistory||[], historySelect=$("indHistory"), keyHistory=history.map(h=>h.revision).join(",");
 if(historySelect.dataset.key!==keyHistory){historySelect.dataset.key=keyHistory;historySelect.replaceChildren(...history.map(h=>new Option("Revision "+h.revision,String(h.revision))))}
 historySelect.disabled=locked||!history.length;
 $("indRestore").disabled=historySelect.disabled;
 $("indNextPeriod").disabled=busy||active?.status!=="issued"||!!active.voidInfo||active.industryInput.mode!=="progress";
 logo.controls();
 $("indSave").disabled=locked;
 $("indNew").disabled=busy;$("indOpen").disabled=busy;$("indSaved").disabled=busy;
 $("indCopy").disabled=busy||!active||changed;
 $("indDelete").disabled=locked||!active||!!active.sourceDocumentId||!!active.advancePayment;
 $("indIssue").disabled=locked||!active||changed||active.kind!=="invoice"||!current;
 const targets=active&&(!quoteLocked(active)||quoteState(active)==="accepted")?industryTargets(active.industryInput.path):[],key=targets.map(r=>r.path).join(",");
 if($("indConvertTarget").dataset.path!==key){$("indConvertTarget").dataset.path=key;$("indConvertTarget").replaceChildren(...targets.map(r=>new Option(r.kind,r.path)))}
 $("indConvertTarget").disabled=busy||changed||!targets.length;
 $("indConvert").disabled=busy||changed||!targets.length||!active?.document.number.trim();
 $("indRecord").textContent=active?(quoteLocked(active)?("Quote · "+quoteState(active)+" · Read-only"):active.status==="issued"?"Issued · Read-only":"Draft · Revision "+active.revision+(changed?" · Unsaved changes":""))+(active.sourceDocumentId?" · Linked conversion":""):"No saved industry document open";updateQuoteControls();updateDepositControls();
}
let saved=[];
async function refresh(){saved=(await listDocuments()).filter(r=>r.industryInput);const select=$("indSaved"),id=active?.id||select.value;select.replaceChildren(new Option("Choose a saved industry document",""));for(const r of saved)select.append(new Option(profiles[industryRoutes.find(x=>x.path===r.industryInput.path).industry].name+" · "+r.kind+" · "+(r.document.number||"Unnumbered")+" · "+r.status,r.id));if(saved.some(r=>r.id===id))select.value=id}
function applyRecord(r){
 if(active?.id!==r.id)stopAuto();else if($("indAutoSave").checked)autoStatus("Automatic saving enabled for this draft.");
 active=r;autoSaveInterruptedId=null;manualSave.clear();const d=r.industryInput;logo.set(d.logo);$("indPath").value=d.path;previous=d.path;setup();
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
  try{active=await saveIndustry(input,selected);autoSaveInterruptedId=null;manualSave.clear();autoStatus("Automatically saved revision "+active.revision+".")}
  catch(e){autoSaveInterruptedId=selected.id;stopAuto();autoStatus("Automatic save stopped: "+e.message+" Your changes are still in the editor.")}
  finally{busy=false;render()}
 },2000);
}
$("indAutoSave").addEventListener("change",()=>{autoStatus($("indAutoSave").checked?"Automatic saving enabled for this draft.":"Automatic saving is off.");scheduleAuto()});
for(const type of ["input","change","click"]) $("indEditor").addEventListener(type,e=>{
 if(!e.target.closest("#indLibrary")&&(type!=="click"||e.target.closest("button")))scheduleAuto();
});
window.addEventListener("beforeunload",e=>{
 // A failed manual save can also leave unsaved edits on a new, not-yet-saved form.
 if(manualSave.active||(($("indAutoSave").checked||active?.id===autoSaveInterruptedId)&&dirty())){e.preventDefault();e.returnValue=""}
});
$("indLibrary").addEventListener("toggle",()=>{if($("indLibrary").open)action(refresh)});
$("indRestore").onclick=async event=>{
 const button=event.currentTarget,keyboard=event.detail===0&&document.activeElement===button;
 let restored=false;
 await action(async()=>{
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
$("indSave").onclick=()=>action(async()=>{
 const input=requireScope(read()),saved=await manualSave.run(()=>saveIndustry(input,active));
 applyRecord(saved);
 try{await refresh()}catch{message("Industry document saved, but the library list could not refresh.");return}
 message("Industry document saved.");
});
$("indOpen").onclick=()=>action(async()=>{const id=$("indSaved").value;if(!confirm("Replace current editor contents? Unsaved edits will be lost."))return;await refresh();const r=saved.find(x=>x.id===id);if(!r)throw Error("Select a saved industry document.");applyRecord(r);message("Industry document opened.")});
$("indNew").onclick=()=>{if(busy||!confirm("Start a new blank industry document?"))return;manualSave.clear();active=null;logo.set(undefined);for(const id of ["indNumber","indBusiness","indCustomer","indScope","indNotes"])$(id).value="";$("indDate").value=today();$("indTarget").value=today();$("indDiscount").value="0";$("indInclusive").checked=false;setup();message("New blank document.")};
$("indCopy").onclick=()=>action(async()=>{if(dirty()||!active)throw Error("Save changes first.");const copiesIssuedInvoice=active.kind==="invoice"&&(active.status==="issued"||Boolean(active.trackerId));if(!confirm(copiesIssuedInvoice?"Create a separate draft with a new ID and a blank invoice number? This is not a correction. It will not change or void the original invoice or clear its outstanding balance.":"Create independent copy with a blank number?"))return;applyRecord(await deriveIndustryDocument(active,"copy",today()));await refresh();message(copiesIssuedInvoice?"Separate draft created. The original invoice and its outstanding balance are unchanged. Assign a new number.":"Independent industry copy created.")});
$("indConvert").onclick=()=>action(async()=>{if(dirty()||!active)throw Error("Save changes first.");if(!confirm("Create a linked draft with a blank number? No acceptance or payment is recorded."))return;applyRecord(await deriveIndustryDocument(active,$("indConvertTarget").value,today()));await refresh();message("Linked industry draft created.")});
$("indDelete").onclick=()=>action(async()=>{if(!active||!confirm("Delete this unlinked draft?"))return;await deleteDocument(active);manualSave.clear();active=null;logo.set(undefined);for(const id of ["indNumber","indBusiness","indCustomer","indScope","indNotes"])$(id).value="";$("indDiscount").value="0";$("indInclusive").checked=false;setup();await refresh();message("Industry draft deleted.")});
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

function rowsForCurrent(){
 const d={...industryRows(current),logo:logo.get()};if(active?.advancePayment&&supportsAdvancePayment(current.path)){
  const p=active.advancePayment;if(current.business.trim()!==p.business||current.customer.trim()!==p.customer||current.currency!==p.currency||current.date<p.date)throw Error("Deposit-linked parties, currency and earliest issue date cannot change.");
  const evidence=depositRows(active,current.totals.total);
  if(current.industry==="event-planner"){
   // Keep original charge total, explicit deposit, and remaining balance together.
   d.rows.push(evidence[1],evidence[2]);
   d.totals.push(["Confirmed deposit",evidence[0][1]],["Balance after deposit",evidence[4][1]]);
   if(Number(evidence[5][1].split(" ")[1])>0)d.totals.push(["Overpayment after deposit",evidence[5][1]]);
   d.notice=active.status==="draft"?"Draft. Deposit confirmed locally, not yet linked to the tracker. No money moves.":"Issued snapshot. Later tracker activity is not shown. No money moves.";
  }else{d.rows.push(...evidence);d.notice+=" Deposit applied once; balances shown here exclude later tracker transactions.";}
 }return d;
}
function updateDepositControls(){
 const visible=supportsAdvancePayment(route()?.path),p=active?.advancePayment;
 $("indDepositPanel").hidden=!visible;if(!visible)return;
 const key=active?.id||"";if($("indDepositPanel").dataset.key!==key){$("indDepositPanel").dataset.key=key;$("indDepositDate").value=today();$("indDepositAmount").value="";$("indDepositReference").value="";$("indDepositConfirmed").checked=false}
 const locked=busy||!active||active.status!=="draft"||dirty()||!!p;
 for(const id of ["indDepositDate","indDepositAmount","indDepositMethod","indDepositReference","indDepositConfirmed","indDepositSave"])$(id).disabled=locked;
 $("indDepositInfo").textContent=p?"Recorded payment "+p.id+" · "+p.currency+" "+p.amount+" · "+p.date+" · "+p.reference+(active.status==="issued"?" · linked at issuance":" · awaiting invoice issuance"):(route()?.industry==="event-planner"?"Save the event planner invoice draft first. Record only a deposit already received; vendor reimbursements belong in Charges. The deposit reduces the balance, not the invoice total.":"Save the contractor invoice draft first. Record only a real payment; it does not reduce the invoice total.");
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

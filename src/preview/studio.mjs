import {returning} from "./returning.mjs";
let extraTools;
import {mountQuoteReview} from "./quote-review.mjs";
import {parseFullBackup} from './core/freight-workspace-backup.mjs';
import {requireStableRowGeneration,openExistingCompatibleWorkspace,R51_INCOMPATIBLE_WORKSPACE,workspaceDatabase} from "./core/r51-storage-compat.mjs";
const stableLineMode=d=>d?.allocationMode==="stable-line-id-v1";
const differs=(a,b)=>a!==undefined&&b!==undefined&&a.allocationMode!==b.allocationMode&&(stableLineMode(a)||stableLineMode(b));
const switchMode=()=>Error("The shared quick draft uses a different line order rule. Restore it or save this draft separately. Nothing was replaced.");
import {detailFields,cleanDetails} from "./core/document-details.mjs";
import {stylesForDocument,isDocumentStyle,isAdvancedStyle} from "./core/invoice-styles.mjs";
import {mountCompanyBrands} from "./company-brand-ui.mjs";
import {mountPairedBackup} from "./paired-backup-ui.mjs";
import {eligibleOriginal,correctionContext,createCorrection,checkCorrection,correctionLimit} from "./core/correction-draft.mjs";
import {makeDocumentZip} from "./document-zip.mjs";
import {makePdf} from "./es-exports.mjs";
import {label as fileLabel} from "./core/document-language.mjs";
import {logoData,encodeCanvasLogo} from "./core/document-logo.mjs";
import {open as openWorkspace} from "./tracker-store.mjs";
import {workRows,workProjection,workStatusLabel,checkWorkInvoice} from "./core/work-workflow.mjs";
import {downloadStructured} from "./structured-export.mjs";
import {changeWork} from "./document-store.mjs";
import {quoteLocked,quoteState,quoteTargets,quoteUseSelection} from "./core/quote-lifecycle.mjs";
import {changeQuoteState} from "./document-store.mjs";
import {assertDocumentBackupSize} from "./core/document-backup.mjs";
import {createManualSaveGuard,tx as workspaceTx,listDocuments,saveDocument,deriveDocument,deleteDocument,issueDocument,exportDocumentBackup,readWorkspaceTheme,saveWorkspaceTheme,previewDocumentImport,importDocumentBackup,previousWorkspaceBackup,previousFreightWorkspaceBackup,restoreRevision} from "./document-store.mjs";
import {newDocument,cleanDocument,conversionTargets,canDiscardLinkedInvoiceDraft,assertLinkedQuoteIssue} from "./core/documents.mjs";
import {listLibrary,addParty,addCatalog,deleteEntry} from "./library-store.mjs";
import {saveIssued} from "./tracker-store.mjs";
import {invoice,dueDate} from "./core/calculations.mjs";
import {makeDocx,makeXlsx,formulaCompatible,makeFormulaXlsx} from "./es-exports.mjs";
const $=id=>document.getElementById(id), ids=["kind","currency","style","business","customer","number","issueDate","dueDate","discount","shipping","shippingRate","notes"];
// The same optional panel is mounted in the legacy and Stationer editors.
const detailPanel=document.createElement("details");detailPanel.className="wide document-details";
const detailSummary=document.createElement("summary");detailSummary.textContent="Addresses, contacts & purchase order (optional)";detailPanel.append(detailSummary);
const detailGrid=document.createElement("div");detailGrid.className="fields";
for(const [key,label,max] of detailFields){
 const wrapper=document.createElement("label"),input=document.createElement("input");
 wrapper.textContent=label;input.id=key;input.maxLength=max;input.autocomplete="off";wrapper.append(input);detailGrid.append(wrapper);
}
const detailHint=document.createElement("p");detailHint.className="tiny muted";detailHint.textContent="Saved with this document and its exports. The invoice tracker stores names and payment totals; save the full document in the library to retain these details.";detailPanel.append(detailGrid,detailHint);$("business").closest(".fields").append(detailPanel);
for(const [anchor,id] of [["pvBusiness","pvBusinessDetails"],["pvCustomer","pvCustomerDetails"],["pvNumber","pvPurchaseOrder"]]){
 const node=document.createElement("span");node.id=id;node.className="paper-party-detail";node.hidden=true;$(anchor).after(node);
}
ids.push(...detailFields.map(([key])=>key));
const clearPartyDetails=kind=>{for(const [key] of detailFields)if(key.startsWith(kind))$(key).value="";};
const today=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-")};
let logo,logoRevision=0,stableAllocationMode,fileLanguage;
let proposalSource = null;
let example=false,current=null,snapshot=null,activeDocument=null,documentBusy=false,autoSaving=false,autoTimer=null,quickBusy=false;
const manualSave=createManualSaveGuard();
let documents=[];
const knownDependent=record=>!!record&&!record.sourceDocumentId&&record.status==="draft"&&!quoteLocked(record)&&!record.advancePayment&&documents.some(d=>d.sourceDocumentId===record.id);
const knownWorkflowTarget=(record,target)=>!!record&&documents.some(d=>d.rootId===record.rootId&&d.kind===target);
function makeLibraryHint(buttonId,id){
 const button=$(buttonId),hint=document.createElement("p");
 hint.id=id;hint.className="tiny wide";hint.hidden=true;hint.setAttribute("role","status");
 button.setAttribute("aria-describedby",id);button.parentElement.after(hint);return hint;
}
const updateQuoteReview=mountQuoteReview($("documentInfo"),$("savedDocument"),$("openDocument"),openSavedById);
const deleteSourceHint=makeLibraryHint("deleteDocument","deleteSourceHint");
const conversionHint=makeLibraryHint("convertDocument","conversionAvailabilityHint");
const linkedIssueHint=makeLibraryHint("issue","linkedIssuePreflightHint");
// Saved records are immutable in this editor. Reference-keyed memoization avoids
// repeating quote calculations on keystrokes; the store still rechecks atomically.
const stableIssueNoticeCache=new WeakMap();
function knownStableIssueNotice(record,records){
 if(record?.kind!=="invoice"||record.status!=="draft"||!record.sourceDocumentId||record.workOrderId||record.advancePayment||record.priorProgressId)return "";
 const source=records.find(r=>r.id===record.sourceDocumentId);
 if(source?.kind!=="quote"||source.rootId!==record.rootId||!Number.isSafeInteger(record.sourceRevision)||!Number.isSafeInteger(source.revision)||source.revision<record.sourceRevision||quoteState(source)!=="accepted"||source.document?.allocationMode!=="stable-line-id-v1")return "";
 const fromCache=stableIssueNoticeCache.get(record);
 if(fromCache?.source===source)return fromCache.message;
 let message="";
 try{assertLinkedQuoteIssue(record,source)}catch(e){message="Saved draft: "+e.message+" Save the corrected draft before issuing.";}
 stableIssueNoticeCache.set(record,{source,message});
 return message;
}
function syncLinkedIssuePreflight(){
 const notice=knownStableIssueNotice(activeDocument,documents);
 if(notice)$("issue").disabled=true;
 setLibraryHint(linkedIssueHint,notice);
}
function setLibraryHint(hint,message){
 if(message)hint.hidden=false;
 if(hint.textContent!==message)hint.textContent=message;
 if(!message)hint.hidden=true;
}
const openWorkInvoice=document.createElement("button");
openWorkInvoice.type="button";openWorkInvoice.id="openWorkInvoice";openWorkInvoice.hidden=true;
openWorkInvoice.textContent="Open linked invoice";
$("workInvoice").after(openWorkInvoice);
const openWorkSource=document.createElement("button");
openWorkSource.type="button";openWorkSource.id="openWorkSource";openWorkSource.hidden=true;
$("openDocument").after(openWorkSource);
$("workStart").setAttribute("aria-describedby","workInfo");
const allocationMode="stable-line-id-v1";
const signature=d=>JSON.stringify(d);
const selectable=d=>d?.kind==="quote"&&!d.example&&!d.allocationMode&&Array.isArray(d.lines)&&d.lines.length>0&&d.lines.length<=1000;
function reviewFreshStableQuote(d,{fresh,generation,makeId,validate,snapshot}){
 if(fresh!==true||generation!==6||!selectable(d))throw Error("A fresh, unsaved quote and an explicitly verified version-6 workspace are required.");
 const original=validate(d);const candidate=validate({...d,allocationMode,lines:d.lines.map((line,i)=>({...line,id:"row-"+String(i).padStart(4,"0")+"-"+makeId()}))});
 const before=snapshot(original),after=snapshot(candidate);
 const used=["subtotal","tax","total","discount_allocations","line_discounts","line_net","line_tax","document_discount","shipping"];
 const differences=used.filter(k=>signature(before[k])!==signature(after[k]));
 return {source:signature(d),before,after,differences,candidate};
}
function selectFreshStableQuote(review,current,{fresh,generation,confirmed}){
 if(confirmed!==true)return null;
 if(fresh!==true||generation!==6||!selectable(current)||signature(current)!==review.source)throw Error("Draft or workspace changed. Review again. Nothing was saved.");
 return structuredClone(review.candidate);
}
let freshAllocationDraft=false, freshStableChosen=false, stableQuoteReview=null, allocationReviewBusy=false;
const stableOption=(label,id)=>{const button=document.createElement("button");button.type="button";button.textContent=label;button.id=id;return button;};
const stableRail=document.createElement("section"),stableHeading=document.createElement("h3"),stableNotice=document.createElement("p");
stableHeading.id="stableQuoteHeading";stableHeading.textContent="Stable quote line order";
stableRail.setAttribute("aria-labelledby",stableHeading.id);stableRail.hidden=true;
stableNotice.id="stableQuoteReviewStatus";stableNotice.setAttribute("role","status");stableNotice.setAttribute("aria-live","polite");
const stableReviewButton=stableOption("Review stable row allocation","stableQuoteReview");
const stableApplyButton=stableOption("Confirm for this unsaved quote","stableQuoteConfirm");
const stableCancelButton=stableOption("Cancel review","stableQuoteCancel");
const stableRowLabel=document.createElement("label"),stableRowChoice=document.createElement("select");
stableRowLabel.textContent="Choose a quote item to move";stableRowChoice.id="stableQuoteRows";stableRowLabel.append(stableRowChoice);
const stableMoveUp=stableOption("Move selected item up","stableQuoteMoveUp"),stableMoveDown=stableOption("Move selected item down","stableQuoteMoveDown");
const stableSetup=document.createElement("p"),stableSetupLink=document.createElement("a");
stableSetup.id="stableQuoteSetup";stableSetup.hidden=true;
stableSetupLink.id="stableQuoteSetupLink";stableSetupLink.href=new URL("./estimate/cleaning/#indLibrary",import.meta.url).href;stableSetupLink.textContent="Open storage setup in Cleaning Estimate";
stableSetup.append(stableSetupLink,". Open Saved industry documents. If linked quotes aren’t enabled yet, first open a saved Cleaning Estimate to enable them. Follow the recovery-backup checks before upgrading. Save any unfinished quote separately before leaving this page.");
stableRail.append(stableHeading,stableReviewButton,stableApplyButton,stableCancelButton,stableRowLabel,stableMoveUp,stableMoveDown,stableNotice,stableSetup);
$("items").after(stableRail);
const canReviewStableQuote=()=>freshAllocationDraft&&!activeDocument&&!example&&!stableAllocationMode&&$("kind").value==="quote";
const canMoveStableQuote=()=>!example&&stableAllocationMode==="stable-line-id-v1"&&$("kind").value==="quote"&&(!activeDocument||activeDocument.status==="draft"&&!quoteLocked(activeDocument)&&!activeDocument.workOrder&&!activeDocument.workOrderId);
const confirmedStableGeneration=async()=>{const db=await openExistingCompatibleWorkspace();try{return db.version}finally{db.close()}};
async function hasLegacyStableSetup(){
 try{
  const entries=await indexedDB.databases();
  if(!Array.isArray(entries)||entries.some(e=>!e||typeof e.name!=="string"))return false;
  const matches=entries.filter(e=>e.name===workspaceDatabase);
  return matches.length===0||matches.length===1&&matches[0].version===4;
 }catch{return false;}
}
stableSetupLink.onclick=event=>{
 if(!canReviewStableQuote()||allocationReviewBusy||documentBusy||!confirm("Leave this editor for storage setup? Unsaved quote edits on this page will be lost. Cancel to stay and save them first."))event.preventDefault();
};
const canCommitReview=()=>Boolean(stableQuoteReview&&stableQuoteReview.differences.length===0);
function refreshStableRail(){
 const canReview=canReviewStableQuote(),canMove=canMoveStableQuote(),weCanEdit=!documentBusy&&!allocationReviewBusy;
 if(stableQuoteReview&&(!canReview||signature(read())!==stableQuoteReview.source)){
  stableQuoteReview=null;stableNotice.textContent="Draft edited. Review again; nothing was saved.";
 }
 stableRail.hidden=!canReview&&!canMove;
 stableReviewButton.hidden=!canReview||!!stableQuoteReview;stableReviewButton.disabled=!weCanEdit;
 stableApplyButton.hidden=!canCommitReview();stableApplyButton.disabled=!weCanEdit;
 stableCancelButton.hidden=!stableQuoteReview;stableCancelButton.disabled=!weCanEdit;
 stableRowLabel.hidden=stableMoveUp.hidden=stableMoveDown.hidden=!canMove;
 if(canMove){
  const previous=stableRowChoice.value;const rows=read().lines;
  stableRowChoice.replaceChildren(...rows.map((r,i)=>new Option((i+1)+". "+(r.description.trim()||"Untitled item"),r.id)));
  if(rows.some(r=>r.id===previous))stableRowChoice.value=previous;
 }
 stableRowChoice.disabled=!canMove||!weCanEdit;
 stableMoveUp.disabled=!canMove||!weCanEdit||stableRowChoice.selectedIndex<=0;
 stableMoveDown.disabled=!canMove||!weCanEdit||stableRowChoice.selectedIndex<0||stableRowChoice.selectedIndex>=stableRowChoice.options.length-1;
}
stableRowChoice.onchange=refreshStableRail;
function moveStableRow(delta,button){
 if(!canMoveStableQuote()||documentBusy)return;
 const items=$("items"),i=stableRowChoice.selectedIndex,row=items.children[i],other=items.children[i+delta];
 if(!row||!other)return;
 if(delta<0)items.insertBefore(row,other);else items.insertBefore(other,row);
 render();if(button.disabled)stableRowChoice.focus({preventScroll:true});
 stableNotice.textContent="Quote item moved. Review the preview and save in Document Library.";
}
stableMoveUp.onclick=()=>moveStableRow(-1,stableMoveUp);
stableMoveDown.onclick=()=>moveStableRow(1,stableMoveDown);
stableReviewButton.onclick=async()=>{
 if(!canReviewStableQuote()||allocationReviewBusy||documentBusy)return;
 const base=read();allocationReviewBusy=true;stableSetup.hidden=true;refreshStableRail();let legacySetup=false;
 try{
  let gen;
  try{gen=await confirmedStableGeneration()}catch(e){if(e.message===R51_INCOMPATIBLE_WORKSPACE)legacySetup=await hasLegacyStableSetup();throw e}
  if(!canReviewStableQuote()||signature(read())!==signature(base))throw Error("Draft edited. Review again; nothing was saved.");
  legacySetup=gen===5;
  stableQuoteReview=reviewFreshStableQuote(base,{fresh:true,generation:gen,makeId:()=>crypto.randomUUID(),validate,snapshot:calc});
  const {before,after,differences}=stableQuoteReview;
  stableNotice.textContent="Total "+base.currency+" "+before.total+" → "+base.currency+" "+after.total+"; tax "+base.currency+" "+before.tax+" → "+base.currency+" "+after.tax+". "+(differences.length?"Amounts differ. This review cannot be applied.":"Line amounts match. Confirmation changes only this unsaved quote; use Document Library Save separately.");
 }catch(e){
  stableSetup.hidden=!legacySetup||!canReviewStableQuote()||signature(read())!==signature(base);
  stableNotice.textContent=stableSetup.hidden?e.message:"Stable row allocation is not enabled in this workspace. Nothing was upgraded or saved.";
 }
 finally{allocationReviewBusy=false;refreshStableRail();if(stableQuoteReview)(canCommitReview()?stableApplyButton:stableCancelButton).focus({preventScroll:true});else if(!stableSetup.hidden)stableSetupLink.focus({preventScroll:true});}
};
stableCancelButton.onclick=()=>{
 stableQuoteReview=null;stableNotice.textContent="Review canceled. The quote and saved workspace are unchanged.";refreshStableRail();stableReviewButton.focus({preventScroll:true});
};
stableApplyButton.onclick=async()=>{
 if(!canReviewStableQuote()||!canCommitReview()||allocationReviewBusy||documentBusy)return;
 const review=stableQuoteReview;allocationReviewBusy=true;refreshStableRail();
 try{
  const gen=await confirmedStableGeneration(),candidate=selectFreshStableQuote(review,read(),{fresh:canReviewStableQuote()&&!documentBusy,generation:gen,confirmed:true});
  const items=$("items").children;
  candidate.lines.forEach((row,i)=>{items[i].dataset.allocationLineId=row.id;});
  stableAllocationMode=candidate.allocationMode;freshStableChosen=true;stableQuoteReview=null;
  stableNotice.textContent="Stable allocation is on for this unsaved quote. Save through Document Library to keep it.";
 }catch(e){stableQuoteReview=null;stableNotice.textContent=e.message}
 finally{allocationReviewBusy=false;render();if(canMoveStableQuote())stableRowChoice.focus({preventScroll:true});else if(!stableReviewButton.hidden)stableReviewButton.focus({preventScroll:true});}
};
const status=s=>{delete $("status").dataset.initial;$("status").textContent=s}, precision=c=>c==="JPY"?0:c==="KWD"?3:2;
function field(label,key,value){const l=document.createElement("label");l.textContent=label;const i=document.createElement("input");i.dataset.key=key;if(key==="description")i.setAttribute("list","suggestions");i.value=value;i.maxLength=key==="description"?500:25;if(key!=="description")i.inputMode="decimal";l.append(i);return l}
function addLine(d={description:"",quantity:"1",price:"0",taxRate:"0"}){
 if($("items").children.length>=1000)return;const r=document.createElement("div");r.className="item";
 if(stableAllocationMode)r.dataset.allocationLineId=d.id??("row-"+crypto.randomUUID());
 for(const [label,k] of [["Description","description"],["Qty","quantity"],["Rate","price"],["Tax %","taxRate"]])r.append(field(label,k,d[k]));
 const label=document.createElement("label");label.textContent="Line discount type";const mode=document.createElement("select");mode.dataset.discountMode="1";for(const [v,t] of [["none","None"],["amount","Amount"],["percent","Percent"]])mode.append(new Option(t,v));mode.value=d.discountPercent!==undefined?"percent":d.lineDiscount!==undefined?"amount":"none";label.append(mode);r.append(label);
 const dl=document.createElement("label");dl.textContent="Line discount value";const value=document.createElement("input");value.dataset.discountValue="1";value.inputMode="decimal";value.maxLength=25;value.value=d.discountPercent??d.lineDiscount??"0";dl.append(value);r.append(dl);
 mode.onchange=()=>{value.value="0";render()};const b=document.createElement("button");b.type="button";b.textContent="×";b.setAttribute("aria-label","Remove line item");b.onclick=e=>{
  const restoreFocus=e.detail===0&&document.activeElement===b;
  const adjacent=r.nextElementSibling||r.previousElementSibling;
  const items=$("items");
  r.remove();if(!items.children.length)addLine();render();
  if(restoreFocus){
   const description=(adjacent||items.firstElementChild)?.querySelector('[data-key="description"]');
   if(description){
    description.focus({preventScroll:true});
    const area=description.getBoundingClientRect();
    if(area.top<0||area.bottom>innerHeight)description.scrollIntoView({block:"center",inline:"nearest"});
   }
  }
 };r.append(b);$("items").append(r)
}
function read(){return {...(fileLanguage?{language:fileLanguage}:{}),...(stableAllocationMode?{allocationMode:stableAllocationMode}:{}),...(logo?{logo}:{}),...Object.fromEntries(ids.map(id=>[id,$(id).value])),inclusive:$("inclusive").checked,example,lines:Array.from($("items").children,r=>{const l=Object.fromEntries(Array.from(r.querySelectorAll("input[data-key]"),i=>[i.dataset.key,i.value]));const mode=r.querySelector("[data-discount-mode]").value,value=r.querySelector("[data-discount-value]").value;if(stableAllocationMode)l.id=r.dataset.allocationLineId;if(mode==="amount")l.lineDiscount=value;else if(mode==="percent")l.discountPercent=value;return l})}}
function monetaryInputMessage(d,error){
 const decimal=/^(?:\d+\.?\d{0,6}|\.\d{1,6})$/;
 const fields=[];
 for(const [i,line] of d.lines.entries()){
  for(const [key,label,isPercent] of [["quantity","quantity",false],["price","unit price",false],["taxRate","tax rate",true],["lineDiscount","discount amount",false],["discountPercent","discount percentage",true]]){
   if(line[key]!==undefined)fields.push([line[key],"Line "+(i+1)+": "+label,isPercent]);
  }
 }
 fields.push([d.discount,"Document discount",false],[d.shipping,"Shipping",false],[d.shippingRate,"Shipping tax rate",true]);
 for(const [value,label,isPercent] of fields){
  if(!decimal.test(value))return label+" — enter a non-negative number with up to 6 decimal places.";
  if(isPercent&&Number(value)>100)return label+" — enter a percentage from 0 to 100.";
 }
 return error.message||"Check amounts and dates.";
}
function calc(d){cleanDetails(d);if(!["invoice","estimate","quote"].includes(d.kind)||!["USD","EUR","GBP","CAD","AUD","JPY","KWD"].includes(d.currency))throw Error("Invalid document type or currency.");dueDate({date:d.issueDate,net_days:0});dueDate({date:d.dueDate,net_days:0});if(d.dueDate<d.issueDate)throw Error("Due date / validity cannot precede issue date.");const dp=precision(d.currency);return invoice({lines:d.lines,discount:d.discount,shipping:d.shipping,shipping_rate:d.shippingRate,inclusive:d.inclusive,dp,details:true})}
// These elements are rendered only by the A7s desk. Keep its presentation
// aligned to the current form kind without changing the route or editor state.
const deskKinds={invoice:["Create an invoice","INV-001"],estimate:["Create an estimate","EST-001"],quote:["Create a quote","QUO-001"]};
function syncDeskKind(kind){
 const title=$("desk-kind-title"),labels=deskKinds[kind];if(!title||!labels)return;
 const [heading,hint]=labels,crumb=$("desk-kind-crumb"),link=$("desk-return-tool");
 if(title.textContent!==heading)title.textContent=heading;
 if(crumb.textContent!=="WORKSPACE / "+kind.toUpperCase())crumb.textContent="WORKSPACE / "+kind.toUpperCase();
 $("number").placeholder=hint;
 link.setAttribute("href","/"+kind+"-generator/");link.hidden=false;
 for(const item of document.querySelectorAll("[data-desk-kind]")){
  if(item.dataset.deskKind===kind)item.setAttribute("aria-current",item.pathname===location.pathname?"page":"true");
  else item.removeAttribute("aria-current");
 }
}
function syncStyleOptions(kind, requested=$("style").value){
 const menu=$("style"),choices=stylesForDocument(kind);
 if(menu.dataset.kind!==kind){
  menu.replaceChildren(...choices.map(({name,id})=>new Option(name,id)));
  menu.dataset.kind=kind;
 }
 menu.value=isDocumentStyle(kind,requested)?requested:"classic";
}
// The controls are English; the printable document retains its owner's file language.
function syncPaperLanguage(paper,d){
 const es=d.language==="es-US";
 paper.lang=es?"es-US":"en-US";
 const caption=paper.querySelector(".paperhead > div:first-child > p");
 if(caption)caption.textContent=es?"Facturar a":"Bill / quote to";
 const heads=["Description","Qty","Rate","Amount"];
 for(const [i,th] of [...paper.querySelectorAll("thead th")].entries())if(heads[i])th.textContent=es&&i===3?"Importe":fileLabel(d,heads[i]);
}
function render(){syncStyleOptions($("kind").value);const d=current=read(),img=$("pvLogo");syncDeskKind(d.kind);img.hidden=!logo;if(logo){const url="data:image/png;base64,"+logo;if(img.getAttribute("src")!==url)img.src=url}else img.removeAttribute("src");const paper=$("paper");paper.className="paper "+d.style;syncPaperLanguage(paper,d);
 if(d.kind==="invoice"&&isAdvancedStyle(d.style))paper.dataset.invoiceDesign=d.style;else delete paper.dataset.invoiceDesign;for(const [id,v] of [["pvKind",fileLabel(d,d.kind.toUpperCase())],["pvBusiness",d.business||"Your business"],["pvCustomer",d.customer||"Customer name"],["pvNumber",d.number],["pvDate",d.issueDate+" · "+d.dueDate],["pvNotes",d.notes],["dueLabel",d.kind==="invoice"?"Due date":"Valid until"]])$(id).textContent=v;for(const [id,v] of [["pvBusinessDetails",[d.businessAddress,d.businessContact].filter(Boolean).join("\n")],["pvCustomerDetails",[d.customerAddress,d.customerContact].filter(Boolean).join("\n")],["pvPurchaseOrder",d.purchaseOrderNumber?(d.language==="es-US"?"Orden de compra / referencia: ":"PO / ref: ")+d.purchaseOrderNumber:""]]){$(id).textContent=v;$(id).hidden=!v;}$("pvExample").hidden=!example;$("pvItems").replaceChildren();$("totals").replaceChildren();try{snapshot=calc(d);$("error").textContent="";d.lines.forEach((l,i)=>{const tr=document.createElement("tr");for(const v of [(l.description||"Item")+(l.discountPercent!==undefined||l.lineDiscount!==undefined?(d.language==="es-US"?" · descuento ":" · discount ")+(l.discountPercent!==undefined?l.discountPercent+"%":d.currency+" "+l.lineDiscount)+" ("+snapshot.line_discounts[i]+")":""),l.quantity,l.price,snapshot.gross[i]]){const td=document.createElement("td");td.textContent=v;tr.append(td)}$("pvItems").append(tr)});for(const [label,v] of [["Subtotal",snapshot.subtotal],["Line discounts",snapshot.line_discount_total],["Document discount",snapshot.document_discount],["Shipping",snapshot.shipping],[d.inclusive?"Tax included":"Tax",snapshot.tax],["Total",snapshot.total]]){const r=document.createElement("div"),dt=document.createElement("dt"),dd=document.createElement("dd");dt.textContent=fileLabel(d,label);dd.textContent=d.currency+" "+v;r.append(dt,dd);$("totals").append(r)}}catch(e){snapshot=null;$("error").textContent=monetaryInputMessage(d,e)}for(const id of ["print","pdf","docx","xlsx","documentZip"])$(id).disabled=!snapshot||example||!!activeDocument?.voidInfo;$("xlsxFormula").disabled=!snapshot||example||!!activeDocument?.voidInfo||!formulaCompatible(d);$("xlsxFormula").title=d.lines.some(l=>l.lineDiscount!==undefined||l.discountPercent!==undefined)?"Line discounts: use Excel snapshot. Editable formulas do not support this mode.":"Editable formulas with allocated document discount; numeric range limits apply.";$("issue").disabled=!snapshot||example||d.kind!=="invoice"||activeDocument?.status==="issued"||documentBusy;syncLinkedIssuePreflight();updateDocumentControls();extraTools?.check(d,snapshot);scheduleAutosave()}
function blank(){return {kind:"invoice",currency:"USD",style:"classic",business:"",customer:"",number:"",issueDate:today(),dueDate:dueDate({date:today(),net_days:30}),discount:"0",shipping:"0",shippingRate:"0",notes:"",inclusive:false,example:false,lines:[{description:"",quantity:"1",price:"0",taxRate:"0"}]}}
// Compare raw form values so invalid or partial inputs are protected too.
let formBaseline;
function formChanged(){
 return formBaseline!==undefined&&JSON.stringify(read())!==formBaseline;
}
function apply(d,fresh=false){fileLanguage=d.language;freshAllocationDraft=fresh;freshStableChosen=false;stableQuoteReview=null;stableNotice.textContent="";stableSetup.hidden=true;stableAllocationMode=d.allocationMode;manualSave.clear();logoRevision++;logo=d.logo;$("documentLogo").value="";$("logoStatus").textContent="";for(const id of ids)if(id!=="style")$(id).value=d[id]??"";detailPanel.open=detailFields.some(([key])=>d[key]);syncStyleOptions(d.kind,d.style);$("inclusive").checked=d.inclusive;example=d.example===true;$("sample").textContent=example?"Clear example":"Load example";$("items").replaceChildren();d.lines.forEach(addLine);render();formBaseline=JSON.stringify(read())}
function validate(d){return cleanDocument(d)}
async function store(mode,fn){const conn=await openWorkspace();try{return await new Promise((resolve,reject)=>{const tx=conn.transaction("workspace",mode),req=fn(tx.objectStore("workspace"));tx.oncomplete=()=>resolve(req.result);tx.onabort=()=>reject(tx.error||Error("Transaction aborted"));tx.onerror=()=>reject(tx.error||Error("Storage failed"))})}finally{conn.close()}}
const quickRaceMessage="The saved quick draft changed in another tab or was restored from backup. Your current form was not changed. To keep your edits separately, use Save in the document library. To reload the shared draft, use Restore.";
const sameQuickDraft=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
let seenQuickDraft=readQuickDraft();
function readQuickDraft(){return store("readonly",s=>s.get("current")).then(value=>({value}),error=>({error}))}
async function currentQuickBaseline(){
 const observation=await seenQuickDraft;
 if(observation.error){seenQuickDraft=readQuickDraft();throw observation.error}
 return observation.value;
}
function mutateQuickDraft(expected,value,archive=false){
 return workspaceTx(archive?["workspace","documents"]:["workspace"],"readwrite",(t,q,done)=>{
  const s=t.objectStore("workspace");
  q(s.get("current"),actual=>{
   if(!sameQuickDraft(actual,expected))throw Error(quickRaceMessage);
   if(differs(actual,value))throw switchMode();
   if(stableLineMode(actual)||stableLineMode(value))requireStableRowGeneration(t);
   // Archive and replace in one transaction. An aborted save must leave both stores untouched.
   if(archive)q(t.objectStore("documents").add(newDocument(actual,crypto.randomUUID())),()=>{});
   q(value===undefined?s.delete("current"):s.put(value,"current"),()=>done(value));
  });
 });
}
const quickChangeNotice="The quick draft changed elsewhere. Review the refreshed list before restoring. Your form is unchanged.";
const rememberQuickDraft=value=>{
 seenQuickDraft=Promise.resolve({value});
 const notice=$("libraryChange");
 if(notice?.textContent===quickChangeNotice)notice.textContent="";
 document.dispatchEvent(new Event("quick-slot-change"));
};
const quickFixedType=()=>["invoice","estimate","quote"].includes(document.body.dataset.preset);
const quickLabel=d=>["invoice","estimate","quote"].includes(d?.kind)?d.kind+(d.number?" "+d.number:""):"quick draft";
async function withQuickAction(label,fn){
 if(quickBusy)return;
 quickBusy=true;
 try{await fn()}catch(e){status(label+" failed: "+e.message)}finally{quickBusy=false}
}
function ready(){render();if($("issues")?.childElementCount)$("checks").open=true;if(!snapshot||example||activeDocument?.voidInfo)return false;if(!current.business.trim()||!current.customer.trim()||!current.number.trim()||current.lines.some(l=>!l.description.trim())){const alert=$("error");alert.textContent="Enter both parties, a document number and every line description.";alert.tabIndex=-1;alert.focus({preventScroll:true});alert.scrollIntoView({block:"center"});return false}
 const risks=extraTools?.check(current,snapshot)||[];
 if(risks.length&&!confirm(risks.join("\n")+"\n\nContinue with "+current.number+" anyway? Cancel to review the details.")){
  $("checks").open=true;
  $("checkCount").focus();
  return false;
 }
 return true
}
function download(bytes,type,ext){const url=URL.createObjectURL(new Blob([bytes],{type})),a=document.createElement("a");a.href=url;a.download=(current.number.replace(/[^a-zA-Z0-9_-]/g,"_").slice(0,60)||"document")+"."+ext;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1500);status("File generated locally. Check your downloads.")}
$("sample").onclick=()=>{if(activeDocument){status("Start a new document before loading an example.");return}if(example){if(!formChanged()||confirm("Clear the example and your edits?"))apply(blank());return}if((formChanged()||current.business||current.customer||current.notes||current.number||current.lines.some(l=>l.description))&&!confirm("Replace the current form with an example? The saved draft will not change."))return;apply({...blank(),example:true,style:"modern",business:"Northstar Services (example)",customer:"Example customer",number:"EXAMPLE-001",notes:"Illustrative example only.",lines:[{description:"Labor",quantity:"4",price:"80",taxRate:"0"},{description:"Materials",quantity:"1",price:"125",taxRate:"8"}]})};
$("add").onclick=()=>{addLine();render()};document.addEventListener("input",e=>{if(e.target.matches("input,textarea,select"))render()});document.addEventListener("change",e=>{if(e.target.matches("select,input[type=checkbox]"))render()});$("theme").onclick=async()=>{
 if(themeBusy||documentBusy)return;
 const previous=document.body.classList.contains("dark")?"dark":"light",next=previous==="dark"?"light":"dark";
 themeBusy=true;syncThemeButton();applyTheme(next);
 try{await saveWorkspaceTheme(next)}
 catch(e){status("Theme changed for this page only. The preference was not saved: "+e.message)}
 finally{themeBusy=false;syncThemeButton()}
};for(const [id,v] of [["editTab",false],["previewTab",true]])$(id).onclick=()=>{document.body.classList.toggle("show-preview",v);$("editTab").setAttribute("aria-pressed",String(!v));$("previewTab").setAttribute("aria-pressed",String(v))};
$("save").onclick=()=>withQuickAction("Save",async()=>{
 if(activeDocument||freshStableChosen)throw Error("Use Save in Document Library for this document.");
 const form=read(),d=validate(form);if(d.example)throw Error("Clear the example before saving.");
 await manualSave.run(async()=>{
  const expected=await currentQuickBaseline();
  if(differs(expected,d))throw switchMode();
  const archive=expected!==undefined&&["kind","number","customer","business"].some(k=>expected[k]!==d[k]);
  if(archive){
   // Ensure the warning names the current shared draft, not a stale tab's observation.
   if(!sameQuickDraft(await store("readonly",s=>s.get("current")),expected))throw Error(quickRaceMessage);
   if(!confirm("Replace the shared "+quickLabel(expected)+" with "+quickLabel(d)+"? The previous draft will be kept in the local document library. Cancel to keep editing."))return;
  }
  if(activeDocument||documentBusy||JSON.stringify(read())!==JSON.stringify(form))throw Error("The editor changed. Review it and save again.");
  const saved=await mutateQuickDraft(expected,d,archive);
  await noteSave(saved,"quick");
  formBaseline=JSON.stringify(form);
  rememberQuickDraft(saved);freshAllocationDraft=false;stableQuoteReview=null;refreshStableRail();status("Draft saved on this device.");return saved;
 });
});
function restoreQuickDraft(expected){return withQuickAction("Restore",async()=>{
 if(activeDocument)throw Error("Start a new document before restoring the quick draft.");
 const d=await store("readonly",s=>s.get("current"));
 if(expected!==undefined&&!sameQuickDraft(expected,d)){
  $("libraryChange").textContent=quickChangeNotice;
  document.dispatchEvent(new Event("quick-slot-change"));
  return;
 }
 if(!d){rememberQuickDraft(undefined);status("No saved draft.");return}
 const saved=validate(d),kind=$("kind").value;
 if(quickFixedType()&&saved.kind!==kind){status("Saved draft type: "+saved.kind+". Current document type: "+kind+". Open Quick Create or the "+saved.kind+" generator to restore it. The current form was not changed.");const target=$("status");target.tabIndex=-1;target.focus({preventScroll:true});target.scrollIntoView({block:"center"});return}
 const original=JSON.stringify(read());
 if(documentBusy||activeDocument)return;
 if(!confirm("Replace the current form with the saved "+quickLabel(saved)+"? Unsaved edits will be lost."))return;
 if(!sameQuickDraft(await store("readonly",s=>s.get("current")),d))throw Error(quickRaceMessage);
 if(documentBusy||activeDocument||original!==JSON.stringify(read()))throw Error("The editor changed during restore. Your edits were kept. Review the form and try again.");
 rememberQuickDraft(d);apply(saved);status("Draft restored.");if(location.hash==="#my-documents")$("business").focus();
})}
$("restore").onclick=()=>restoreQuickDraft();
// Keep the saved slot separate from the blank editor and from transient operation messages.
const quickPanel=document.createElement("section");
quickPanel.id="quickResume";quickPanel.className="panel";
quickPanel.setAttribute("aria-label","Saved quick draft");
quickPanel.hidden=true;
quickPanel.innerHTML='<p class="tiny" id="quickResumeLabel"></p><button type="button" id="resumeSaved">Restore draft</button> <button type="button" id="startBlank">New document</button> <button type="button" id="separateDraft">Save as separate document</button>';
const toolbar=$("status").closest(".desk-save-state");
if(toolbar)toolbar.parentElement.parentElement.after(quickPanel);
else $("business").closest(".panel").before(quickPanel);
$("separateDraft").title="Save the current form in the document library without changing the quick draft";
$("separateDraft").onclick=()=>{
 if(activeDocument||documentBusy||example)return status("Start a new blank document first.");
 $("saveDocument").click();
};
$("startBlank").onclick=()=>$("newDocument").click();
let resumeVersion=0;
async function refreshResume(){
 const request=++resumeVersion;
 const [{value,error},recent]=await Promise.all([readQuickDraft(),recentSaves().catch(()=>[])]);
 if(request!==resumeVersion)return;
 const stamp=recent.find(r=>r?.key==="quick")?.time;
 const other=value&&quickFixedType()&&value.kind!==$("kind").value;
 quickPanel.hidden=!value;
 if($("status").textContent==="No draft saved."||$("status").dataset.initial==="true"){
  $("status").dataset.initial="true";
  $("status").textContent=error?"Cannot check local drafts.":value?"A quick draft is saved on this device.":"No draft saved.";
 }
 if(!value)return;
 $("quickResumeLabel").textContent=["Saved "+quickLabel(value),value.customer,stamp?new Date(stamp).toLocaleString():null].filter(Boolean).join(" · ");
 $("resumeSaved").textContent=other?"Open "+value.kind+" editor":"Restore draft";
 $("resumeSaved").onclick=()=>{
  if(!other)return restoreQuickDraft(value);
  if(["invoice","estimate","quote"].includes(value.kind)&&confirm("Open the saved draft’s editor? Unsaved changes will be lost."))location.assign("/workspace/"+value.kind+"-generator/");
 };
}
document.addEventListener("quick-slot-change",refreshResume);
window.addEventListener("pageshow",refreshResume);
document.addEventListener("visibilitychange",()=>{if(!document.hidden)refreshResume()});
$("clear").onclick=()=>withQuickAction("Delete",async()=>{
 const expected=await currentQuickBaseline(),actual=await store("readonly",s=>s.get("current"));
 if(!sameQuickDraft(actual,expected))throw Error(quickRaceMessage);
 if(actual===undefined){status("No saved draft.");return}
 if(quickFixedType()&&["invoice","estimate","quote"].includes(actual?.kind)&&actual.kind!==$("kind").value)throw Error("The shared quick draft belongs to "+quickLabel(actual)+". Use Quick Create or its own generator to delete it. The current form was not changed.");
 if(!confirm("Delete the saved "+quickLabel(actual)+"? Current form stays open."))return;
 await mutateQuickDraft(expected,undefined);await noteSave(null,"quick");rememberQuickDraft(undefined);status("Saved draft deleted.");
});
$("docx").onclick=()=>{if(ready())try{download(makeDocx(current,snapshot),"application/vnd.openxmlformats-officedocument.wordprocessingml.document","docx")}catch(e){status("Export failed: "+e.message)}};
$("xlsx").onclick=()=>{if(ready())try{download(makeXlsx(current,snapshot),"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet","xlsx")}catch(e){status("Export failed: "+e.message)}};
$("xlsxFormula").onclick=()=>{if(ready())try{download(makeFormulaXlsx(current,snapshot),"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet","xlsx")}catch(e){status("Export failed: "+e.message)}};
async function readLogoPixels(doc){
 if(!doc.logo)return null;
 const {bytes,width,height}=logoData(doc.logo),img=await createImageBitmap(new Blob([bytes],{type:"image/png"}));
 try{const canvas=document.createElement("canvas");canvas.width=width;canvas.height=height;
 const ctx=canvas.getContext("2d");ctx.drawImage(img,0,0);return {width,height,rgba:ctx.getImageData(0,0,width,height).data}}finally{img.close()}
}
let collectingDownload=false;
async function downloadBundle(kind){
 if(collectingDownload||!ready())return;
 collectingDownload=true;
 try{
  const doc=current,amounts=snapshot,logoPixels=await readLogoPixels(doc);
  if(doc!==current)throw Error("The document changed. Export it again.");
  if(kind==="zip")download(makeDocumentZip(doc,amounts,{logoPixels}),"application/zip","zip");
  else download(makePdf(doc,amounts,{logoPixels}),"application/pdf","pdf");
 }catch(e){
  if(e?.code==="PDF_UNSUPPORTED_TEXT"){
   status(kind==="zip"?"No ZIP was downloaded because direct PDF cannot render some of this text. Download Word and Excel separately. Use Print / Save PDF for the PDF.":"No direct PDF was downloaded because it cannot render some of this text. Use Print / Save PDF for this document.");
   const fallback=$("print");
   fallback.title="In the print dialog, choose Save as PDF and check the preview for missing characters.";
   fallback.scrollIntoView({block:"center"});
   if(document.activeElement===$(kind==="zip"?"documentZip":"pdf")||document.activeElement===document.body)$("print").focus();
  }else status((kind==="zip"?"ZIP":"PDF")+" export failed: "+e.message);
 }
 finally{collectingDownload=false}
}
$("pdf").onclick=()=>downloadBundle("pdf");
$("documentZip").onclick=()=>downloadBundle("zip");
$("issue").onclick=async()=>{if(!ready()||current.kind!=="invoice"||$("issue").disabled)return;if(!confirm("Confirm that this invoice has actually been issued. This stores a local tracker record; it does not send the invoice."))return;const b=$("issue");b.disabled=true;try{if(activeDocument){documentBusy=true;render();activeDocument=await issueDocument(activeDocument,current,today());apply(activeDocument.document);try{await refreshDocuments()}catch(e){docMessage("Issued; library list refresh failed: "+e.message)}}else await saveIssued({...current,total:snapshot.total,confirmed:true},today());status("Issued invoice added to tracker.")}catch(e){status("Tracker save failed: "+e.message)}finally{documentBusy=false;render()}};
$("print").onclick=()=>{if(ready())window.print()};const initialKind=["invoice","estimate","quote"].includes(document.body.dataset.preset)?document.body.dataset.preset:"invoice";
const requestedStyle=new URLSearchParams(location.search).get("design");
refreshResume();
apply({...blank(),kind:initialKind,style:isDocumentStyle(initialKind,requestedStyle)?requestedStyle:"classic"},true);
let library=[];
const libStatus=v=>$("libraryStatus").textContent=v;
function fillLibrary(){for(const [id,kind] of [["savedBusiness","business"],["savedCustomer","customer"],["savedService","catalog"]]){const select=$(id),previous=select.value;select.replaceChildren(new Option("Choose an entry",""));for(const entry of library.filter(x=>x.kind===kind&&(kind!=="catalog"||x.currency===$("currency").value))){select.append(new Option(kind==="catalog"?entry.description+" · "+entry.currency+" "+entry.price:entry.name,entry.key))}if([...select.options].some(x=>x.value===previous))select.value=previous}}
async function refreshLibrary(){library=await listLibrary();fillLibrary()}
async function libraryAction(fn){try{if(example)throw Error("Clear example mode before editing saved details.");await fn();await refreshLibrary();libStatus("Local library updated.")}catch(e){libStatus(e.name==="ConstraintError"?"Entry already exists. Remove it first to change saved values.":e.message)}}
function selectedEntry(id){const e=library.find(x=>x.key===$(id).value);if(!e)throw Error("Select a saved entry first.");return e}
for(const [kind,label] of [["business","Business"],["customer","Customer"]]){
 $("save"+label).onclick=()=>libraryAction(()=>addParty(kind,$(kind).value));
 $("use"+label).onclick=()=>{
  try{
   if(example)throw Error("Clear example mode first.");
   const entry=selectedEntry("saved"+label);
   const switchedParty=$(kind).value.trim().normalize("NFKC").toLowerCase()!==entry.name.normalize("NFKC").toLowerCase();
   const switchedBusiness=kind==="business"&&switchedParty;
   if(switchedParty)clearPartyDetails(kind);
   const removedLogo=switchedBusiness&&Boolean(logo);
   if(switchedBusiness){
    // A company shortcut stores a name only. Do not attach the old logo to a different business.
    logoRevision++;logo=undefined;$("documentLogo").value="";
    $("logoStatus").textContent=removedLogo?"Logo removed when switching businesses.":"";
   }
   $(kind).value=entry.name;render();
   libStatus("Saved "+kind+" applied."+(switchedParty?" Previous contact details cleared.":"")+(removedLogo?" The previous business logo was removed.":""));
  }catch(e){libStatus(e.message)}
 };
 $("delete"+label).onclick=()=>libraryAction(async()=>{const e=selectedEntry("saved"+label);if(!confirm("Remove this saved shortcut? Existing documents stay unchanged."))return;await deleteEntry(e.key)});
}
$("saveService").onclick=()=>libraryAction(()=>addCatalog(read().lines[0],$("currency").value));
$("useService").onclick=()=>{try{if(example)throw Error("Clear example mode first.");const e=selectedEntry("savedService");if(e.currency!==$("currency").value)throw Error("Currency mismatch");if($("items").children.length>=1000)throw Error("Line limit reached.");addLine({description:e.description,quantity:"1",price:e.price,taxRate:e.taxRate});render();libStatus("Saved service added.")}catch(e){libStatus(e.message)}};
$("deleteService").onclick=()=>libraryAction(async()=>{const e=selectedEntry("savedService");if(!confirm("Remove this saved service? Existing documents stay unchanged."))return;await deleteEntry(e.key)});
$("currency").addEventListener("change",fillLibrary);$("libraryPanel").addEventListener("toggle",()=>{if($("libraryPanel").open)refreshLibrary().catch(e=>libStatus(e.message))});


function docDirty(){try{return !!activeDocument&&JSON.stringify(cleanDocument(read()))!==JSON.stringify(activeDocument.document)}catch{return true}}
// Review text is not saved with the invoice. A download request does not prove a file was kept.
function hasProposedNoteEdits(){
 return Boolean(proposalSource && $("suggestedNote") && $("suggestedNote").value !== proposalSource.document.notes);
}
function proposedNoteWarning(){
 return hasProposedNoteEdits() ? " Your proposed note is separate from this invoice. Download it before leaving if you need it." : "";
}
function updateNoteProposal(){
 if(!$("noteProposal"))return; // Older cached markup has no correction controls.
 const source=eligibleOriginal(activeDocument)?activeDocument:null;
 $("noteProposal").hidden=!source;
 if(source!==proposalSource){
  proposalSource=source;
  $("noteProposal").open=false;
  $("noteOrigin").textContent=source?"Original: "+source.document.number+" · Revision "+source.revision:"";
  $("suggestedNote").value=source?.document.notes??"";
  $("openNote").value="";
  $("noteFeedback").textContent="";
 }
 for(const id of ["suggestedNote","downloadNote","openNote"])$(id).disabled=!source||documentBusy;
}
function updateDocumentControls(){
 const issued=activeDocument?.status==="issued"||quoteLocked(activeDocument),dirty=docDirty(),locked=issued||(documentBusy&&!autoSaving);
 $("documentLogo").disabled=locked||example||!!activeDocument?.workOrderId;$("clearLogo").disabled=$("documentLogo").disabled||!logo;
 $("kind").disabled=!!activeDocument||documentBusy||freshStableChosen;
 for(const id of ids.filter(x=>x!=="kind"))$(id).disabled=locked||!!activeDocument?.workOrderId&&!["number","issueDate","dueDate","style"].includes(id);
 $("inclusive").disabled=locked||!!activeDocument?.workOrderId;$("add").disabled=locked||!!activeDocument?.workOrderId;
 for(const e of $("items").querySelectorAll("input,button,select"))e.disabled=locked||!!activeDocument?.workOrderId||e.hasAttribute("data-discount-value")&&e.parentElement.parentElement.querySelector("[data-discount-mode]").value==="none";
 $("sample").disabled=!!activeDocument||documentBusy||freshStableChosen;$("save").disabled=!!activeDocument||documentBusy||freshStableChosen;$("restore").disabled=!!activeDocument||documentBusy||freshStableChosen;
 $("newDocument").disabled=documentBusy;$("openDocument").disabled=documentBusy;$("savedDocument").disabled=documentBusy;
 $("exportDocumentBackup").disabled=documentBusy;$("importDocumentBackup").disabled=documentBusy;$("downloadPreImport").disabled=documentBusy;$("downloadFreightRecovery").disabled=documentBusy;
 $("saveDocument").disabled=example||issued||documentBusy;
 openWorkSource.hidden=!activeDocument?.workOrderId;
 openWorkSource.disabled=documentBusy||dirty;
 openWorkSource.textContent=dirty?"Save before opening work order":"Open source quote and work order";
 $("copyDocument").disabled=!activeDocument||dirty||documentBusy;
 const canDiscard=canDiscardLinkedInvoiceDraft(activeDocument),sourceBlocked=knownDependent(activeDocument);
 $("deleteDocument").disabled=!activeDocument||issued||documentBusy||!!activeDocument?.advancePayment||sourceBlocked||!!activeDocument?.sourceDocumentId&&!canDiscard;
 $("deleteDocument").textContent=sourceBlocked?"Delete source draft":activeDocument?.sourceDocumentId?"Discard linked invoice draft":"Delete unlinked draft";
 setLibraryHint(deleteSourceHint,sourceBlocked?"This draft is the source of a linked document and cannot be deleted.":"");
 const targets=activeDocument&&!activeDocument.workOrder&&(!quoteLocked(activeDocument)||quoteState(activeDocument)==="accepted")?conversionTargets(activeDocument.kind):[];
 $("convertTarget").disabled=!targets.length||dirty||documentBusy;
 if($("convertTarget").dataset.kind!==targets.join(",")){
  $("convertTarget").replaceChildren(...targets.map(t=>new Option(t[0].toUpperCase()+t.slice(1),t)));
  $("convertTarget").dataset.kind=targets.join(",");
 }
 const chosenTarget=$("convertTarget").value,targetAlreadyExists=targets.includes(chosenTarget)&&knownWorkflowTarget(activeDocument,chosenTarget);
 $("convertDocument").disabled=!targets.length||dirty||documentBusy||targetAlreadyExists;
 setLibraryHint(conversionHint,targetAlreadyExists?(chosenTarget==="invoice"?"An ":"A ")+chosenTarget+" already exists for this workflow. Open the saved document instead.":"");
 $("documentInfo").textContent=activeDocument?(quoteLocked(activeDocument)?("Quote · "+quoteState(activeDocument)+" · Read-only"):activeDocument.voidInfo?"Void · Read-only · "+activeDocument.voidInfo.reason:activeDocument.status==="issued"?"Issued · Read-only":("Draft · Revision "+activeDocument.revision+(dirty?" · Unsaved changes":"")))+(activeDocument.sourceDocumentId?" · Converted from saved document":""):"No saved document open";
 for(const id of ["useBusiness","useCustomer","useService"])$(id).disabled=locked||!!activeDocument?.workOrderId;
 $("autoSave").disabled=!activeDocument||issued||documentBusy;
 if(issued&&$("autoSave").checked){$("autoSave").checked=false;$("autoSaveStatus").textContent="Automatic saving is off for issued documents."}
 updateQuoteReview(activeDocument,documents,dirty);
 updateNoteProposal();
 updateHistory(dirty);updateQuoteControls();updateWorkControls();refreshStableRail();
}
let refreshIndex,libraryRead=0;
async function refreshDocuments({passive=false}={}){
 const version=++libraryRead;
 const rows=await listDocuments();
 if(passive&&(version!==libraryRead||documentBusy))return;
 documents=rows.filter(r=>!r.industryInput);
 const select=$("savedDocument"),previous=passive?select.value:(activeDocument?.id||select.value);
 const notice=$("libraryChange");
 if(notice){
  const current=activeDocument&&documents.find(r=>r.id===activeDocument.id);
  notice.textContent=!activeDocument||current?.revision===activeDocument.revision?"":current?
   "This saved document changed elsewhere. Your form is unchanged. Reopen the document to see the saved version.":
   "This document is no longer in the library. Your form is unchanged. Keep a copy of your edits before leaving.";
 }

 select.replaceChildren(new Option("Choose a saved document",""));
 for(const r of documents)select.append(new Option(r.kind+" · "+(r.document.number||"Unnumbered")+" · "+(r.document.customer||"No customer")+" · "+savedStatus(r),r.id));
 if(documents.some(r=>r.id===previous))select.value=previous;
 refreshIndex?.(rows);
 if(passive)updateDocumentControls();
}
function openDocument(r){if($("libraryChange"))$("libraryChange").textContent="";if(activeDocument?.id!==r.id){$("autoSave").checked=false;$("autoSaveStatus").textContent="Automatic saving is off."}activeDocument=r;apply(r.document);$("savedDocument").value=r.id}
const docMessage=v=>$("documentStatus").textContent=v;
let themeBusy=true;
function syncThemeButton(){$("theme").disabled=themeBusy||documentBusy}
function applyTheme(theme){const dark=theme==="dark";document.body.classList.toggle("dark",dark);$("theme").setAttribute("aria-pressed",String(dark))}
syncThemeButton();
readWorkspaceTheme().then(applyTheme,e=>status("Theme preference was unavailable: "+e.message)).finally(()=>{themeBusy=false;syncThemeButton()});
async function documentAction(fn,feedback=docMessage){if(documentBusy)return;documentBusy=true;syncThemeButton();feedback("");render();try{return await fn()}catch(e){feedback(e.message)}finally{documentBusy=false;syncThemeButton();render()}}
$("documentPanel").addEventListener("toggle",()=>{if($("documentPanel").open)documentAction(refreshDocuments)});
$("saveDocument").onclick=()=>documentAction(async()=>{
 const saved=await manualSave.run(()=>saveDocument(read(),activeDocument));
 openDocument(saved);extraTools?.queue();
 try{await refreshDocuments()}catch{docMessage("Document saved on this device, but the library list could not refresh.");return}
 docMessage("Document saved on this device.");status("Document saved in the local library.");
});
function openSavedById(id){return documentAction(async()=>{if(!confirm("Replace the current editor contents? Unsaved changes will be lost."+proposedNoteWarning()))return;await refreshDocuments();const r=documents.find(x=>x.id===id);if(!r)throw Error("Choose a saved document.");openDocument(r);docMessage("Saved document opened.");return true});}
$("openDocument").onclick=()=>openSavedById($("savedDocument").value);
$("newDocument").onclick=()=>{if(!confirm("Start a new document? Unsaved changes will be lost."+proposedNoteWarning()))return;if($("libraryChange"))$("libraryChange").textContent="";activeDocument=null;$("autoSave").checked=false;$("autoSaveStatus").textContent="Automatic saving is off.";apply({...blank(),kind:["invoice","estimate","quote"].includes(document.body.dataset.preset)?document.body.dataset.preset:"invoice"},true);docMessage("New unsaved document.")};
$("copyDocument").onclick=()=>documentAction(async()=>{if(!activeDocument||docDirty())throw Error("Save or reopen the document first.");const copiesIssuedInvoice=activeDocument.kind==="invoice"&&(activeDocument.status==="issued"||Boolean(activeDocument.trackerId));if(!confirm(copiesIssuedInvoice?"Create a separate draft with a new ID and a blank invoice number? This is not a correction. It will not change or void the original invoice or clear its outstanding balance."+($("suggestedNote")&&proposalSource&&$("suggestedNote").value!==proposalSource.document.notes?" Any proposed note will be left out. Download it before switching.":""):"Create an independent copy with a new ID and blank number? This is not a linked conversion."))return;const r=await deriveDocument(activeDocument,"copy",today());await refreshDocuments();openDocument(r);docMessage(copiesIssuedInvoice?"Separate draft created. The original invoice and its outstanding balance are unchanged. Assign a new number.":"Independent copy created. Assign a new number.")});
$("convertDocument").onclick=()=>{if($("convertDocument").disabled||knownWorkflowTarget(activeDocument,$("convertTarget").value))return;return documentAction(async()=>{if(!activeDocument||docDirty())throw Error("Save changes before converting.");const source=activeDocument,kind=$("convertTarget").value,selection=quoteUseSelection(source,"direct-invoice","Create a linked "+kind+" draft? The source stays unchanged; no payment or acceptance is recorded.",confirm,today);if(!selection)return;const r=await deriveDocument(source,kind,selection.asOf,selection.review);await refreshDocuments();openDocument(r);docMessage("Linked "+kind+" created. Assign a new number and check dates.")})};
$("deleteDocument").onclick=()=>{if($("deleteDocument").disabled||knownDependent(activeDocument))return;return documentAction(async()=>{if(!activeDocument||!confirm(activeDocument.sourceDocumentId?"Permanently discard this linked invoice draft and any unsaved edits? The original source stays saved; no issued invoice or payment is removed.":"Delete this unlinked saved draft?"))return;await deleteDocument(activeDocument);activeDocument=null;$("autoSave").checked=false;$("autoSaveStatus").textContent="Automatic saving is off.";apply(blank());await refreshDocuments();docMessage("Saved document deleted.")})};

function showNoteFeedback(text){
 const message=$("noteFeedback");message.textContent=text;
 if(text){message.focus({preventScroll:true});message.scrollIntoView({block:"center"})}
}
async function currentProposalContext(){
 const opened=activeDocument;
 if(!eligibleOriginal(opened))throw Error("Open a saved issued invoice first.");
 const [source,ledger]=await workspaceTx(["documents","invoices"],"readonly",(t,q,done)=>{
  q(t.objectStore("documents").get(opened.id),s=>q(t.objectStore("invoices").get(opened.trackerId),l=>done([s,l])));
 });
 return correctionContext(opened,source,ledger,today());
}
if($("noteProposal")){
$("suggestedNote").oninput=()=>showNoteFeedback("");
$("downloadNote").onclick=()=>documentAction(async()=>{
 const draft=createCorrection(await currentProposalContext(),$("suggestedNote").value);
 downloadWorkspaceBackup(JSON.stringify(draft),"invoice-note-draft.json");
 showNoteFeedback("Download requested. Keep the draft with the original invoice backup. No invoice was issued or changed.");
},showNoteFeedback);
$("openNote").onchange=()=>{
 const file=$("openNote").files[0];$("openNote").value="";
 if(!file)return;
 documentAction(async()=>{
  if(file.size>correctionLimit)throw Error("Note drafts cannot exceed 40 KiB.");
  const raw=await file.text(),ctx=await currentProposalContext(),checked=checkCorrection(ctx,raw);
  const current=$("suggestedNote").value;
  if(current!==ctx.originalNote&&current!==checked.note&&!confirm("Replace the proposed note in this view? Download your current draft first if you need it.")){
   showNoteFeedback("Canceled. Your proposed note is unchanged.");return;
  }
  $("suggestedNote").value=checked.note;
  showNoteFeedback((checked.ledgerChanged?"Tracker activity differs from this draft. Review the tracker. ":"")+"Matched the original invoice. Review the proposed note; the file is not a signature. Nothing was applied.");
 },showNoteFeedback);
};
}
// Document library exports and the locally saved pre-import snapshot share this canonical header.
function linkedCleaningQuoteBackup(raw){return raw.startsWith('{"type":"bds-document-library","schemaVersion":5,')}
function downloadWorkspaceBackup(raw,filename){
 const blob=new Blob([raw],{type:"application/json"}),url=URL.createObjectURL(blob),a=document.createElement("a");
 a.href=url;a.download=filename;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1500);
 return (raw.startsWith('{"type":"bds-workspace-with-schedules"')?" Includes recurring schedules. Restore with a schedule-aware workspace.":"")+(raw.startsWith('{"type":"bds-workspace-with-freight"')?" Includes freight drafts and history. Older versions of the workspace cannot restore this combined file.":"")+(linkedCleaningQuoteBackup(raw)?" This version 5 file needs a workspace with linked cleaning quotes enabled. Keep your earlier backups.":"")+(blob.size>10*1024*1024?" This file needs a BDS version that supports workspace backups larger than 10 MiB. Keep any earlier backups.":"");
}
$("exportDocumentBackup").onclick=()=>documentAction(async()=>{
 const raw=await exportDocumentBackup(today()),parsed=parseFullBackup(raw,today());
 $("backupHealth").open=true;
 const compatibility=downloadWorkspaceBackup(raw,"document-library-backup.json");
 $("verification").textContent="Download requested. Select the saved JSON above to verify it before clearing any data.";
 extraTools.queue();
 docMessage("Download requested. Select the saved JSON under Last verified backup. Contents: "+(parsed.freight.length?parsed.freight.length+" freight drafts with history, ":"")+parsed.documents.length+" documents, "+parsed.invoices.length+" tracker invoices, "+parsed.operations.length+" operations, "+parsed.library.length+" shortcuts, "+(parsed.quickDraft?"one quick draft":"no quick draft")+(parsed.settings?", and the saved "+parsed.settings.theme+" theme (version "+String(JSON.parse(raw).payload?.business.schemaVersion??JSON.parse(raw).schemaVersion)+")":"")+". Store it securely."+compatibility+(parsed.detached?" Some tracker invoices have no saved source document.":""));
});
$("downloadFreightRecovery").onclick=()=>documentAction(async()=>{const raw=await previousFreightWorkspaceBackup();if(!raw)throw Error("No last freight-inclusive pre-import snapshot is saved yet.");downloadWorkspaceBackup(raw,"workspace-before-freight-import.json");docMessage("Last freight-inclusive pre-import snapshot exported. An older client may have made a newer, financial-only snapshot. Keep this file securely.");});
$("downloadPreImport").onclick=()=>documentAction(async()=>{const raw=await previousWorkspaceBackup();if(!raw)throw Error("No pre-import recovery snapshot saved.");const compatibility=downloadWorkspaceBackup(raw,"workspace-before-last-import.json");docMessage("Pre-import recovery snapshot exported. It is not encrypted."+compatibility);});
function restoreStorageError(error){
 if(error?.name==="QuotaExceededError")return Error("This browser is out of local workspace storage. The backup was not imported; saved records and the previous recovery copy are unchanged. Keep the backup, make space, then retry.");
 if(["SecurityError","NotAllowedError"].includes(error?.name))return Error("This browser blocks local workspace storage. Nothing was imported. Keep the backup and allow site storage in this browser before retrying.");
 return error;
}
function backupImportMessage(text){
 const target=$("backupImportStatus");target.hidden=!text;target.textContent=text;
 if(text&&$("documentPanel").open&&[document.body,$("importDocumentBackup"),target].includes(document.activeElement)){
  target.focus({preventScroll:true});target.scrollIntoView({block:"center"});
 }
}
function describeReadOrPreviewError(error){
 if(error instanceof SyntaxError)return Error("This backup could not be read as JSON. No saved data changed. Choose an intact library backup exported by Invoice Builder Kit.");
 if(error?.message==="Unsupported document backup format or record count")return Error("This is not a supported library backup. Choose an Invoice Builder Kit library JSON within the record limit (versions 1 through 4, or version 5 after enabling linked cleaning quotes). No saved data changed.");
 return restoreStorageError(error);
}
$("importDocumentBackup").onclick=()=>$("documentBackupFile").click();
$("documentBackupFile").onchange=()=>{
 const file=$("documentBackupFile").files[0];$("documentBackupFile").value="";if(!file)return;
 documentAction(async()=>{
  assertDocumentBackupSize(file.size);
  let review;
  {
   let raw;try{raw=await file.text()}catch{throw Error("This backup file could not be opened. No saved data changed. Choose the file again or try a saved copy.")}
   try{review=await previewDocumentImport(raw,today())}catch(e){throw describeReadOrPreviewError(e)}
  }
  if(!review.freight&&!review.documents&&!review.invoices&&!review.operations&&!review.library&&!review.quickDraft&&!review.theme)throw Error("Backup is empty.");
  const quoteHistoryNotice=review.earlierIssuedQuoteLinks?"\n\nQuote history: "+review.earlierIssuedQuoteLinks+(review.earlierIssuedQuoteLinks===1?" invoice record links":" invoice records link")+" to earlier issued quote versions rather than their later accepted versions. This can happen in older backups. Import keeps the original links, amounts, and payments.\n\n":" ";
  if(!confirm("Import "+(review.schedules?review.schedules+" recurring schedules, ":"")+(review.freight?review.freight+" freight drafts with history, ":"")+review.documents+" saved documents and "+review.invoices+" tracker invoices and "+review.operations+" operations, "+review.library+" shortcuts, "+(review.quickDraft?"one quick draft":"no quick draft")+(review.theme?", and the "+review.theme+" theme":"")+"?"+quoteHistoryNotice+"Conflict preflight passed. If the saved workspace changes before import, review the file again. Existing data and unsaved editor contents are not overwritten. The previous recovery snapshot will be replaced by a snapshot of the current saved workspace."+(review.detached?" "+review.detached+" tracker invoices have no source document in this backup.":""))){backupImportMessage("Import canceled. No saved data changed.");return;}
  let result;try{result=await importDocumentBackup(review,today())}catch(e){throw restoreStorageError(e)}
  if(result.theme)applyTheme(result.theme);
  extraTools?.queue();try{await refreshDocuments();await refreshLibrary()}catch(e){backupImportMessage("Backup imported; list refresh failed: "+e.message);return}
  backupImportMessage("Backup imported: "+(result.schedules?result.schedules+" recurring schedules, ":"")+(result.freight?result.freight+" freight drafts with history, ":"")+result.documents+" documents, "+result.invoices+" tracker invoices, "+result.operations+" operations, "+result.library+" shortcuts, "+(result.quickDraft?"one quick draft":"no quick draft")+". Pre-import snapshot saved locally.");
 },backupImportMessage);
};

function updateHistory(dirty){
 const select=$("historyVersion"),history=activeDocument?.history||[];
 const key=activeDocument?activeDocument.id+":"+activeDocument.revision:"none";
 if(select.dataset.key!==key){
  select.dataset.key=key;select.replaceChildren(new Option("Choose a previous revision",""));
  for(const v of [...history].reverse())select.append(new Option("Revision "+v.revision+" · "+(v.document.number||"Unnumbered"),String(v.revision)));
  showHistory();
 }
 select.disabled=!history.length||documentBusy;
 $("restoreRevision").disabled=!activeDocument||activeDocument.status!=="draft"||quoteLocked(activeDocument)||!!activeDocument.workOrderId||dirty||documentBusy||select.value==="";
}
function showHistory(){
 const selected=$("historyVersion").value;
 const h=selected===""?null:(activeDocument?.history||[]).find(x=>String(x.revision)===selected);
 $("historySummary").textContent=h?("Revision "+h.revision+" · "+(h.document.customer||"No customer")+" · "+h.document.currency+" "+calc(h.document).total+" · "+h.document.lines.length+" line(s) · "+h.document.issueDate+(h.document.notes?" · Notes: "+h.document.notes.slice(0,120):"")):"No historical version selected.";
}
$("historyVersion").onchange=()=>{showHistory();updateHistory(docDirty())};
$("restoreRevision").onclick=async event=>{
 const button=event.currentTarget,keyboard=event.detail===0&&document.activeElement===button;
 let restored=false;
 await documentAction(async()=>{
  if(!activeDocument||docDirty()||$("historyVersion").value==="")throw Error("Save or discard current edits and choose a previous revision.");
  const revision=Number($("historyVersion").value);
  if(!confirm("Restore the contents of revision "+revision+" as a new revision? The document identity and source links stay unchanged."))return;
  const r=await restoreRevision(activeDocument,revision);openDocument(r);restored=true;await refreshDocuments();
  docMessage("Historical version restored as revision "+r.revision+".");
 });
 // The busy state disables the activated button. Recover only lost keyboard focus.
 if(keyboard&&$("documentPanel").open&&[document.body,button].includes(document.activeElement)){
  const target=restored||button.disabled?$("historyVersion"):button;
  if(!target.disabled){
   target.focus({preventScroll:true});
   const {top,bottom}=target.getBoundingClientRect();
   if(top<0||bottom>innerHeight)target.scrollIntoView({block:"nearest",inline:"nearest"});
  }
 }
};
let transientAutoNotice=false;
function scheduleAutosave(){
 clearTimeout(autoTimer);autoTimer=null;
 if(!$("autoSave").checked||!activeDocument||activeDocument.status!=="draft"||quoteLocked(activeDocument)||example||documentBusy)return;
 if(!docDirty()){
  if(transientAutoNotice)$("autoSaveStatus").textContent="Automatic saving enabled for this open draft.";
  transientAutoNotice=false;
  return;
 }
 transientAutoNotice=true;
 if(!snapshot){$("autoSaveStatus").textContent="Automatic save paused: correct invalid fields. Changes are not saved.";return}
 $("autoSaveStatus").textContent="Unsaved changes; automatic save pending.";
 autoTimer=setTimeout(runAutosave,2000);
}
async function runAutosave(){
 autoTimer=null;
 if(documentBusy||!$("autoSave").checked||!activeDocument||activeDocument.status!=="draft"||quoteLocked(activeDocument)||!docDirty())return;
 let input;
 try{input=cleanDocument(read())}catch(e){$("autoSaveStatus").textContent="Automatic save paused: "+e.message;return}
 transientAutoNotice=false;
 const before=activeDocument;documentBusy=true;autoSaving=true;render();
 $("autoSaveStatus").textContent="Saving locally...";
 try{
  const r=await saveDocument(input,before);
  activeDocument=r;extraTools?.queue();
  try{await refreshDocuments()}catch(e){/* saved snapshot is still authoritative */}
  $("autoSaveStatus").textContent="Automatically saved revision "+r.revision+".";
 }catch(e){
  $("autoSave").checked=false;
  $("autoSaveStatus").textContent="Automatic save stopped: "+e.message+" Your current edits are still in the editor.";
 }finally{autoSaving=false;documentBusy=false;render()}
}
$("autoSave").addEventListener("change",()=>{
 $("autoSaveStatus").textContent=$("autoSave").checked?"Automatic saving enabled for this open draft.":"Automatic saving is off.";
 scheduleAutosave();
});
window.addEventListener("beforeunload",e=>{
 // Request a warning for unsaved forms even when automatic saving is off.
 if(manualSave.active||hasProposedNoteEdits()||autoSaving||(activeDocument?docDirty():formChanged())){e.preventDefault();e.returnValue=""}
});

function updateQuoteControls(){
 const r=activeDocument,visible=r?.kind==="quote",targets=quoteTargets(r,today()),s=$("docQuoteTarget"),key=targets.join(",");
 $("docQuotePanel").hidden=!visible;
 if(s.dataset.key!==key){s.dataset.key=key;s.replaceChildren(...targets.map(x=>new Option(x,x)));$("docQuoteDate").value=today();$("docQuoteBy").value="";$("docQuoteReference").value=""}
 const locked=!visible||documentBusy||docDirty()||!targets.length;
 for(const id of ["docQuoteTarget","docQuoteDate","docQuoteBy","docQuoteReference","docQuoteConfirm"])$(id).disabled=locked;
 $("docQuoteEvents").textContent=r?.quoteLifecycle?.events.map(e=>e.state+" · "+e.date+" · "+e.by+" · "+e.reference).join(" | ")||"No confirmed quote events.";
}
$("docQuoteConfirm").onclick=()=>documentAction(async()=>{
 if(!activeDocument||docDirty())throw Error("Save quote changes first.");
 const next=$("docQuoteTarget").value;
 if(!confirm("Confirm this quote status was actually recorded? No message or payment will be sent."))return;
 const r=await changeQuoteState(activeDocument,next,{date:$("docQuoteDate").value,by:$("docQuoteBy").value,reference:$("docQuoteReference").value},today());openDocument(r);await refreshDocuments();docMessage("Quote status recorded: "+next+".");
});

const changeSummary=document.createElement("p");
changeSummary.id="workChangeSummary";
changeSummary.setAttribute("role","status");
$("workChanges").after(changeSummary);
$("workChangeExport").onchange=()=>{
 const id=$("workChangeExport").value;
 changeSummary.textContent=id?workRows(activeDocument,id).totals.map(row=>row.join(": ")).join(" · "):"";
 changeSummary.hidden=!id;
 $("workExportChange").disabled=documentBusy||!id;
};
function updateWorkControls(){
 const q=activeDocument,w=q?.workOrder,visible=q?.kind==="quote"&&quoteState(q)==="accepted";
 $("docWorkPanel").hidden=!visible;
 if(!visible)return;
 const mode=w?.status||"new",key=(q.id||"")+":"+mode+":"+(w?.revision??-1);
 if($("docWorkPanel").dataset.key!==key){
  $("docWorkPanel").dataset.key=key;
  for(const id of ["workNumber","workScope","workAssignee","workBy","workReference","changeDescription"])$(id).value="";
  $("workDate").value=today();$("changeQty").value="1";$("changeRate").value="0";$("changeTax").value="0";
  changeSummary.hidden=true;changeSummary.textContent="";
  $("workChangeExport").replaceChildren(new Option("Select approved change",""),...(w?.changes||[]).map(x=>new Option(x.number,x.id)));
 }
 $("workStartFields").hidden=!["new","open"].includes(mode);$("workAssigneeWrap").hidden=mode!=="new";$("workChangeFields").hidden=mode!=="open";$("workEvidence").hidden=!["new","open"].includes(mode);
 $("workStart").hidden=mode!=="new";$("workAddChange").hidden=mode!=="open";$("workComplete").hidden=mode!=="open";$("workInvoice").hidden=mode!=="completed";$("workExport").hidden=!w;$("workChangeExport").hidden=!w?.changes.length;$("workExportChange").hidden=!w?.changes.length;
 const invoice=linkedWorkInvoice(q);
 openWorkInvoice.hidden=!invoice;
 openWorkInvoice.disabled=documentBusy||!invoice;
 const label=w?workStatusLabel(q,invoice):"";
 const existingDirectInvoice=mode==="new"&&knownWorkflowTarget(q,"invoice");
 for(const id of ["workStart","workAddChange","workComplete","workInvoice","workExport","workExportChange"])$(id).disabled=documentBusy||id==="workStart"&&existingDirectInvoice;
 $("workExportChange").disabled=documentBusy||!$("workChangeExport").value;
 $("workInfo").textContent=existingDirectInvoice?"An invoice already exists for this workflow. Open the saved invoice; only an eligible unissued direct draft can be discarded before starting work.":w?("Work order "+w.number+" · "+label+" · "+w.changes.length+" approved changes · "+q.document.currency+" "+calc(workProjection(q,w)).total):"No work order created.";
 $("workChanges").replaceChildren(...(w?.changes||[]).map(c=>{const p=document.createElement("li");p.textContent=c.number+" · "+c.scope+" · "+c.approval.date+" · "+c.approval.by;return p}));
}
const workEvidence=()=>({date:$("workDate").value,by:$("workBy").value,reference:$("workReference").value});
function workAction(action,input){if(action==="start"&&($("workStart").disabled||knownWorkflowTarget(activeDocument,"invoice")))return;return documentAction(async()=>{
 if(!activeDocument||docDirty())throw Error("Reopen the saved quote first.");
 const source=activeDocument,prompt=action==="invoice"?"Create a linked invoice draft from completed work? No invoice is issued and no payment is recorded.":"Confirm that the work or change described has actually been authorized or completed?";
 const selection=action==="start"?quoteUseSelection(source,"start-work",prompt,confirm,today):confirm(prompt)?{asOf:today()}:null;
 if(!selection)return;
 const n=await changeWork(source,action,input,selection.asOf,selection.review);openDocument(n.invoice||n.quote);await refreshDocuments();
 docMessage(action==="start"?"Work order created.":action==="change"?"Approved change order recorded.":action==="complete"?"Work completion recorded.":"Work-linked invoice draft created.");
})}
$("workStart").onclick=()=>workAction("start",{number:$("workNumber").value,scope:$("workScope").value,assignee:$("workAssignee").value,confirmation:workEvidence()});
$("workAddChange").onclick=()=>workAction("change",{number:$("workNumber").value,scope:$("workScope").value,line:{description:$("changeDescription").value,quantity:$("changeQty").value,price:$("changeRate").value,taxRate:$("changeTax").value},confirmation:workEvidence()});
$("workComplete").onclick=()=>workAction("complete",{confirmation:workEvidence()});
$("workInvoice").onclick=()=>workAction("invoice",{});
function linkedWorkInvoice(quote){
 const work=quote?.workOrder;
 if(work?.status!=="invoiced")return null;
 const invoice=documents.find(d=>d.id===work.invoiceId);
 if(!invoice)return null;
 try{checkWorkInvoice(quote,invoice);return invoice}catch{return null}
}
async function refreshedWork(quote){
 await refreshDocuments();
 const saved=documents.find(d=>d.id===quote.id);
 if(activeDocument!==quote||!saved?.workOrder||saved.revision!==quote.revision||
    saved.workOrder.id!==quote.workOrder.id||saved.workOrder.revision!==quote.workOrder.revision)
  throw Error("Work order changed. Reopen the saved quote.");
 const invoice=linkedWorkInvoice(saved);
 if(saved.workOrder.status==="invoiced"&&!invoice)throw Error("Cannot verify the linked invoice. Reopen the saved quote.");
 return invoice;
}
openWorkSource.onclick=()=>documentAction(async()=>{
 const invoice=activeDocument;
 if(hasProposedNoteEdits())throw Error("Download your proposed note and reset it before leaving this invoice.");
 if(!invoice?.workOrderId||docDirty())throw Error("Save your edits before switching documents.");
 await refreshDocuments();
 const quote=documents.find(d=>d.id===invoice.sourceDocumentId);
 const linked=linkedWorkInvoice(quote);
 if(activeDocument!==invoice||!linked||linked.id!==invoice.id||linked.revision!==invoice.revision||hasProposedNoteEdits())
  throw Error("The linked document changed. Reopen the saved invoice.");
 checkWorkInvoice(quote,invoice);
 openDocument(quote);
 docMessage("Source quote and work order opened.");
});
openWorkInvoice.onclick=()=>documentAction(async()=>{
 const quote=activeDocument;
 if(!quote?.workOrder||docDirty())throw Error("Reopen the saved quote first.");
 const invoice=await refreshedWork(quote);
 if(!invoice)throw Error("No linked work invoice.");
 openDocument(invoice);
 docMessage("Linked invoice opened.");
});
function exportWork(change=false){
 const q=activeDocument,w=q?.workOrder,c=change?w?.changes.find(x=>x.id===$("workChangeExport").value):null;
 return documentAction(async()=>{
  if(!w||change&&!c)throw Error("Select an approved change.");
  const invoice=await refreshedWork(q);
  downloadStructured(workRows(q,c?.id,invoice),c?.number||w.number,"docx");
  docMessage("Work document generated locally.");
 });
}
$("workExport").onclick=()=>exportWork();$("workExportChange").onclick=()=>exportWork(true);

$("documentLogo").onchange=async()=>{
 const input=$("documentLogo"),file=input.files?.[0],rev=++logoRevision;
 if(!file)return;input.value="";
 try{
  if(file.size>2*1024*1024||!["image/png","image/jpeg","image/webp"].includes(file.type))throw Error("Select a PNG, JPEG, or WebP up to 2 MB.");
  const bytes=new Uint8Array(await file.slice(0,12).arrayBuffer());
  const isPNG=bytes[0]===137&&bytes[1]===80&&bytes[2]===78&&bytes[3]===71,isJPEG=bytes[0]===255&&bytes[1]===216&&bytes[2]===255,isWebP=String.fromCharCode(...bytes.slice(0,4))==="RIFF"&&String.fromCharCode(...bytes.slice(8,12))==="WEBP";
  if(!isPNG&&!isJPEG&&!isWebP)throw Error("The selected file is not a supported raster image.");
  const image=await createImageBitmap(file);
  try{
   const factor=Math.min(1,320/image.width,160/image.height),canvas=document.createElement("canvas");
   canvas.width=Math.max(1,Math.floor(image.width*factor));canvas.height=Math.max(1,Math.floor(image.height*factor));
   canvas.getContext("2d").drawImage(image,0,0,canvas.width,canvas.height);
   const payload=encodeCanvasLogo(canvas);
   if(rev!==logoRevision||input.disabled)return;
   logo=payload;$("logoStatus").textContent="Logo added on this device.";render();scheduleAutosave();
  }finally{image.close()}
 }catch(e){if(rev===logoRevision)$("logoStatus").textContent=e.message}
};
$("clearLogo").onclick=()=>{logoRevision++;logo=undefined;$("logoStatus").textContent="Logo removed.";render();scheduleAutosave()};

$("workspaceOrigin").textContent=location.origin;
mountPairedBackup($("documentPanel"),()=>activeDocument,()=>$("suggestedNote")?.value??"");
mountCompanyBrands($("libraryPanel"),{
 draft:()=>({name:$("business").value,logo}),
 usable:()=>!example&&!documentBusy&&!$("documentLogo").disabled,
 apply:profile=>{
  if($("business").value.trim().normalize("NFKC").toLowerCase()!==profile.name.normalize("NFKC").toLowerCase())clearPartyDetails("business");
  logoRevision++;logo=profile.logo;$("documentLogo").value="";$("business").value=profile.name;
  $("logoStatus").textContent="Saved company logo applied.";render();
 }
});
const workspace=$("main-content");workspace.removeAttribute("aria-busy");workspace.inert=false;
// Chromium can leave the inner textarea editor inert after the workspace unlocks.
// Reattach the same controls once to preserve their values and event listeners.
for(const field of workspace.querySelectorAll("textarea")){
 const marker=document.createComment("");
 field.replaceWith(marker);
 marker.replaceWith(field);
}

// Read the shared slot without changing the cross-tab conflict baseline.
import {matches,makeIndex,goToRecord,savedStatus} from "./saved-index.mjs";
import {noteSave,recentSaves} from "./document-store.mjs";
import {industryRoutes} from "./core/industry-config.mjs";
if($("my-documents")){
 const button=$("quickOpen"),summary=$("quickSummary"),search=$("documentSearch");
 let revision=0,quickValue;
 async function showQuick(){
  const request=++revision;
  const {value,error}=await readQuickDraft();
  if(request!==revision)return;
  quickValue=value;
  const other=value&&quickFixedType()&&value.kind!==$("kind").value;
  summary.textContent=error?"Cannot read browser storage.":value?
   [quickLabel(value),value.customer].filter(Boolean).join(" · "):"No quick draft on this device.";

  button.textContent=other?"Open Quick Create to restore": "Restore quick draft";
  display();
  button.onclick=()=>{
   if(other){
    if(confirm("Go to Quick Create? Unsaved changes will be lost."))location.assign("/workspace/#my-documents");
   }else if($("restore").disabled){
    summary.textContent="Start a new document before restoring a quick draft.";
   }else restoreQuickDraft(value);
  };
 }
 $("documentPanel").addEventListener("toggle",()=>{if($("documentPanel").open)showQuick()});
 function refreshOnReturn(){
  if(!$("documentPanel").open||document.hidden)return;
  showQuick();
  // Do not replace the editor or interrupt an in-flight manual or automatic save.
  if(!documentBusy)refreshDocuments({passive:true}).catch(()=>{
   $("libraryChange").textContent="Could not refresh this library. Use Refresh list to retry.";
  });
 }
 window.addEventListener("focus",refreshOnReturn);
 document.addEventListener("visibilitychange",refreshOnReturn);
 document.addEventListener("quick-slot-change",showQuick);
 let entries=[],limit=5,readVersion=0,warning="";
 const group=$("indexGroup"),stateFilter=$("indexStatus"),more=$("showMore"),results=$("savedResults");
 function display(){
  const active=document.activeElement;
  const filtered=entries.filter(item=>matches(item,search.value,group.value,stateFilter.value));
  const quickMatch=quickValue&&matches({group:"Quick",status:"draft",label:quickLabel(quickValue),terms:[quickValue.customer,quickValue.business,"quick draft"].join(" ")},search.value,group.value,stateFilter.value);
  const filtering=!!(group.value||stateFilter.value||search.value.trim());
  $("clearFilters").hidden=!filtering;
  $("quickResult").hidden=filtering&&!quickMatch;
  button.hidden=button.disabled=!quickValue;
  const key=item=>item.group+":"+item.id;
  const focused=results.contains(active)?active.recordKey:null;
  const position=focused?filtered.findIndex(item=>key(item)===focused):-1;
  // A new save in another tab can push the selected row beyond the visible page.
  if(position>=limit)limit=position+1;
  const lostRow=focused&&position<0;
  const wasVisible=focused&&active.getBoundingClientRect().bottom>0&&active.getBoundingClientRect().top<innerHeight;
  results.replaceChildren();
  for(const item of filtered.slice(0,limit)){
   const b=document.createElement("button");
   b.type="button";b.textContent=item.label;
   b.recordKey=key(item);
   if(item.time){
    const stamp=document.createElement("small");
    stamp.textContent=new Date(item.time).toLocaleString();
    b.append(stamp);
   }
   b.onclick=()=>{
    if(!item.path){openSavedById(item.id).then(opened=>{
     if(opened&&activeDocument?.id===item.id)$("main-content").scrollIntoView();
    });return}
    if(confirm("Switch editors to select this document? Unsaved edits in this tab will be lost."))goToRecord(item.path,item.target,item.id);
   };
   results.append(b);
  }
  if(position>=0){
   const row=results.children[position];
   row.focus({preventScroll:true});
   if(wasVisible&&row.matches(":focus-visible"))row.scrollIntoView({block:"nearest"});
  }
  const total=filtered.length+(quickMatch?1:0);
  $("matchCount").textContent=warning+(total?total+" matching document"+(total===1?"":"s"):filtering?"No matches. Clear filters to see all saved documents.":"No saved documents in this browser.");
  more.hidden=filtered.length<=limit;
  // Avoid transferring Enter to a different document after removal.
  if(lostRow||(active===more&&more.hidden)||(active===button&&($("quickResult").hidden||button.hidden)))search.focus();
 }
 more.onclick=()=>{
  const firstNew=results.childElementCount;
  limit+=10;display();
  results.children[firstNew]?.focus();
 };
 $("clearFilters").onclick=()=>{
  search.value=group.value=stateFilter.value="";
  limit=5;display();search.focus();
 };
 stateFilter.onchange=group.onchange=search.oninput=()=>{limit=5;display()};
 async function updateIndex(rows){
  const version=++readVersion;
  const [freight,times,spanish]=await Promise.allSettled([import("./bol-store.mjs").then(m=>m.listBolDrafts()),recentSaves(),import("./core/invoice-es.mjs")]);
  if(version!==readVersion)return;
  warning=(freight.status==="rejected"?"Freight unavailable. ":"")+(times.status==="rejected"?"Recent order unavailable. ":"");
  entries=makeIndex(rows,freight.value||[],times.value||[],industryRoutes,spanish.value?.localInvoiceRecord||(()=>false));
  display();
 }
 refreshIndex=rows=>updateIndex(rows).catch(()=>{
  warning="Search unavailable. Use the saved document chooser below. ";
  entries=[];display();
 });
 window.addEventListener("pageshow",event=>{
  if(event.persisted)refreshOnReturn();
 });
 $("refreshIndex").onclick=()=>{showQuick();documentAction(refreshDocuments)};
 function revealLibrary(){
  if(location.hash!=="#my-documents")return;
  $("documentPanel").open=true;
  $("my-documents").scrollIntoView();
  showQuick();
 }
 window.addEventListener("hashchange",revealLibrary);
 revealLibrary();
}

extraTools=returning({
 today,read,active:()=>activeDocument,dirty:()=>documentBusy||quickBusy||hasProposedNoteEdits()||(activeDocument?docDirty():formChanged()),
 append:addLine,openDraft:openDocument,render,refresh:refreshDocuments,
 saveLine:async line=>{if(example)throw Error("Clear the example first.");await addCatalog(line,$("currency").value);await refreshLibrary()}
});
if(location.hash==="#new-customer"){
 try{
  const party=JSON.parse(sessionStorage.getItem("bds:new-customer"));
  if(party){apply({...blank(),business:party.business,customer:party.customer,currency:party.currency},true);sessionStorage.removeItem("bds:new-customer")}
 }catch{status("Could not load customer. Select a customer in the local library.")}
}
extraTools.start(()=>snapshot);

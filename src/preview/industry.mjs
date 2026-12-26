import {mountQuoteReview} from "./quote-review.mjs";
import {logoEditor} from "./logo-editor.mjs";
import {presetFor} from "./core/industry-presets.mjs";
import {saveContractorDeposit} from "./document-store.mjs";
import {depositRows} from "./core/advance-payment.mjs";
import {quoteLocked,quoteState,quoteTargets,quoteUseSelection} from "./core/quote-lifecycle.mjs";
import {changeQuoteState} from "./document-store.mjs";
import {canonicalIndustry,industryTargets} from "./core/industry-workflow.mjs";
import {canDiscardLinkedInvoiceDraft} from "./core/documents.mjs";
import {createManualSaveGuard,continueProgress,listDocuments,saveIndustry,deriveIndustryDocument,issueIndustry,deleteDocument,prepareLinkedStableAllocation,confirmLinkedStableAllocation,saveLinkedStableAllocation} from "./document-store.mjs";
import {profiles,industryRoutes,industryDocumentRoute,cleaningEstimatePath,cleaningLinkedQuotePath,isCleaningLinkedQuote} from "./core/industry-config.mjs";
import {compileIndustry,industryRows,roofArea,derivedQuantity} from "./core/industry.mjs";
import {offersLandscapingFormula,landscapingWorkbook} from "./landscaping-formula.mjs";
import {downloadStructured} from "./structured-export.mjs";
import {mountCleaningQuoteActivation,mountCleaningQuoteRecoveryLane,mountStableRowsActivation} from "./r51-workspace-ui.mjs";
const today=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-")};
if(document.body.dataset.preset===cleaningEstimatePath&&new URLSearchParams(location.search).get("r51")==="recover"){
 mountCleaningQuoteRecoveryLane(document.querySelector("main"),today);
}else{
const $=id=>document.getElementById(id),v=id=>$(id).value;
function el(tag,text){const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n}
const retention=el("label","Retention rounding"),method=el("select"),adjust=el("label","Final rounding adjustment"),align=el("select");
method.id="retentionMethod";align.id="retentionAdjust";
method.append(new Option("Standard · per period",""),new Option("Track per-period rounding","period"),new Option("Cumulative difference","cumulative"));
align.append(new Option("None","0"),new Option("Align final total as agreed","1"));
retention.append(method);adjust.append(align);
method.onchange=()=>{align.value="0";render()};align.onchange=()=>render();
function progressFields(){
 const data=fieldsOf($("indProgress"));
 if(method.value&&v("indMode")==="progress"){
  if(!active?.priorProgressId&&Number(data.prior_gross)>0)throw Error("Start tracked rounding on the first bill or continue a saved period.");
  Object.assign(data,{rounding:method.value,carry:active?.priorProgressId?active.industryInput.progress.carry:"0",align:align.value});
 }
 return data;
}
const industryHistoryHint=el("p");industryHistoryHint.id="indHistoryRestoreHint";industryHistoryHint.hidden=true;industryHistoryHint.setAttribute("role","status");
$("indRestore").setAttribute("aria-describedby",industryHistoryHint.id);$("indRestore").after(industryHistoryHint);
const historyModeWarning="This revision is preserved in history but cannot be restored here because it uses a different line-allocation mode.";
function selectedIndustryRevision(){return active?.industryHistory?.find(h=>String(h.revision)===$("indHistory").value)}
function compatibleIndustryRevision(h){return !!h&&h.input.allocationMode===active?.industryInput?.allocationMode}
function updateIndustryHistoryRestore(){
 const selected=selectedIndustryRevision(),incompatible=!!selected&&!compatibleIndustryRevision(selected);
 $("indRestore").disabled=$("indHistory").disabled||!selected||incompatible;
 industryHistoryHint.textContent=incompatible?historyModeWarning:"";
 industryHistoryHint.hidden=!incompatible;
}
$("indHistory").addEventListener("change",updateIndustryHistoryRestore);
const updateQuoteReview=mountQuoteReview($("indRecord"),$("indSaved"),$("indOpen"),openSavedById);
let saved=[],libraryReadRevision=0;
const linkedEstimateHint=el("p");linkedEstimateHint.id="indLinkedEstimateHint";linkedEstimateHint.hidden=true;linkedEstimateHint.setAttribute("role","status");$("indRecord").after(linkedEstimateHint);
function linkedEstimateDrift(quote,records){
 if(!isCleaningLinkedQuote(quote?.industryInput)||!quote.sourceDocumentId||!Number.isSafeInteger(quote.sourceRevision)||quote.sourceRevision<0)return "";
 const source=records.find(r=>r.id===quote.sourceDocumentId&&r.rootId===quote.rootId&&r.kind==="estimate"&&r.industryInput?.path===cleaningEstimatePath);
 if(!Number.isSafeInteger(source?.revision)||source.revision<=quote.sourceRevision)return "";
 const retained=source.industryHistory?.some(r=>r.revision===quote.sourceRevision)===true;
 return "This quote is linked to cleaning estimate revision "+quote.sourceRevision+". The saved estimate is now revision "+source.revision+". This quote was not updated. "+(retained?"The linked estimate revision is still in local history.":"The linked estimate revision is no longer in local history.");
}
function updateLinkedEstimateHint(){
 const hint=linkedEstimateDrift(active,saved);
 if(hint)linkedEstimateHint.hidden=false;
 if(linkedEstimateHint.textContent!==hint)linkedEstimateHint.textContent=hint;
 if(!hint)linkedEstimateHint.hidden=true;
}
const industryDeleteHint=el("p");industryDeleteHint.id="indDeleteSourceHint";industryDeleteHint.hidden=true;industryDeleteHint.setAttribute("role","status");
$("indDelete").setAttribute("aria-describedby",industryDeleteHint.id);$("indDelete").after(industryDeleteHint);
const industryDeleteSourceMessage="This draft is the source of a linked document and cannot be deleted.";
function hasKnownDependentIndustryDocument(record){
 return !!record&&!record.sourceDocumentId&&record.status==="draft"&&!quoteLocked(record)&&!record.advancePayment&&saved.some(d=>d.sourceDocumentId===record.id);
}
function updateIndustryDeleteControl(){
 const blocked=hasKnownDependentIndustryDocument(active),button=$("indDelete");
 button.disabled=busy||!active||active.status==="issued"||quoteLocked(active)||!!active.advancePayment||blocked||!!active.sourceDocumentId&&!canDiscardLinkedInvoiceDraft(active);
 button.textContent=blocked?"Delete source draft":active?.sourceDocumentId?"Discard linked invoice draft":"Delete unlinked draft";
 if(blocked)industryDeleteHint.hidden=false;
 const hint=blocked?industryDeleteSourceMessage:"";
 if(industryDeleteHint.textContent!==hint)industryDeleteHint.textContent=hint;
 if(!blocked)industryDeleteHint.hidden=true;
}
function field(label,key,value="",type="text"){const l=el("label",label),i=el("input");i.dataset.key=key;i.value=value;i.maxLength=type==="text"?500:25;if(type==="date")i.type="date";else if(type!=="text")i.inputMode="decimal";l.append(i);return l}
const route=()=>industryDocumentRoute(v("indPath")),profile=()=>profiles[route().industry];
for(const r of industryRoutes){const o=el("option",profiles[r.industry].name+" · "+r.kind);o.value=r.path;$("indPath").append(o)}
const rentalInvoicePath="/invoice/rental/",daycareInvoicePath="/invoice/daycare/";
const handymanInvoicePath="/invoice/handyman/",handymanCalloutHintId="indHandymanCalloutHint";
let roofQuantityHintId=0,hotelQuantityHintId=0,rentalQuantityHintId=0;
function addLine(data=null){if($("indLines").children.length>=500)return;const row=el("div");row.className="industry-line";if(linkedAllocationMode())row.dataset.allocationLineId=data?.id??("row-"+crypto.randomUUID());const l=el("label","Charge type"),select=el("select");select.dataset.key="category";if(route().path===handymanInvoicePath)select.setAttribute("aria-describedby",handymanCalloutHintId);for(const [id,name,unit] of profile().charges){const o=el("option",name+" ("+unit+")");o.value=id;select.append(o)}l.append(select);const desc=field("Description","description",profile().charges[0][1]);const qty=field("Quantity","quantity","1","decimal");let roofHint;if(route().industry==="roofing"){qty.firstChild.replaceWith(el("span","Quantity"));roofHint=el("small");roofHint.id="indRoofQuantity"+(++roofQuantityHintId);roofHint.className="roof-quantity-hint";roofHint.hidden=true;roofHint.setAttribute("role","status")}let hotelHint;if(route().industry==="hotel"){qty.firstChild.replaceWith(el("span","Quantity"));hotelHint=el("small");hotelHint.id="indHotelQuantity"+(++hotelQuantityHintId);hotelHint.className="hotel-quantity-hint";hotelHint.hidden=true;hotelHint.setAttribute("role","status")}
 let rentalHint;if(route().path===rentalInvoicePath){qty.firstChild.replaceWith(el("span","Quantity"));rentalHint=el("small");rentalHint.id="indRentalQuantity"+(++rentalQuantityHintId);rentalHint.className="tiny wide rental-quantity-hint";rentalHint.hidden=true;rentalHint.setAttribute("role","status")}
 row.append(l,desc,qty,field("Unit price","price","0","decimal"),field("Tax %","taxRate","0","decimal"),field("Line discount (amount)","lineDiscount","0","decimal"));if(route().industry==="roofing"||profile().sources){const l=el("label","Quantity source"),sel=el("select");sel.dataset.key="source";for(const [id,t] of [["manual","Manual"],...(route().industry==="roofing"?[["roof-area","Adjusted roof area (materials only)"]]:[["profile","Use matching industry details"]])]){const o=el("option",t);o.value=id;sel.append(o)}l.append(sel);row.append(l)}select.onchange=()=>{const source=row.querySelector('[data-key="source"]'),r=route();
 const preserveDaycare=r.path===daycareInvoicePath&&source?.value==="profile"&&(!Object.hasOwn(profile().sources,select.value)||source.getAttribute("aria-invalid")==="true");
 if(source&&r.industry!=="roofing"&&!preserveDaycare)source.value="manual";desc.querySelector("input").value=profile().charges.find(x=>x[0]===select.value)[1];render()};const b=el("button","Remove");b.type="button";b.onclick=event=>{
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
};row.append(b);if(roofHint)row.append(roofHint);if(hotelHint)row.append(hotelHint);if(rentalHint)row.append(rentalHint);$("indLines").append(row);if(data)for(const i of row.querySelectorAll("[data-key]"))if(data[i.dataset.key]!==undefined)i.value=data[i.dataset.key];return row}
const fieldsOf=n=>Object.fromEntries([...n.querySelectorAll("[data-key]")].map(i=>[i.dataset.key,i.value]));
const logo=logoEditor($("indLogo"),$("indLogoClear"),$("indLogoStatus"),()=>{render();scheduleAuto();});
function read(){return {...(linkedAllocationMode()?{allocationMode:linkedAllocationMode()}:{}),...(logo.get()?{logo:logo.get()}:{}),path:v("indPath"),number:v("indNumber"),business:v("indBusiness"),customer:v("indCustomer"),date:v("indDate"),target:v("indTarget"),currency:v("indCurrency"),fields:fieldsOf($("indFields")),scope:v("indScope"),notes:v("indNotes"),mode:v("indMode"),progress:progressFields(),progressTax:$("indProgress").querySelector('[data-key="taxRate"]')?.value||"0",lines:[...$("indLines").children].map(row=>({...fieldsOf(row),...(linkedAllocationMode()?{id:row.dataset.allocationLineId}:{})})),discount:v("indDiscount"),inclusive:$("indInclusive").checked}}
let current=null,active=null,busy=false,autoTimer,autoSaveInterruptedId=null;
const manualSave=createManualSaveGuard();
// A review confirms only intention. The library Save below is the sole path
// that can write a new revision; there is no export, issue, or auto-save side effect.
let linkedAllocationPreview=null,linkedAllocationConfirmed=false;
const linkedAllocationRail=el("section"),linkedAllocationHeading=el("h3","Stable linked quote line order"),linkedAllocationStatus=el("p","");
linkedAllocationRail.hidden=true;linkedAllocationHeading.id="indStableQuoteHeading";linkedAllocationRail.setAttribute("aria-labelledby",linkedAllocationHeading.id);
linkedAllocationStatus.id="indStableQuoteStatus";linkedAllocationStatus.setAttribute("role","status");linkedAllocationStatus.setAttribute("aria-live","polite");
function allocationButton(id,text){const b=el("button",text);b.id=id;b.type="button";return b;}
const linkedReviewButton=allocationButton("indStableQuoteReview","Review stable row allocation");
const linkedConfirmButton=allocationButton("indStableQuoteConfirm","Confirm review; do not save yet");
const linkedCancelButton=allocationButton("indStableQuoteCancel","Cancel review");
const linkedMoveUp=allocationButton("indStableQuoteMoveUp","Move selected quote item up"),linkedMoveDown=allocationButton("indStableQuoteMoveDown","Move selected quote item down");
const linkedRowLabel=el("label","Choose a linked quote item to move"),linkedRowChoice=el("select");linkedRowChoice.id="indStableQuoteRows";linkedRowLabel.append(linkedRowChoice);
linkedAllocationRail.append(linkedAllocationHeading,linkedReviewButton,linkedConfirmButton,linkedCancelButton,linkedRowLabel,linkedMoveUp,linkedMoveDown,linkedAllocationStatus);
$("indLibrary").append(linkedAllocationRail);
const linkedDraftOpen=()=>isCleaningLinkedQuote(active?.industryInput)&&active?.status==="draft"&&!quoteLocked(active)&&!active.workOrder&&!active.workOrderId&&!active.advancePayment&&!active.trackerId;
const linkedAllocationMode=()=>active?.industryInput?.allocationMode;
function clearLinkedAllocationReview(){
 if(linkedAllocationPreview)confirmLinkedStableAllocation(linkedAllocationPreview.token,false);
 linkedAllocationPreview=null;linkedAllocationConfirmed=false;
}
function updateLinkedAllocationControls(changed){
 const base=linkedDraftOpen(),stable=base&&linkedAllocationMode()==="stable-line-id-v1";
 if(linkedAllocationPreview&&(!base||stable||changed)){clearLinkedAllocationReview();linkedAllocationStatus.textContent="Draft or quote status changed. Review again; nothing was saved.";}
 linkedAllocationRail.hidden=!base;
 linkedReviewButton.hidden=stable||!!linkedAllocationPreview;linkedReviewButton.disabled=busy||!!changed;
 linkedConfirmButton.hidden=stable||!linkedAllocationPreview?.applicable||linkedAllocationConfirmed;linkedConfirmButton.disabled=busy||!!changed;
 linkedCancelButton.hidden=!linkedAllocationPreview;linkedCancelButton.disabled=busy;
 linkedRowLabel.hidden=linkedMoveUp.hidden=linkedMoveDown.hidden=!stable;
 if(stable){const previous=linkedRowChoice.value;
  const rows=read().lines;linkedRowChoice.replaceChildren(...rows.map((r,i)=>new Option((i+1)+". "+(r.description.trim()||"Untitled item"),r.id)));
  if(rows.some(r=>r.id===previous))linkedRowChoice.value=previous;
 }
 linkedRowChoice.disabled=!stable||busy;
 linkedMoveUp.disabled=!stable||busy||linkedRowChoice.selectedIndex<=0;
 linkedMoveDown.disabled=!stable||busy||linkedRowChoice.selectedIndex<0||linkedRowChoice.selectedIndex>=linkedRowChoice.options.length-1;
}
linkedRowChoice.onchange=()=>updateLinkedAllocationControls(dirty());
function moveLinkedLine(delta,button){
 if(busy||!linkedDraftOpen()||!linkedAllocationMode())return;
 const items=$("indLines"),i=linkedRowChoice.selectedIndex,row=items.children[i],other=items.children[i+delta];
 if(!row||!other)return;
 if(delta<0)items.insertBefore(row,other);else items.insertBefore(other,row);
 render();if(button.disabled)linkedRowChoice.focus({preventScroll:true});
 linkedAllocationStatus.textContent="Quote item moved to position "+(i+delta+1)+" of "+items.children.length+". Review and save this draft.";
}
linkedMoveUp.onclick=()=>moveLinkedLine(-1,linkedMoveUp);linkedMoveDown.onclick=()=>moveLinkedLine(1,linkedMoveDown);
linkedReviewButton.onclick=()=>action(async()=>{
 if(!linkedDraftOpen()||linkedAllocationMode()||dirty())throw Error("Save and reopen the linked draft before review.");
 stopAuto();linkedAllocationPreview=await prepareLinkedStableAllocation(active);
 const r=linkedAllocationPreview,c=active.document.currency;
 linkedAllocationStatus.textContent="Total "+c+" "+r.before.total+" → "+c+" "+r.proposed.total+"; tax "+c+" "+r.before.tax+" → "+c+" "+r.proposed.tax+". "+(r.applicable?"All line amounts match. Confirm the review, then use Save in this library to create a draft revision.":"Amounts differ. Nothing can be saved from this review.");
});
linkedConfirmButton.onclick=()=>{
 if(busy||!linkedAllocationPreview?.applicable||dirty()||!linkedDraftOpen()||linkedAllocationMode())return;
 if(!confirm("Keep these same amounts and prepare stable line order for this draft only? Nothing will be saved until you click Save in this library.")){clearLinkedAllocationReview();linkedAllocationStatus.textContent="Review canceled. Nothing was saved.";controls();linkedReviewButton.focus({preventScroll:true});return;}
 linkedAllocationConfirmed=confirmLinkedStableAllocation(linkedAllocationPreview.token,true);stopAuto();linkedAllocationStatus.textContent="Review confirmed. Click the existing Save in Document Library to create a new draft revision. No quote, payment or acceptance was changed.";controls();$("indSave").focus({preventScroll:true});
};
linkedCancelButton.onclick=()=>{
 clearLinkedAllocationReview();linkedAllocationStatus.textContent="Review canceled. Nothing was saved.";controls();linkedReviewButton.focus({preventScroll:true});
};
const stableRows=mountStableRowsActivation($("indLibrary"),{date:today,usable:()=>!busy&&!dirty(),change:()=>controls()});
const r51=mountCleaningQuoteActivation($("indLibrary"),{
 date:today,usable:()=>!!active&&active.industryInput?.path===cleaningEstimatePath&&!busy&&!dirty()&&active.document.number.trim()!=="",
 change:()=>{
  controls();stableRows.refresh();
  if(active?.industryInput?.path===cleaningEstimatePath&&!dirty()){
   $("indConvertTarget").value=cleaningLinkedQuotePath;
   $("indConvertTarget").focus({preventScroll:true});
   message("Linked cleaning quotes are enabled. Select Create linked draft to continue; no quote has been created.");
  }
 }
});
function setIndustryPath(path){
 const sel=$("indPath"),existing=sel.querySelector("option[data-r51-linked]");
 if(path===cleaningLinkedQuotePath&&!existing){
  const o=new Option("Cleaning · linked quote",path);o.dataset.r51Linked="true";sel.add(o);
 }else if(path!==cleaningLinkedQuotePath)existing?.remove();
 sel.value=path;
}
function syncRoofQuantities(input){
 if(route().industry!=="roofing")return;
 let adjusted="";
 try{
  const value=roofArea(input.fields.area.trim(),input.fields.waste.trim()||"0");
  if(value!=="0")adjusted=value;
 }catch{}
 for(const row of $("indLines").children){
  const qty=row.querySelector('[data-key="quantity"]'),label=qty.previousElementSibling,hint=row.querySelector(".roof-quantity-hint");
  const source=row.querySelector('[data-key="source"]'),isAdjusted=source.value==="roof-area";
  const material=row.querySelector('[data-key="category"]').value==="material",incompatible=isAdjusted&&!material;
  const choice=source.querySelector('option[value="roof-area"]');
  if(material||incompatible){
   const caption=material?"Adjusted roof area (materials only)":"Previously selected roof adjustment (not valid for this charge)";
   if(choice){
    choice.disabled=incompatible;
    if(choice.textContent!==caption)choice.textContent=caption;
   }else source.add(new Option(caption,"roof-area"));
  }else choice?.remove();
  if(incompatible){
   source.setAttribute("aria-invalid","true");
   source.setAttribute("aria-describedby",hint.id);
  }else{
   source.removeAttribute("aria-invalid");
   source.removeAttribute("aria-describedby");
  }
  qty.readOnly=isAdjusted;
  const caption=isAdjusted?"Saved manual quantity":"Quantity";
  if(label.textContent!==caption)label.textContent=caption;
  if(isAdjusted)qty.setAttribute("aria-describedby",hint.id);else qty.removeAttribute("aria-describedby");
  hint.hidden=!isAdjusted;
  const explanation=!isAdjusted?"":!material?"The saved roof adjustment is only available for materials. Select Manual to use the saved quantity for this charge, or switch back to a material charge.":(adjusted?"Calculated quantity: "+adjusted+" sq ft (measured area + waste).":"Enter a valid measured roof area and waste allowance to calculate quantity.")+" Select Manual to use the saved quantity.";
  if(hint.textContent!==explanation)hint.textContent=explanation;
 }
}
function syncDaycareQuantities(){
 if(route().path!==daycareInvoicePath)return;
 let needsRepair=false;
 for(const row of $("indLines").children){
  const category=row.querySelector('[data-key="category"]').value,source=row.querySelector('[data-key="source"]');
  const supported=Object.hasOwn(profile().sources,category),stale=!supported&&source.value==="profile";
  const option=source.querySelector('option[value="profile"]');
  if(supported||stale){
   const choice=option||new Option("Use matching industry details","profile");
   if(!option)source.add(choice);
   const caption=stale?"Unavailable source":"Use matching industry details";
   if(choice.textContent!==caption)choice.textContent=caption;
   choice.disabled=stale;
  }else option?.remove();
  if(stale){
   needsRepair=true;
   source.setAttribute("aria-invalid","true");source.setAttribute("aria-describedby","indError");
  }else{
   source.removeAttribute("aria-invalid");source.removeAttribute("aria-describedby");
  }
 }
 if(needsRepair)throw Error("Select Manual on each highlighted charge, or choose Daily care or Extended care to use an automatic quantity.");
}
function syncHotelQuantities(input){
 if(route().industry!=="hotel")return;
 for(const [index,row] of [...$("indLines").children].entries()){
  const {category,source}=input.lines[index],qty=row.querySelector('[data-key="quantity"]');
  const selector=row.querySelector('[data-key="source"]'),label=qty.previousElementSibling,hint=row.querySelector(".hotel-quantity-hint");
  const isDerived=source==="profile"&&(category==="room"||category==="parking");
  const caption=isDerived?"Saved manual quantity":"Quantity";
  if(label.textContent!==caption)label.textContent=caption;
  qty.readOnly=isDerived;
  for(const control of [qty,selector]){
   if(isDerived)control.setAttribute("aria-describedby",hint.id);else control.removeAttribute("aria-describedby");
  }
  hint.hidden=!isDerived;
  let explanation="";
  if(isDerived){
   try{
    const effective=derivedQuantity(profile(),category,input.fields);
    if(effective==="0")throw Error("No billable quantity");
    const unit=category==="room"?(effective==="1"?"room-night":"room-nights"):(effective==="1"?"night":"nights");
    explanation="Calculated quantity: "+effective+" "+unit+". ";
   }catch{
    explanation=category==="room"?"Review the Check-in, Check-out, and Number of rooms fields. ":"Review the Check-in and Check-out fields. ";
   }
   explanation+="Select Manual to use the saved quantity.";
  }
  if(hint.textContent!==explanation)hint.textContent=explanation;
 }
}
function syncRentalQuantities(){
 if(route().path!==rentalInvoicePath)return;
 for(const [index,row] of [...$("indLines").children].entries()){
  const qty=row.querySelector('[data-key="quantity"]'),label=qty.previousElementSibling;
  const source=row.querySelector('[data-key="source"]'),hint=row.querySelector(".rental-quantity-hint");
  const auto=source.value==="profile"&&row.querySelector('[data-key="category"]').value==="rent";
  qty.readOnly=auto;
  const caption=auto?"Saved manual quantity":"Quantity";
  if(label.textContent!==caption)label.textContent=caption;
  for(const control of [qty,source]){
   if(auto)control.setAttribute("aria-describedby",hint.id);else control.removeAttribute("aria-describedby");
  }
  hint.hidden=!auto;
  const effective=auto&&current?.path===rentalInvoicePath?current.lines[index]?.quantity:null;
  const guidance=auto?(effective?"Calculated quantity: "+effective+(effective==="1"?" asset-day. ":" asset-days. "):"Complete the editor details to see the calculated asset-days. ")+"Select Manual to use the saved quantity.":"";
  if(hint.textContent!==guidance)hint.textContent=guidance;
 }
}
const guestCountError="Enter a whole number for Guest count.";
function fractionalCateringGuests(input){
 if(!["/invoice/catering/","/quote/catering/"].includes(input?.path))return false;
 const value=input.fields?.guests?.trim()||"";
 return /^\d{1,9}\.\d{1,6}$/.test(value)&&/[1-9]/.test(value.split(".")[1]);
}
function requireCateringGuests(input,show=false){
 const fractional=fractionalCateringGuests(input),legacy=fractional&&active&&!dirty();
 if(show){
  const field=$("indFields").querySelector('[data-key="guests"]'),hint=$("indGuestCountHint");
  if(field&&hint){
   const text=legacy?"This saved record has a fractional guest count. Its original values are retained; use a whole guest count in new or edited drafts.":fractional?guestCountError:"";
   hint.hidden=!text;
   if(hint.textContent!==text)hint.textContent=text;
   if(text)field.setAttribute("aria-describedby",hint.id);else field.removeAttribute("aria-describedby");
   if(fractional&&!legacy)field.setAttribute("aria-invalid","true");else field.removeAttribute("aria-invalid");
  }
 }
 if(fractional&&!legacy)throw Error(guestCountError);
 return input;
}
function addCateringGuestCountHint(){
 if(route().industry!=="catering")return;
 const field=$("indFields").querySelector('[data-key="guests"]');
 field.inputMode="numeric";
 const hint=el("p");hint.id="indGuestCountHint";hint.className="tiny wide";hint.hidden=true;hint.setAttribute("role","status");
 field.parentElement.after(hint);
}
const movingHoursLabel="Billable labor hours";
const paintingBasisId="indPaintingRateBasis";
function addPaintingRateHint(){
 if(route().industry!=="painting")return;
 const coats=$("indFields").querySelector('[data-key="coats"]');
 coats.setAttribute("aria-describedby",paintingBasisId);
 const hint=el("p",route().kind==="estimate"
  ?"Enter the paintable area once. Coats describes the planned finish and does not multiply the area. For Painting, combine the rates for all coats. Two coats at 1.05 per sq ft each give a unit price of 2.10. List prep and supplies separately only if excluded from that price."
  :"Use the paintable area once. Coats is recorded on the invoice but does not multiply the charge. For Painting, enter the combined price per sq ft for all coats. If rates are quoted separately per coat, add them first. For example, two rates of 0.75 make a combined rate of 1.50.");
 hint.id=paintingBasisId;hint.className="tiny wide";
 coats.parentElement.after(hint);
}
// The same source map drives the quantity menu and the document calculation.
// Hotel and rental have dedicated date-based hints. Daycare also handles
// unresolved historical selections in its own validation step.
function syncProfileQuantities(input){
 const spec=profile(),industry=route().industry;
 if(!spec.sources||industry==="daycare")return;
 const dateBased=industry==="hotel"||industry==="rental";
 for(const [index,row] of [...$("indLines").children].entries()){
  const {category,source}=input.lines[index];
  const selector=row.querySelector('[data-key="source"]'),qty=row.querySelector('[data-key="quantity"]');
  const option=selector.querySelector('option[value="profile"]');
  const supported=Object.hasOwn(spec.sources,category),automatic=source==="profile";
  // Do not silently change a saved selection into a manual charge.
  if(!supported&&!automatic)option?.remove();
  else{
   const choice=option||new Option("","profile");
   if(!option)selector.add(choice);
   choice.disabled=!supported;
   let caption="Use matching industry details";
   if(!supported)caption="Unavailable — select Manual";
   else if(!dateBased){
    const key=spec.sources[category];
    const field=industry==="moving-company"&&key==="hours"?movingHoursLabel:spec.fields.find(([id])=>id===key)[1];
    caption=industry==="painting"?"Use paintable area":"Use "+field;
    if(automatic){
     try{
      const value=derivedQuantity(spec,category,input.fields);
      if(value==="0")throw Error("Missing quantity");
      caption=industry==="painting"?"Area: "+value+" sq ft":value+" · "+field;
     }catch{caption="Check "+field}
    }
   }
   if(choice.textContent!==caption)choice.textContent=caption;
  }
  if(dateBased)continue;
  qty.readOnly=automatic;
  const quantityLabel=qty.parentElement.firstChild,quantityCaption=automatic?"Saved manual quantity":"Quantity";
  if(quantityLabel.nodeValue!==quantityCaption)quantityLabel.nodeValue=quantityCaption;
  if(industry!=="painting")continue;
  const rate=row.querySelector('[data-key="price"]'),label=rate.parentElement.firstChild;
  const paints=category==="painting",caption=paints?"Unit price (all coats)":"Unit price";
  if(label.nodeValue!==caption)label.nodeValue=caption;
  if(paints)rate.setAttribute("aria-describedby",paintingBasisId);else rate.removeAttribute("aria-describedby");
 }
}
function addHourlyDecimalHint(){
 if(route().path!=="/invoice/hourly/")return;
 const regular=$("indFields").querySelector('[data-key="hours"]'),overtime=$("indFields").querySelector('[data-key="overtime"]');
 const hint=el("p","Enter decimal hours. For example, 2.25 hours means 2 hours 15 minutes, not 2 hours 25 minutes.");
 hint.id="indHourlyDecimalHours";hint.className="tiny wide";
 regular.setAttribute("aria-describedby",hint.id);
 overtime.setAttribute("aria-describedby",hint.id);
 overtime.parentElement.after(hint);
}
function movingPersonHours(workers,elapsed){
 if(!/^[1-9]\d{0,8}$/.test(workers))throw Error("Enter a whole number of workers greater than zero.");
 if(!/^\d{1,9}(?:\.\d{1,6})?$/.test(elapsed))throw Error("Enter positive hours per worker with up to six decimal places.");
 const [whole,fraction=""]=elapsed.split("."),scale=1000000n;
 const perWorker=BigInt(whole)*scale+BigInt(fraction.padEnd(6,"0"));
 if(perWorker===0n)throw Error("Enter positive hours per worker.");
 const hours=BigInt(workers)*perWorker;
 if(hours>=1000000000n*scale)throw Error("Billable labor hours exceed the supported limit.");
 const remainder=hours%scale;
 return String(hours/scale)+(remainder?"."+String(remainder).padStart(6,"0").replace(/0+$/,""):"");
}
function addMovingHoursHelper(){
 if(route().industry!=="moving-company")return;
 const hours=$("indFields").querySelector('[data-key="hours"]');
 hours.parentElement.firstChild.nodeValue=movingHoursLabel;
 hours.setAttribute("aria-describedby","indMovingBasis");
 const basis=el("p","For a per-worker rate, enter the total hours for all workers. For a whole-crew rate, enter the elapsed crew hours once. For Moving labor, choose Use Billable labor hours as the quantity source to apply this value.");
 basis.id="indMovingBasis";basis.className="tiny wide";
 const helper=el("details");helper.id="indMovingHoursHelper";helper.className="wide";
 const summary=el("summary","Calculate hours for a per-worker rate");
 const description=el("p","Use this helper when each worker worked the same time at a per-worker rate. For different hours, combine the person-hours yourself or itemize the labor charges separately. Nothing changes until you choose Apply.");description.className="tiny";
 const row=el("div");row.className="fields";
 const labeled=(caption,id,mode,max)=>{
  const label=el("label",caption),input=el("input");input.id=id;input.inputMode=mode;input.maxLength=max;label.append(input);row.append(label);return input;
 };
 const workers=labeled("Number of workers","indMovingWorkers","numeric",9);
 const elapsed=labeled("Hours per worker","indMovingElapsed","decimal",16);
 const apply=el("button","Apply to Billable labor hours");apply.id="indMovingApply";apply.type="button";
 const note=el("p","");note.id="indMovingStatus";note.className="tiny";note.setAttribute("role","status");
 helper.append(summary,description,row,apply,note);
 const calculate=()=>movingPersonHours(workers.value.trim(),elapsed.value.trim());
 function update(){
  if(!workers.value.trim()||!elapsed.value.trim()){note.textContent="Enter the number of workers and the hours per worker.";return;}
  try{note.textContent=calculate()+" billable labor hours ready to apply."}
  catch(error){note.textContent=error.message;}
 }
 // These controls are not document inputs, so typing here never queues an autosave.
 helper.addEventListener("input",event=>{event.stopPropagation();update();});
 helper.addEventListener("change",event=>event.stopPropagation());
 helper.addEventListener("click",event=>event.stopPropagation());
 apply.onclick=()=>{
  if(apply.disabled||hours.disabled)return;
  try{
   const value=calculate();
   hours.value=value;hours.dispatchEvent(new Event("input",{bubbles:true}));
   note.textContent="Applied "+value+" as Billable labor hours.";
  }catch(error){note.textContent=error.message;}
 };
 hours.parentElement.after(basis,helper);
 update();
}
function requireScope(input){
 const kind=route().kind;
 if(kind!=="invoice"&&!input.scope.trim())throw Error("Enter a scope for this "+kind+".");
 return input;
}
function render(){adjust.hidden=method.value!=="period";const box=$("indPaper");box.replaceChildren();box.classList.remove("preview-empty");try{const input=read();syncRoofQuantities(input);syncHotelQuantities(input);syncProfileQuantities(input);syncDaycareQuantities();current=compileIndustry(requireScope(requireCateringGuests(input,true)));if(active?.status==="issued"){current={...current,status:active.voidInfo?"void":"issued",notice:active.voidInfo?"Voided invoice. Original record retained.":"Issued invoice snapshot. Payment status is tracked separately."}}if(quoteLocked(active)){current={...current,status:quoteState(active),notice:"Quote status recorded locally. No payment is implied."}}const d=rowsForCurrent();logo.attach(box);box.append(el("h2",current.title.toUpperCase()));for(const r of d.rows.slice(1))box.append(el("p",r.join(": ")));const t=el("table"),head=el("thead"),tr=el("tr");for(const cell of d.items[0])tr.append(el("th",cell));head.append(tr);t.append(head);const body=el("tbody");for(const row of d.items.slice(1)){const r=el("tr");for(const cell of row)r.append(el("td",cell));body.append(r)}t.append(body);box.append(t);for(const row of d.totals){const p=el("p",row.join(": "));if(row[0]==="Total")p.className="op-total";box.append(p)}if(d.notes)box.append(el("p","Notes: "+d.notes));box.append(el("p",d.notice));$("indError").textContent=""}catch(e){current=null;box.classList.add("preview-empty");box.append(el("h2","Your document preview"),el("p","Enter the document number, business, customer and applicable industry details. Review quantities, rates and taxes."),el("p","No document is generated until the required details are valid."));$("indError").textContent=e.message}syncRentalQuantities();for(const id of ["indWord","indPrint","indExcel"])$(id).disabled=!current||!!active?.voidInfo;syncLandscapeFormula();controls()}
function syncMode(){const p=v("indMode")==="progress";$("indProgress").hidden=!p;$("indItems").hidden=p;render()}
function syncTruckingNotesHint(r){
 const id="indTruckingWeightNote",notes=$("indNotes"),existing=$(id);
 const ids=(notes.getAttribute("aria-describedby")||"").split(/\s+/).filter(Boolean);
 const other=ids.filter(value=>value!==id);
 if(r.path==="/invoice/trucking/"&&r.industry==="trucking"&&r.kind==="invoice"){
  if(!existing){
   const hint=el("p","Record cargo weight and its unit in Notes for reference. Weight does not affect the total.");
   hint.id=id;hint.className="tiny";notes.closest("label").after(hint);
  }
  notes.setAttribute("aria-describedby",[...other,id].join(" "));
 }else{
  existing?.remove();
  if(ids.includes(id)){
   if(other.length)notes.setAttribute("aria-describedby",other.join(" "));
   else notes.removeAttribute("aria-describedby");
  }
 }
}
function syncHandymanCalloutHint(path){
 const existing=$(handymanCalloutHintId);
 if(path!==handymanInvoicePath){existing?.remove();return}
 if(existing)return;
 const hint=el("p","A Call-out fee adds the full amount you enter. It does not apply a minimum charge. If you agreed to a minimum, only the difference below that minimum is extra.");
 hint.id=handymanCalloutHintId;hint.className="tiny";
 $("indLines").before(hint);
}
function setup(){const r=route(),p=profile();syncTruckingNotesHint(r);syncHandymanCalloutHint(r.path);$("indFields").replaceChildren(...p.fields.map(([k,label,type])=>field(label,k,"",type||"text")));addCateringGuestCountHint();addPaintingRateHint();addHourlyDecimalHint();addMovingHoursHelper();$("indLines").replaceChildren();addLine();$("indMode").value="items";$("indModeWrap").hidden=!(r.kind==="invoice"&&r.industry==="construction");$("indProgress").replaceChildren(...[["Contract amount","contract","0"],["Approved changes","approved_change","0"],["Cumulative completion %","completion_percent","0"],["Prior gross billing","prior_gross","0"],["Retainage %","retainage_percent","0"],["Prior retainage held","prior_held","0"],["Retainage release","release","0"],["Tax %","taxRate","0"]].map(([l,k,value])=>field(l,k,value,"decimal")),retention,adjust);method.value="";align.value="0";$("indTargetLabel").textContent=r.kind==="invoice"?"Due date":"Valid until";$("indScope").required=r.kind!=="invoice";$("indScopeWrap").firstChild.nodeValue="Scope / assumptions / exclusions ("+($("indScope").required?"required":"optional")+")";const preset=presetFor(r.path);$("indPreset").hidden=!preset;$("indPreset").textContent=preset?"Apply "+preset.label+" preset":"";syncMode()}
if(industryRoutes.some(r=>r.path===document.body.dataset.preset))$("indPath").value=document.body.dataset.preset;
let previous=v("indPath");$("indPath").onchange=()=>{if(active){$("indPath").value=previous;return}if(!confirm("Switch industry tool? Industry fields and charge rows will be reset.")){$("indPath").value=previous;return}previous=v("indPath");logo.set(undefined);setup()};
$("indMode").onchange=syncMode;
$("indAdd").onclick=event=>{
 const keyboard=event.detail===0&&document.activeElement===$("indAdd");
 const row=addLine();render();
 const category=keyboard&&row?.querySelector('[data-key="category"]');
 if(!category||category.disabled)return;
 category.focus({preventScroll:true});
 const {top,bottom}=category.getBoundingClientRect();
 if(top<0||bottom>window.innerHeight)category.scrollIntoView({block:"center",inline:"nearest"});
};
for(const event of ["input","change"])$("indEditor").addEventListener(event,e=>{if(!["indPath","indMode"].includes(e.target.id))render()});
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
 const issued=active?.status==="issued"||quoteLocked(active),locked=busy||issued,changed=dirty(),legacyFraction=fractionalCateringGuests(active?.industryInput);
 // Keep route locked while a saved identity is open.
 for(const x of $("indEditor").querySelectorAll("input,textarea,select,button")){
  if(x.closest("#indLibrary")||["indWord","indExcel","indPrint","landscapingFormula"].includes(x.id))continue;
  x.disabled=locked||linkedAllocationConfirmed||(["indPath","indPreset"].includes(x.id)&&!!active)||!!active?.advancePayment&&["indBusiness","indCustomer","indCurrency"].includes(x.id);
 }
 method.disabled=locked||!!active?.priorProgressId;align.disabled=locked||method.value!=="period";
 const opt=$("indAutoSave");
 opt.disabled=locked||!!linkedAllocationPreview||active?.status!=="draft";
 if(issued||!active) stopAuto();
 const history=active?.industryHistory||[], historySelect=$("indHistory"), keyHistory=JSON.stringify([active?.id,history.map(h=>[h.revision,compatibleIndustryRevision(h)])]);
 if(historySelect.dataset.key!==keyHistory){
  const previous=historySelect.value;
  const sameRecord=historySelect.dataset.documentId===active?.id;
  historySelect.dataset.documentId=active?.id??"";historySelect.dataset.key=keyHistory;
  historySelect.replaceChildren(...history.map(h=>new Option("Revision "+h.revision+(compatibleIndustryRevision(h)?"":" (read-only)"),String(h.revision))));
  if(sameRecord&&history.some(h=>String(h.revision)===previous))historySelect.value=previous;
 }
 historySelect.disabled=locked||!history.length;
 updateIndustryHistoryRestore();
 $("indNextPeriod").disabled=busy||active?.status!=="issued"||!!active.voidInfo||active.industryInput.mode!=="progress";
 logo.controls();
 $("indSave").disabled=locked;
 $("indNew").disabled=busy;$("indOpen").disabled=busy;$("indSaved").disabled=busy;
 $("indCopy").disabled=busy||!active||changed||legacyFraction||isCleaningLinkedQuote(active?.industryInput);
 updateIndustryDeleteControl();
 updateQuoteReview(active,saved,changed);
 $("indIssue").disabled=locked||!active||changed||active.kind!=="invoice"||!current;
 const targets=active&&(!quoteLocked(active)||quoteState(active)==="accepted")?industryTargets(active.industryInput.path).filter(r=>r.path!==cleaningLinkedQuotePath||r51.enabled):[],key=targets.map(r=>r.path).join(",");
 r51.sync(route()?.path===cleaningEstimatePath);
 stableRows.sync(route()?.path===cleaningEstimatePath);
 if($("indConvertTarget").dataset.path!==key){$("indConvertTarget").dataset.path=key;$("indConvertTarget").replaceChildren(...targets.map(r=>new Option(r.path===cleaningLinkedQuotePath?"Cleaning quote":r.kind,r.path)))}
 $("indConvertTarget").disabled=busy||changed||!targets.length||legacyFraction;
 $("indConvert").disabled=busy||changed||!targets.length||legacyFraction||!active?.document.number.trim();
 $("indRecord").textContent=active?(quoteLocked(active)?("Quote · "+quoteState(active)+" · Read-only"):active.status==="issued"?"Issued · Read-only":"Draft · Revision "+active.revision+(changed?" · Unsaved changes":""))+(active.sourceDocumentId?" · Linked conversion":""):"No saved industry document open";updateQuoteControls();updateDepositControls();updateLinkedAllocationControls(changed);updateLinkedEstimateHint();
}
async function refresh({background=false}={}){
 const request=++libraryReadRevision;
 try{
  const rows=(await listDocuments()).filter(r=>r.industryInput);
  // An older passive read must not overwrite the list returned after a save/open.
  if(request!==libraryReadRevision)return;
  const select=$("indSaved"),id=active?.id||select.value;
  const options=document.createDocumentFragment();
  options.append(new Option("Choose a saved industry document",""));
  for(const r of rows)options.append(new Option(profiles[industryDocumentRoute(r.industryInput.path).industry].name+" · "+r.kind+" · "+(r.document.number||"Unnumbered")+" · "+r.status,r.id));
  select.replaceChildren(options);
  saved=rows;updateQuoteReview(active,saved,dirty());updateLinkedEstimateHint();updateIndustryDeleteControl();
  if(saved.some(r=>r.id===id))select.value=id;
 }catch(e){
  if(!background)throw e;
  if(request===libraryReadRevision&&!busy)message("Saved industry documents could not load: "+e.message);
 }
}
function applyRecord(r){
 clearLinkedAllocationReview();linkedAllocationStatus.textContent="";
 if(active?.id!==r.id)stopAuto();else if($("indAutoSave").checked)autoStatus("Automatic saving enabled for this draft.");
 active=r;autoSaveInterruptedId=null;manualSave.clear();const d=r.industryInput;logo.set(d.logo);setIndustryPath(d.path);previous=d.path;setup();
 for(const [id,k] of Object.entries({indNumber:"number",indBusiness:"business",indCustomer:"customer",indDate:"date",indTarget:"target",indCurrency:"currency",indScope:"scope",indNotes:"notes",indDiscount:"discount",indMode:"mode"}))$(id).value=d[k];
 $("indInclusive").checked=d.inclusive;
 for(const x of $("indFields").querySelectorAll("[data-key]"))x.value=d.fields[x.dataset.key]||"";
 method.value=d.progress.rounding||"";align.value=d.progress.align||"0";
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
let transientAutoNotice=false;
function autoStatus(text,transient=false){
 transientAutoNotice=transient;
 $("indAutoStatus").textContent=text;
}
function stopAuto(){clearTimeout(autoTimer);autoTimer=undefined;if($("indAutoSave").checked){$("indAutoSave").checked=false;autoStatus("Automatic saving is off.")}}
function scheduleAuto(){
 clearTimeout(autoTimer);autoTimer=undefined;
 if(!$("indAutoSave").checked||busy||linkedAllocationPreview||active?.status!=="draft"||quoteLocked(active))return;
 if(!dirty()){
  if(transientAutoNotice)autoStatus("Automatic saving enabled for this draft.");
  return;
 }
 const selected=active;
 autoStatus("Unsaved changes; automatic save pending.",true);
 autoTimer=setTimeout(async()=>{
  autoTimer=undefined;
  if(active!==selected||busy||!$("indAutoSave").checked||!dirty())return;
  let input;
  try{input=requireCateringGuests(read());canonicalIndustry(input)}catch{autoStatus("Automatic save paused: correct invalid fields.",true);return}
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
// Opening the list does not replace the active draft. Keep typing and autosave available.
$("indLibrary").addEventListener("toggle",()=>{if($("indLibrary").open&&!busy)void refresh({background:true})});
$("indRestore").onclick=async event=>{
 const button=event.currentTarget,keyboard=event.detail===0&&document.activeElement===button;
 if(button.disabled)return;
 let restored=false;
 await action(async()=>{
  const target=selectedIndustryRevision();
  if(!target||!compatibleIndustryRevision(target)||!confirm("Restore this revision as a new draft revision? Unsaved edits will be replaced."))return;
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
 const input=requireScope(requireCateringGuests(read())),review=linkedAllocationPreview,selected=active;
 let saved;
 if(review&&linkedAllocationConfirmed){
  try{saved=await manualSave.run(()=>saveLinkedStableAllocation(selected,review.token,review.input))}
  catch(e){clearLinkedAllocationReview();linkedAllocationStatus.textContent=e.message;throw e;}
 }else{if(review)clearLinkedAllocationReview();saved=await manualSave.run(()=>saveIndustry(input,active));}
 applyRecord(saved);
 try{await refresh()}catch{message("Industry document saved, but the library list could not refresh.");return}
 message("Industry document saved.");
});
function openSavedById(id){return action(async()=>{
 if(!confirm("Replace current editor contents? Unsaved edits will be lost."))return;
 // A failed read leaves the current editor intact. Return normally so action()
 // can rearm its pending save. Never retry failed writes here.
 try{await refresh()}catch(e){message("Could not open document: "+e.message);return}
 const r=saved.find(x=>x.id===id);
 if(!r){message("Select a saved industry document.");return}
 applyRecord(r);message("Industry document opened.");
})}
$("indOpen").onclick=()=>openSavedById($("indSaved").value);
$("indNew").onclick=()=>{if(busy||!confirm("Start a new blank industry document?"))return;clearLinkedAllocationReview();manualSave.clear();if(isCleaningLinkedQuote(active?.industryInput)){setIndustryPath(cleaningEstimatePath);previous=cleaningEstimatePath;}active=null;logo.set(undefined);for(const id of ["indNumber","indBusiness","indCustomer","indScope","indNotes"])$(id).value="";$("indDate").value=today();$("indTarget").value=today();$("indDiscount").value="0";$("indInclusive").checked=false;setup();message("New blank document.")};
$("indCopy").onclick=()=>action(async()=>{if(dirty()||!active)throw Error("Save changes first.");if(fractionalCateringGuests(active.industryInput))throw Error(guestCountError);const copiesIssuedInvoice=active.kind==="invoice"&&(active.status==="issued"||Boolean(active.trackerId));if(!confirm(copiesIssuedInvoice?"Create a separate draft with a new ID and a blank invoice number? This is not a correction. It will not change or void the original invoice or clear its outstanding balance.":"Create independent copy with a blank number?"))return;applyRecord(await deriveIndustryDocument(active,"copy",today()));await refresh();message(copiesIssuedInvoice?"Separate draft created. The original invoice and its outstanding balance are unchanged. Assign a new number.":"Independent industry copy created.")});
$("indConvert").onclick=()=>action(async()=>{if(dirty()||!active)throw Error("Save changes first.");if(fractionalCateringGuests(active.industryInput))throw Error(guestCountError);const source=active,target=$("indConvertTarget").value,selection=quoteUseSelection(source,"direct-invoice","Create a linked draft with a blank number? No acceptance or payment is recorded.",confirm,today);if(!selection)return;applyRecord(await deriveIndustryDocument(source,target,selection.asOf,selection.review));await refresh();message("Linked industry draft created.")});
$("indDelete").onclick=()=>{if($("indDelete").disabled||hasKnownDependentIndustryDocument(active))return;return action(async()=>{if(!active||!confirm(active.sourceDocumentId?"Permanently discard this linked invoice draft and any unsaved edits? The original source stays saved; no issued invoice or payment is removed.":"Delete this unlinked draft?"))return;await deleteDocument(active);manualSave.clear();active=null;logo.set(undefined);for(const id of ["indNumber","indBusiness","indCustomer","indScope","indNotes"])$(id).value="";$("indDiscount").value="0";$("indInclusive").checked=false;setup();await refresh();message("Industry draft deleted.")})};
$("indIssue").onclick=()=>action(async()=>{if(!active||dirty()||!current)throw Error("Save complete invoice before issuing.");if(!confirm("Confirm this invoice has actually been issued. It will be locked and added to the tracker; nothing is sent."))return;applyRecord(await issueIndustry(active,read(),today()));await refresh();message("Industry invoice issued and added to tracker.")});

function updateQuoteControls(){
 if(isCleaningLinkedQuote(active?.industryInput)){$("indQuotePanel").hidden=true;return}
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
 const d={...industryRows(current),logo:logo.get()};if(active?.advancePayment&&["/invoice/contractor/","/invoice/event-planner/"].includes(current.path)){
  const p=active.advancePayment;if(current.business.trim()!==p.business||current.customer.trim()!==p.customer||current.currency!==p.currency||current.date<p.date)throw Error("Deposit-linked parties, currency and earliest issue date cannot change.");
  d.rows.push(...depositRows(active,current.totals.total));
  if(current.status==="draft")d.notice="Draft billing document with a confirmed deposit.";
  d.notice+=" Deposit applied once; balances shown here exclude later tracker transactions.";
 }return d;
}
function updateDepositControls(){
 const visible=["/invoice/contractor/","/invoice/event-planner/"].includes(route()?.path),p=active?.advancePayment;
 $("indDepositPanel").hidden=!visible;if(!visible)return;
 const panel=$("indDepositPanel"),key=active?.id||"";
 if(panel.dataset.key!==key||p){
  panel.dataset.key=key;
  $("indDepositDate").value=p?.date??today();
  $("indDepositAmount").value=p?.amount??"";
  $("indDepositMethod").value=p?.method??"Bank transfer";
  $("indDepositReference").value=p?.reference??"";
  $("indDepositConfirmed").checked=!!p;
 }
 const locked=busy||!active||active.status!=="draft"||dirty()||!!p;
 for(const id of ["indDepositDate","indDepositAmount","indDepositMethod","indDepositReference","indDepositConfirmed","indDepositSave"])$(id).disabled=locked;
 $("indDepositInfo").textContent=p?"Recorded payment "+p.id+" · "+p.currency+" "+p.amount+" · "+p.date+" · "+p.method+" · "+p.reference+(active.status==="issued"?" · linked at issuance":" · awaiting invoice issuance"):"Save the invoice draft first. Record only a real payment; it does not reduce the invoice total.";
}
for(const id of ["indDepositDate","indDepositAmount","indDepositMethod","indDepositReference"]){
 for(const event of ["input","change"])$(id).addEventListener(event,()=>{
  if(!active?.advancePayment)$("indDepositConfirmed").checked=false;
 });
}
$("indDepositSave").onclick=()=>action(async()=>{
 if(!active||dirty()||!$("indDepositConfirmed").checked)throw Error("Save the draft and confirm actual payment.");
 if(!confirm("Record this actual pre-issue payment?\n"+active.document.currency+" "+v("indDepositAmount")+" · "+v("indDepositDate")+" · "+v("indDepositMethod")+" · "+v("indDepositReference")+"\nThe payment ID is retained and linked once when the invoice is issued. It cannot be deleted or transferred to another draft in this version."))return;
 applyRecord(await saveContractorDeposit(active,{date:v("indDepositDate"),amount:v("indDepositAmount"),method:v("indDepositMethod"),reference:v("indDepositReference"),confirmed:true},today()));await refresh();message("Confirmed deposit recorded.");
});

$("indPreset").onclick=()=>{
 if(active||busy)return;
 const p=presetFor(route().path);if(!p||!confirm("Apply this preset? Existing charge rows will be replaced by blank pricing rows. Existing scope text will be kept."))return;
 const scope=$("indScope");if(!scope.value.trim())scope.value=p.scope;
 $("indLines").replaceChildren();
 for(const [category,description] of p.charges.length?p.charges:profile().charges.map(x=>[x[0],x[1]]))addLine({category,description,quantity:"1",price:"0",taxRate:"0",source:"manual"});
 render();
};
}

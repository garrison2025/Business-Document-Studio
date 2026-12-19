import {logoEditor} from "./logo-editor.mjs";
import {canonicalInput} from "./core/operation-workflow.mjs";
import {listOperations,saveOperation,confirmSavedOperation,linkDelivery,copySavedOperation,removeOperation} from "./operation-store.mjs";
import {compileOperation,operationRows} from "./core/operations.mjs";
import {downloadStructured} from "./structured-export.mjs";
const $=id=>document.getElementById(id),today=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-")};
function node(tag,value){const e=document.createElement(tag);if(value!==undefined)e.textContent=value;return e}
const val=id=>$(id).value;
const operationLineFields=kind=>kind==="delivery"?
 [["Description","description",""],["Ordered","ordered","1"],["Previous","prior","0"],["This dispatch","delivered","0"]]:
 [["Description","description",""],["Qty","quantity","1"],["Unit price","price","0"],["Tax %","taxRate","0"]];
function hasDraftLineChanges(kind){
 const lines=$("opLines");
 if(lines.children.length>1)return true;
 const defaults=new Map(operationLineFields(kind).map(([,key,value])=>[key,value]));
 return [...lines.querySelectorAll("input[data-key]")].some(i=>i.value.trim()!==defaults.get(i.dataset.key));
}
function addLine(data={}){if($("opLines").children.length>=500)return;const row=node("div");row.className="op-row";const fields=operationLineFields(val("opKind"));for(const [label,k,def] of fields){const l=node("label",label),i=node("input");i.dataset.key=k;i.value=data[k]??def;i.maxLength=k==="description"?500:25;if(k!=="description")i.inputMode="decimal";l.append(i);row.append(l)}const b=node("button","×");b.type="button";b.setAttribute("aria-label","Remove item");b.onclick=event=>{
 const keyboard=event.detail===0&&document.activeElement===b;
 const next=keyboard?(row.nextElementSibling||row.previousElementSibling):null;
 row.remove();
 if(!$("opLines").children.length)addLine();
 clearStandaloneDispatchReview();
 render();
 if(keyboard){
  const target=(next||$("opLines").firstElementChild)?.querySelector('[data-key="description"]');
  if(target&&!target.disabled){
   target.focus({preventScroll:true});
   const {top,bottom}=target.getBoundingClientRect();
   if(top<0||bottom>window.innerHeight)target.scrollIntoView({block:"center",inline:"nearest"});
  }
 }
};row.append(b);$("opLines").append(row);return row}
const logo=logoEditor($("opLogo"),$("opLogoClear"),$("opLogoStatus"),()=>{render();});
function read(){return {...(logo.get()?{logo:logo.get()}:{}),kind:val("opKind"),number:val("opNumber"),from:val("opFrom"),to:val("opTo"),date:val("opDate"),reference:val("opReference"),address:val("opAddress"),notes:val("opNotes"),target:val("opTarget"),currency:val("opCurrency"),discount:val("opDiscount"),shipping:val("opShipping"),shippingRate:val("opShippingRate"),inclusive:$("opInclusive").checked,confirmed:$("opConfirmed").checked,approver:val("opApprover"),deliveryTerms:val("opTerms"),lines:[...$("opLines").children].map(r=>Object.fromEntries([...r.querySelectorAll("input")].map(i=>[i.dataset.key,i.value])))}}
let snapshot=null,active=null,busy=false,applying=false;
function render(){const box=$("opPaper");box.replaceChildren();box.classList.remove("preview-empty");try{const raw=read();const pending=active?.status==="draft"&&raw.kind==="delivery";snapshot=compileOperation({...raw,number:raw.number||(pending?"UNNUMBERED DRAFT":"")},today(),{draft:pending});const data={...operationRows(snapshot),logo:logo.get()};if(raw.kind!=="delivery"&&raw.deliveryTerms.trim())data.head.push(["Delivery terms",raw.deliveryTerms]);if(raw.kind==="purchase"&&active?.status==="approved")data.head.push(["Approved by",active.input.approver]);logo.attach(box);box.append(node("h2",snapshot.title.toUpperCase()));for(const [k,v] of data.head.slice(1))box.append(node("p",k+": "+v));const table=node("table"),thead=node("thead"),tr=node("tr");for(const v of data.rows[0])tr.append(node("th",v));thead.append(tr);table.append(thead);const body=node("tbody");for(const r of data.rows.slice(1).filter(r=>r.length===5)){const tr=node("tr");for(const v of r)tr.append(node("td",v));body.append(tr)}table.append(body);box.append(table);for(const r of data.rows.slice(1).filter(r=>r.length===2)){const p=node("p",r.join(": "));if(r[0]==="Total")p.className="op-total";box.append(p)}if(data.notes)box.append(node("p","Notes: "+data.notes));box.append(node("p",data.notice));$("opError").textContent=""}catch(e){snapshot=null;box.classList.add("preview-empty");box.append(node("h2","Your document preview"),node("p","Enter the document number, parties and item or delivery details. Review the scope and applicable quantities."),node("p","No document is generated until the required details are valid."));$("opError").textContent=e.message}for(const id of ["opPrint","opWord","opExcel"])$(id).disabled=!snapshot||busy||active?.input.kind==="delivery"&&active.status!=="dispatched";controls()}
let priorKind=val("opKind");
$("opKind").onchange=()=>{const next=val("opKind"),delivery=next==="delivery";if(active&&!applying){$("opKind").value=priorKind;return}if((priorKind==="delivery")!==delivery){if(!applying&&hasDraftLineChanges(priorKind)&&!confirm("Switch item fields? Existing item rows will be cleared.")){$("opKind").value=priorKind;return}$("opLines").replaceChildren();addLine()}priorKind=next;$("targetWrap").hidden=delivery;$("currencyWrap").hidden=delivery;$("moneyFields").hidden=delivery;$("confirmWrap").hidden=!delivery;$("opApproveWrap").hidden=next!=="purchase";$("opTermsWrap").hidden=delivery;$("opConfirmed").checked=false;$("fromLabel").textContent=next==="purchase"?"Buyer":"From / sender";$("toLabel").textContent=next==="purchase"?"Supplier":"To / recipient";$("targetLabel").textContent=next==="purchase"?"Expected delivery":"Valid until";render()};
// The unsaved checkbox describes the dispatch as reviewed, not later shipment edits.
function clearStandaloneDispatchReview(){
 if(!active&&val("opKind")==="delivery")$("opConfirmed").checked=false;
}
const dispatchReviewFields=new Set(["opNumber","opFrom","opTo","opDate","opReference","opAddress"]);
$("opAdd").onclick=()=>{if(addLine())clearStandaloneDispatchReview();render()};
for(const event of ["input","change"])$("opEditor").addEventListener(event,({target})=>{
 if(target.id==="opKind")return;
 if(dispatchReviewFields.has(target.id)||target.matches("#opLines input[data-key]"))clearStandaloneDispatchReview();
 render();
});
$("opPrint").onclick=()=>{render();if(snapshot&&!(active?.input.kind==="delivery"&&active.status!=="dispatched"))window.print()};
for(const [id,format] of [["opWord","docx"],["opExcel","xlsx"]])$(id).onclick=()=>{render();if(!snapshot||active?.input.kind==="delivery"&&active.status!=="dispatched")return;try{const data={...operationRows(snapshot),logo:logo.get()};if(val("opKind")!=="delivery"&&val("opTerms").trim())data.head.push(["Delivery terms",val("opTerms")]);if(active?.status==="approved")data.head.push(["Approved by",active.input.approver]);downloadStructured(data,snapshot.number,format);$("opStatus").textContent="Document generated locally."}catch(e){$("opStatus").textContent=e.message}};
$("opDate").value=today();$("opTarget").value=today();addLine();if(["purchase","proforma","delivery"].includes(document.body.dataset.preset)){$("opKind").value=document.body.dataset.preset;$("opKind").onchange()}else render();

function dirty(){try{return !!active&&JSON.stringify(canonicalInput(read(),today(),active.status).input)!==JSON.stringify(active.input)}catch{return true}}
function controls(){
 const locked=busy||!!active&&active.status!=="draft",linked=!!active?.sourceId;
 for(const x of $("opEditor").querySelectorAll("input,textarea,select,button")){
  if(x.closest("#opLibrary")||["opWord","opExcel","opPrint"].includes(x.id))continue;
  x.disabled=locked||(x.id==="opKind"&&!!active)||(x.id==="opConfirmed"&&!!active)||(linked&&(["opFrom","opTo","opReference","opAddress","opAdd"].includes(x.id)||x.closest("#opLines")&&x.dataset.key!=="delivered"));
 }
 logo.controls();
 $("opSave").disabled=locked;$("opNew").disabled=busy;$("opOpen").disabled=busy;$("opSaved").disabled=busy;
 $("opCopy").disabled=busy||!active||dirty()||active.input.kind==="delivery";
 $("opDelete").disabled=locked||!active;
 $("opLink").disabled=busy||active?.status!=="approved";
 $("opFinalize").disabled=busy||active?.status!=="draft"||!["purchase","delivery"].includes(active?.input.kind)||dirty();
 $("opFinalize").textContent=active?.input.kind==="purchase"?"Confirm purchase approval":"Confirm actual dispatch";
 $("opRecord").textContent=active?(active.status==="draft"?"Draft · Revision "+active.revision+(dirty()?" · Unsaved changes":""):active.status==="approved"?"Approved purchase order · Read-only":"Confirmed dispatch · Read-only")+(linked?" · Linked shipment "+active.sequence:""):"No saved operation open";
}
let saved=[];
async function refresh(){saved=await listOperations();const id=active?.id||val("opSaved");$("opSaved").replaceChildren(new Option("Choose a saved document",""));for(const r of saved)$("opSaved").append(new Option(r.input.kind+" · "+(r.input.number||"Unnumbered")+" · "+r.status+(r.sourceId?" · Shipment "+r.sequence:""),r.id));if(saved.some(r=>r.id===id))$("opSaved").value=id}
function applyRecord(r){
 approverFeedback();active=r;const d=r.input;logo.set(d.logo);applying=true;$("opKind").value=d.kind;$("opKind").onchange();applying=false;
 for(const [k,id] of Object.entries({number:"opNumber",from:"opFrom",to:"opTo",date:"opDate",reference:"opReference",address:"opAddress",notes:"opNotes",target:"opTarget",currency:"opCurrency",discount:"opDiscount",shipping:"opShipping",shippingRate:"opShippingRate",approver:"opApprover",deliveryTerms:"opTerms"}))$(id).value=d[k];
 $("opInclusive").checked=d.inclusive;$("opConfirmed").checked=d.confirmed;
 $("opLines").replaceChildren();d.lines.forEach(addLine);render();$("opSaved").value=r.id;
}
const message=s=>$("opLibraryStatus").textContent=s;
function draftFieldMessage(input){
 const delivery=input.kind==="delivery",fields=[
  [input.from,$("fromLabel").textContent],[input.to,$("toLabel").textContent],
  ...(delivery?[[input.reference,"Reference / related order"]]:[]),
  ...(input.kind!=="proforma"?[[input.address,"Destination / delivery address"]]:[])
 ];
 const missing=fields.find(([value])=>!value.trim());
 if(missing)return "Required for this draft: "+missing[1]+".";
 const row=input.lines.findIndex(l=>!l.description.trim());
 return row<0?"":"Enter the description for item "+(row+1)+".";
}
async function action(fn,focusError=false){
 if(busy)return;busy=true;message("");controls();
 try{await fn()}
 catch(e){
  message(e.message);
  if(focusError&&[document.body,$("opSave")].includes(document.activeElement)){
   const feedback=$("opLibraryStatus");feedback.tabIndex=-1;feedback.focus({preventScroll:true});feedback.scrollIntoView({block:"center"});
  }
 }finally{busy=false;render()}
}
$("opLibrary").addEventListener("toggle",()=>{if($("opLibrary").open)action(refresh)});
$("opSave").onclick=()=>action(async()=>{
 const input=read();
 try{active=await saveOperation(input,active,today())}
 catch(e){
  if(e.message==="Missing or invalid document field"){
   const guidance=draftFieldMessage(input);if(guidance)throw Error(guidance);
  }
  throw e;
 }
 applyRecord(active);await refresh();message("Operation draft saved.")
},true);
$("opOpen").onclick=()=>action(async()=>{const id=val("opSaved");if(!confirm("Replace current editor contents? Unsaved changes will be lost."))return;await refresh();const r=saved.find(x=>x.id===id);if(!r)throw Error("Select a saved operation.");applyRecord(r);message("Operation opened.")});
function blank(){approverFeedback();active=null;logo.set(undefined);for(const id of ["opNumber","opFrom","opTo","opReference","opAddress","opNotes","opApprover","opTerms"])$(id).value="";$("opDate").value=today();$("opTarget").value=today();for(const id of ["opDiscount","opShipping","opShippingRate"])$(id).value="0";$("opConfirmed").checked=false;$("opInclusive").checked=false;$("opLines").replaceChildren();addLine();render()}
$("opNew").onclick=()=>{if(busy||!confirm("Start a new blank operation?"))return;blank();message("New blank operation.")};
$("opCopy").onclick=()=>action(async()=>{if(!active||dirty()||!confirm("Create an independent unconfirmed copy with a blank number?"))return;applyRecord(await copySavedOperation(active,today()));await refresh();message("Independent operation copy created.")});
$("opDelete").onclick=()=>action(async()=>{if(!active||!confirm("Delete the unconfirmed draft?"))return;await removeOperation(active,today());blank();await refresh();message("Operation draft deleted.")});
$("opLink").onclick=()=>action(async()=>{if(!active||!confirm("Create a linked unconfirmed shipment draft from this approved order? No dispatch is recorded yet."))return;applyRecord(await linkDelivery(active,today()));await refresh();message("Linked delivery draft created.")});
function approverFeedback(text=""){
 const input=$("opApprover"),feedback=$("opApproverError");
 feedback.textContent=text;feedback.hidden=!text;
 if(text){input.setAttribute("aria-invalid","true");input.setAttribute("aria-describedby",feedback.id)}
 else{input.removeAttribute("aria-invalid");input.removeAttribute("aria-describedby")}
}
$("opApprover").addEventListener("input",()=>{if(val("opApprover").trim()&&!$("opApproverError").hidden)approverFeedback()});
$("opFinalize").onclick=()=>{
 if(busy)return;
 if(active?.status==="draft"&&active.input.kind==="purchase"&&!dirty()&&!val("opApprover").trim()){
  message("");approverFeedback("Enter the approving person before confirming purchase approval.");
  const input=$("opApprover");
  input.focus({preventScroll:true});
  const {top,bottom}=input.getBoundingClientRect();
  if(top<0||bottom>window.innerHeight)input.scrollIntoView({block:"center",inline:"nearest"});
  return;
 }
 return action(async()=>{
  if(!active||dirty())throw Error("Save changes first.");
  const purchase=active.input.kind==="purchase";
  if(!confirm(purchase?"Confirm that this purchase order was actually approved by the named approver? It will be read-only.":"Confirm that these quantities were actually dispatched? The record will be read-only, with no payment or receipt created."))return;
  applyRecord(await confirmSavedOperation(active,today()));await refresh();message(purchase?"Purchase order approved.":"Actual dispatch confirmed.");
 });
};

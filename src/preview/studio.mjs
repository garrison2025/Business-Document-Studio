import {mountAttachments} from "./attachments-ui.mjs";
var attachmentPanel;
import * as documentStore from "./document-store.mjs";
import {canStartReplacement} from "./core/formal-replacement.mjs";
import {replacementWritesEnabled,saveReplacementDraft,reviewReplacementIssue,issueReplacement} from "./replacement-store.mjs";
import {mountCompanyBrands} from "./company-brand-ui.mjs";
import {mountPairedBackup} from "./paired-backup-ui.mjs";
import {eligibleOriginal,correctionContext,createCorrection,checkCorrection,correctionLimit} from "./core/correction-draft.mjs";
import {makeDocumentZip} from "./document-zip.mjs";
import {makePdf} from "./pdf.mjs";
import {logoData,encodeCanvasLogo} from "./core/document-logo.mjs";
import {openWorkspace} from "./workspace-db.mjs";
import {workRows,workProjection} from "./core/work-workflow.mjs";
import {downloadStructured} from "./structured-export.mjs";
import {changeWork} from "./document-store.mjs";
import {quoteLocked,quoteState,quoteTargets} from "./core/quote-lifecycle.mjs";
import {changeQuoteState} from "./document-store.mjs";
import {parseDocumentBackup} from "./core/document-backup.mjs";
import {tx as workspaceTx,listDocuments,saveDocument,deriveDocument,deleteDocument,issueDocument,exportDocumentBackup,readWorkspaceTheme,saveWorkspaceTheme,previewDocumentImport,importDocumentBackup,previousWorkspaceBackup,restoreRevision} from "./document-store.mjs";
import {cleanDocument,conversionTargets,contactFields,contactText} from "./core/documents.mjs";
import {listLibrary,addParty,addCatalog,deleteEntry} from "./library-store.mjs";
import {saveIssued} from "./tracker-store.mjs";
import {invoice,dueDate} from "./core/calculations.mjs";
import {makeDocx,makeXlsx,formulaCompatible,makeFormulaXlsx} from "./exports.mjs";
function assignNumberSafely(...args){if(typeof documentStore.assignAndSaveNumber!=="function")throw Error("Workspace files are from different versions. Reload the latest workspace; saved data has not been removed.");return documentStore.assignAndSaveNumber(...args)}
const $=id=>document.getElementById(id), ids=["kind","currency","style","business","customer","number","issueDate","dueDate","discount","shipping","shippingRate","notes"];
const today=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-")};
const contactIds=Object.keys(contactFields);
let logo,logoRevision=0;
let undoLines=[],redoLines=[];
function rememberLines(){undoLines.push(read().lines);if(undoLines.length>30)undoLines.shift();redoLines=[]}
function restoreLines(from,to){if(!from.length)return;to.push(read().lines);const lines=from.pop();$("items").replaceChildren();lines.forEach(addLine);render()}
function keepLineIds(){const rows=[...$("items").children],used=new Set(rows.map(r=>r.dataset.lineId).filter(Boolean));rows.forEach((r,i)=>{if(!r.dataset.lineId){let id=String(i).padStart(4,"0");if(used.has(id))id="z"+crypto.randomUUID();r.dataset.lineId=id;used.add(id)}})}
let proposalSource=null,replacementSource=null,replacementPending=null;
let documents=[];
let example=false,current=null,snapshot=null,activeDocument=null,documentBusy=false,autoSaving=false,autoTimer=null,autoSaveInterruptedId=null,quickBusy=false;
const status=s=>$("status").textContent=s, precision=c=>c==="JPY"?0:c==="KWD"?3:2;
function field(label,key,value){const l=document.createElement("label");l.textContent=label;const i=document.createElement("input");i.dataset.key=key;i.value=value;i.maxLength=key==="description"?500:25;if(key!=="description")i.inputMode="decimal";l.append(i);return l}
function addLine(d={description:"",quantity:"1",price:"0",taxRate:"0"}){
 if($("items").children.length>=1000)return;const r=document.createElement("div");r.className="item";if(d.id)r.dataset.lineId=d.id;
 for(const [label,k] of [["Description","description"],["Qty","quantity"],["Rate","price"],["Tax %","taxRate"]])r.append(field(label,k,d[k]));
 const label=document.createElement("label");label.textContent="Line discount type";const mode=document.createElement("select");mode.dataset.discountMode="1";for(const [v,t] of [["none","None"],["amount","Amount"],["percent","Percent"]])mode.append(new Option(t,v));mode.value=d.discountPercent!==undefined?"percent":d.lineDiscount!==undefined?"amount":"none";label.append(mode);r.append(label);
 const dl=document.createElement("label");dl.textContent="Line discount value";const value=document.createElement("input");value.dataset.discountValue="1";value.inputMode="decimal";value.maxLength=25;value.value=d.discountPercent??d.lineDiscount??"0";dl.append(value);r.append(dl);
 mode.onchange=()=>{value.value="0";render()};const b=document.createElement("button");b.type="button";b.textContent="×";b.setAttribute("aria-label","Remove line item");b.onclick=e=>{
  const restoreFocus=e.detail===0&&document.activeElement===b;
  const adjacent=r.nextElementSibling||r.previousElementSibling;
  const items=$("items");
  rememberLines();r.remove();if(!items.children.length)addLine();render();
  if(restoreFocus){
   const description=(adjacent||items.firstElementChild)?.querySelector('[data-key="description"]');
   if(description){
    description.focus({preventScroll:true});
    const area=description.getBoundingClientRect();
    if(area.top<0||area.bottom>innerHeight)description.scrollIntoView({block:"center",inline:"nearest"});
   }
  }
 };r.append(b);
 const edits=document.createElement("div");edits.className="line-edit-controls";
 for(const [name,label,action] of [["Move up","Move line up",()=>{const prev=r.previousElementSibling;if(prev){keepLineIds();r.parentElement.insertBefore(r,prev)}}],["Move down","Move line down",()=>{const next=r.nextElementSibling;if(next){keepLineIds();r.parentElement.insertBefore(next,r)}}],["Duplicate","Duplicate line",()=>{if($("items").children.length>=1000)return;keepLineIds();const line=read().lines[[...$("items").children].indexOf(r)];addLine({...line,id:"z"+crypto.randomUUID()});r.after($("items").lastElementChild)}]]){
  const button=document.createElement("button");button.type="button";button.textContent=name;button.setAttribute("aria-label",label);button.onclick=()=>{rememberLines();action();render();button.focus({preventScroll:true})};edits.append(button);
 }r.append(edits);$("items").append(r)
}
function read(){return {...(logo?{logo}:{}),...Object.fromEntries(ids.map(id=>[id,$(id).value])),...Object.fromEntries(contactIds.filter(id=>$(id).value).map(id=>[id,$(id).value])),inclusive:$("inclusive").checked,example,lines:Array.from($("items").children,r=>{const l=Object.fromEntries(Array.from(r.querySelectorAll("input[data-key]"),i=>[i.dataset.key,i.value]));if(r.dataset.lineId)l.id=r.dataset.lineId;const mode=r.querySelector("[data-discount-mode]").value,value=r.querySelector("[data-discount-value]").value;if(mode==="amount")l.lineDiscount=value;else if(mode==="percent")l.discountPercent=value;return l})}}
function calc(d){if(!["invoice","estimate","quote"].includes(d.kind)||!["USD","EUR","GBP","CAD","AUD","JPY","KWD"].includes(d.currency))throw Error("Invalid document type or currency.");dueDate({date:d.issueDate,net_days:0});dueDate({date:d.dueDate,net_days:0});if(d.dueDate<d.issueDate)throw Error("Due date / validity cannot precede issue date.");const dp=precision(d.currency);return invoice({lines:d.lines,discount:d.discount,shipping:d.shipping,shipping_rate:d.shippingRate,inclusive:d.inclusive,dp,details:true})}
function render(){const d=current=read(),img=$("pvLogo");img.hidden=!logo;if(logo){const url="data:image/png;base64,"+logo;if(img.getAttribute("src")!==url)img.src=url}else img.removeAttribute("src");$("paper").className="paper "+d.style;for(const [id,v] of [["pvKind",d.kind.toUpperCase()],["pvBusiness",d.business||"Your business"],["pvCustomer",d.customer||"Customer name"],["pvNumber",d.number],["pvDate",d.issueDate+" · "+d.dueDate],["pvNotes",d.notes],["dueLabel",d.kind==="invoice"?"Due date":"Valid until"]])$(id).textContent=v;$("pvExample").hidden=!example&&!isReplacementDraft();$("pvExample").textContent=isReplacementDraft()?"REPLACEMENT DRAFT — NOT ISSUED":"EXAMPLE — NOT A REAL TRANSACTION";for(const side of ["business","customer"]){const el=$(side==="business"?"pvBusinessContact":"pvCustomerContact");el.textContent=contactText(d,side);el.hidden=!el.textContent;}$("pvItems").replaceChildren();$("totals").replaceChildren();try{snapshot=calc(d);$("error").textContent="";d.lines.forEach((l,i)=>{const tr=document.createElement("tr");for(const v of [(l.description||"Item")+(l.discountPercent!==undefined||l.lineDiscount!==undefined?" · discount "+(l.discountPercent!==undefined?l.discountPercent+"%":d.currency+" "+l.lineDiscount)+" ("+snapshot.line_discounts[i]+")":""),l.quantity,l.price,snapshot.gross[i]]){const td=document.createElement("td");td.textContent=v;tr.append(td)}$("pvItems").append(tr)});for(const [label,v] of [["Subtotal",snapshot.subtotal],["Line discounts",snapshot.line_discount_total],["Document discount",snapshot.document_discount],["Shipping",snapshot.shipping],[d.inclusive?"Tax included":"Tax",snapshot.tax],["Total",snapshot.total]]){const r=document.createElement("div"),dt=document.createElement("dt"),dd=document.createElement("dd");dt.textContent=label;dd.textContent=d.currency+" "+v;r.append(dt,dd);$("totals").append(r)}}catch(e){snapshot=null;$("error").textContent=e.message||"Check amounts and dates."}for(const id of ["print","pdf","docx","xlsx","documentZip"])$(id).disabled=!snapshot||example||!!activeDocument?.voidInfo||isReplacementDraft();$("xlsxFormula").disabled=!snapshot||example||!!activeDocument?.voidInfo||isReplacementDraft()||!formulaCompatible(d);$("xlsxFormula").title=d.lines.some(l=>l.lineDiscount!==undefined||l.discountPercent!==undefined)?"Line discounts: use Excel snapshot. Editable formulas do not support this mode.":"Editable formulas with allocated document discount; numeric range limits apply.";$("issue").disabled=!snapshot||example||d.kind!=="invoice"||activeDocument?.status==="issued"||documentBusy||isReplacementDraft()&&!replacementWritesEnabled;updateDocumentControls();scheduleAutosave()}
function blank(){return {kind:"invoice",currency:"USD",style:"classic",business:"",customer:"",number:"",issueDate:today(),dueDate:dueDate({date:today(),net_days:30}),discount:"0",shipping:"0",shippingRate:"0",notes:"",inclusive:false,example:false,lines:[{description:"",quantity:"1",price:"0",taxRate:"0"}]}}
function apply(d){undoLines=[];redoLines=[];logoRevision++;logo=d.logo;$("documentLogo").value="";$("logoStatus").textContent="";for(const id of ids)$(id).value=d[id];for(const id of contactIds)$(id).value=d[id]||"";$("inclusive").checked=d.inclusive;example=d.example===true;$("sample").textContent=example?"Clear example":"Load example";$("items").replaceChildren();d.lines.forEach(addLine);render()}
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
function mutateQuickDraft(expected,value){
 return workspaceTx(["workspace"],"readwrite",(t,q,done)=>{
  const s=t.objectStore("workspace");
  q(s.get("current"),actual=>{
   if(!sameQuickDraft(actual,expected))throw Error(quickRaceMessage);
   q(value===undefined?s.delete("current"):s.put(value,"current"),()=>done(value));
  });
 });
}
const rememberQuickDraft=value=>{seenQuickDraft=Promise.resolve({value})};
const quickFixedType=()=>["invoice","estimate","quote"].includes(document.body.dataset.preset);
const quickLabel=d=>["invoice","estimate","quote"].includes(d?.kind)?d.kind+(d.number?" "+d.number:""):"quick draft";
async function withQuickAction(label,fn){
 if(quickBusy)return;
 quickBusy=true;
 try{await fn()}catch(e){status(label+" failed: "+e.message)}finally{quickBusy=false}
}
const isReplacementDraft=()=>activeDocument?.status==="draft"&&!!activeDocument.formalReplacement;
function ready(review=false){render();if(!snapshot||example||activeDocument?.voidInfo||isReplacementDraft()&&!review)return false;if(!current.business.trim()||!current.customer.trim()||!current.number.trim()||current.lines.some(l=>!l.description.trim())){const alert=$("error");alert.textContent="Enter both parties, a document number and every line description.";alert.tabIndex=-1;alert.focus({preventScroll:true});alert.scrollIntoView({block:"center"});return false}return true}
function download(bytes,type,ext){const url=URL.createObjectURL(new Blob([bytes],{type})),a=document.createElement("a");a.href=url;a.download=(current.number.replace(/[^a-zA-Z0-9_-]/g,"_").slice(0,60)||"document")+"."+ext;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1500);status("File generated locally. Check your downloads.")}
$("sample").onclick=()=>{if(activeDocument){status("Start a new document before loading an example.");return}if(example){apply(blank());return}if((current.business||current.customer||current.lines.some(l=>l.description))&&!confirm("Replace the current form with an example? The saved draft will not change."))return;apply({...blank(),example:true,style:"modern",business:"Northstar Services (example)",customer:"Example customer",number:"EXAMPLE-001",notes:"Illustrative example only.",lines:[{description:"Labor",quantity:"4",price:"80",taxRate:"0"},{description:"Materials",quantity:"1",price:"125",taxRate:"8"}]})};
$("undoLines").onclick=()=>restoreLines(undoLines,redoLines);$("redoLines").onclick=()=>restoreLines(redoLines,undoLines);
$("add").onclick=()=>{if($("items").children.length>=1000)return;rememberLines();const hasIDs=[...$("items").children].some(r=>r.dataset.lineId);addLine();if(hasIDs)keepLineIds();render()};document.addEventListener("input",e=>{if(e.target.matches("input,textarea,select")){if(e.target.closest("#items")){redoLines=[];undoLines=[]}render()}});document.addEventListener("change",e=>{if(e.target.matches("select,input[type=checkbox]"))render()});$("theme").onclick=async()=>{
 if(themeBusy||documentBusy)return;
 const previous=document.body.classList.contains("dark")?"dark":"light",next=previous==="dark"?"light":"dark";
 themeBusy=true;syncThemeButton();applyTheme(next);
 try{await saveWorkspaceTheme(next)}
 catch(e){status("Theme changed for this page only. The preference was not saved: "+e.message)}
 finally{themeBusy=false;syncThemeButton()}
};for(const [id,v] of [["editTab",false],["previewTab",true]])$(id).onclick=()=>{document.body.classList.toggle("show-preview",v);$("editTab").setAttribute("aria-pressed",String(!v));$("previewTab").setAttribute("aria-pressed",String(v))};
$("save").onclick=()=>withQuickAction("Save",async()=>{
 if(activeDocument)throw Error("Use Save in document library for this linked document.");
 const d=validate(read());if(d.example)throw Error("Clear the example before saving.");
 const expected=await currentQuickBaseline();
 if(expected!==undefined&&expected?.kind!==d.kind){
  // Ensure the warning names the current shared draft, not a stale tab's observation.
  if(!sameQuickDraft(await store("readonly",s=>s.get("current")),expected))throw Error(quickRaceMessage);
  if(!confirm("Replace the shared "+quickLabel(expected)+" with this "+d.kind+"? To keep both documents, cancel and use Save in the document library."))return;
 }
 rememberQuickDraft(await mutateQuickDraft(expected,d));status("Draft saved on this device.");
});
$("restore").onclick=()=>withQuickAction("Restore",async()=>{
 if(activeDocument)throw Error("Start a new document before restoring the quick draft.");
 const d=await store("readonly",s=>s.get("current"));
 if(!d){rememberQuickDraft(undefined);status("No saved draft.");return}
 const saved=validate(d),kind=$("kind").value;
 if(quickFixedType()&&saved.kind!==kind){status("Saved draft type: "+saved.kind+". Current document type: "+kind+". Open Quick Create or the "+saved.kind+" generator to restore it. The current form was not changed.");const target=$("status");target.tabIndex=-1;target.focus({preventScroll:true});target.scrollIntoView({block:"center"});return}
 if(!confirm("Replace the current form with the saved draft?"))return;
 if(!sameQuickDraft(await store("readonly",s=>s.get("current")),d))throw Error(quickRaceMessage);
 rememberQuickDraft(d);apply(saved);status("Draft restored.");
});
$("clear").onclick=()=>withQuickAction("Delete",async()=>{
 const expected=await currentQuickBaseline(),actual=await store("readonly",s=>s.get("current"));
 if(!sameQuickDraft(actual,expected))throw Error(quickRaceMessage);
 if(actual===undefined){status("No saved draft.");return}
 if(quickFixedType()&&["invoice","estimate","quote"].includes(actual?.kind)&&actual.kind!==$("kind").value)throw Error("The shared quick draft belongs to "+quickLabel(actual)+". Use Quick Create or its own generator to delete it. The current form was not changed.");
 if(!confirm("Delete the saved "+quickLabel(actual)+"? Current form stays open."))return;
 await mutateQuickDraft(expected,undefined);rememberQuickDraft(undefined);status("Saved draft deleted.");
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
   if(document.activeElement===$(kind==="zip"?"documentZip":"pdf")||document.activeElement===document.body)$("print").focus();
  }else status((kind==="zip"?"ZIP":"PDF")+" export failed: "+e.message);
 }
 finally{collectingDownload=false}
}
$("pdf").onclick=()=>downloadBundle("pdf");
$("documentZip").onclick=()=>downloadBundle("zip");
$("issue").onclick=async()=>{if(isReplacementDraft()){await openReplacementReview();return}if(!ready()||current.kind!=="invoice")return;if(!confirm("Confirm that this invoice has actually been issued. This stores a local tracker record; it does not send the invoice."))return;const b=$("issue");b.disabled=true;try{if(activeDocument){documentBusy=true;render();activeDocument=await issueDocument(activeDocument,current,today());apply(activeDocument.document);try{await refreshDocuments()}catch(e){docMessage("Issued; library list refresh failed: "+e.message)}}else await saveIssued({...current,total:snapshot.total,confirmed:true},today());status("Issued invoice added to tracker.")}catch(e){status("Tracker save failed: "+e.message)}finally{documentBusy=false;render()}};
$("print").onclick=()=>{if(ready())window.print()};apply({...blank(),kind:["invoice","estimate","quote"].includes(document.body.dataset.preset)?document.body.dataset.preset:"invoice"});
let library=[];
const libStatus=v=>$("libraryStatus").textContent=v;
function fillLibrary(){for(const [id,kind] of [["savedBusiness","business"],["savedCustomer","customer"],["savedService","catalog"]]){const select=$(id),previous=select.value;select.replaceChildren(new Option("Choose an entry",""));for(const entry of library.filter(x=>x.kind===kind&&(kind!=="catalog"||x.currency===$("currency").value))){select.append(new Option(kind==="catalog"?entry.description+" · "+entry.currency+" "+entry.price:entry.name,entry.key))}if([...select.options].some(x=>x.value===previous))select.value=previous}}
async function refreshLibrary(){library=await listLibrary();fillLibrary()}
async function libraryAction(fn){try{if(example)throw Error("Clear example mode before editing saved details.");await fn();await refreshLibrary();libStatus("Local library updated.")}catch(e){libStatus(e.name==="ConstraintError"?"Entry already exists. Remove it first to change saved values.":e.message)}}
function selectedEntry(id){const e=library.find(x=>x.key===$(id).value);if(!e)throw Error("Select a saved entry first.");return e}
for(const [kind,label] of [["business","Business"],["customer","Customer"]]){
 $("save"+label).onclick=()=>libraryAction(()=>addParty(kind,$(kind).value,read()));
 $("use"+label).onclick=()=>{
  try{
   if(example)throw Error("Clear example mode first.");
   const entry=selectedEntry("saved"+label);
   const switchedBusiness=kind==="business"&&$(kind).value.trim().normalize("NFKC").toLowerCase()!==entry.name.normalize("NFKC").toLowerCase();
   const removedLogo=switchedBusiness&&Boolean(logo);
   if(switchedBusiness){
    // A company shortcut does not store the logo. Do not attach the old logo to a different business.
    logoRevision++;logo=undefined;$("documentLogo").value="";
    $("logoStatus").textContent=removedLogo?"Logo removed when switching businesses.":"";
   }
   $(kind).value=entry.name;for(const id of contactIds.filter(id=>id.startsWith(kind)))$(id).value=entry[id]||"";render();
   libStatus("Saved "+kind+" applied."+(removedLogo?" The previous business logo was removed.":""));
  }catch(e){libStatus(e.message)}
 };
 $("delete"+label).onclick=()=>libraryAction(async()=>{const e=selectedEntry("saved"+label);if(!confirm("Remove this saved shortcut? Existing documents stay unchanged."))return;await deleteEntry(e.key)});
}
$("saveService").onclick=()=>libraryAction(()=>addCatalog(read().lines[0],$("currency").value));
$("useService").onclick=()=>{try{if(example)throw Error("Clear example mode first.");const e=selectedEntry("savedService");if(e.currency!==$("currency").value)throw Error("Currency mismatch");if($("items").children.length>=1000)throw Error("Line limit reached.");rememberLines();addLine({description:e.description,quantity:"1",price:e.price,taxRate:e.taxRate});if([...$("items").children].some(r=>r.dataset.lineId))keepLineIds();render();libStatus("Saved service added.")}catch(e){libStatus(e.message)}};
$("deleteService").onclick=()=>libraryAction(async()=>{const e=selectedEntry("savedService");if(!confirm("Remove this saved service? Existing documents stay unchanged."))return;await deleteEntry(e.key)});
$("currency").addEventListener("change",fillLibrary);$("libraryPanel").addEventListener("toggle",()=>{if($("libraryPanel").open)refreshLibrary().catch(e=>libStatus(e.message))});


function docDirty(){try{return !!activeDocument&&JSON.stringify(cleanDocument(read()))!==JSON.stringify(activeDocument.document)}catch{return true}}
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
 $("kind").disabled=!!activeDocument||documentBusy;
 for(const id of [...ids.filter(x=>x!=="kind"),...contactIds])$(id).disabled=locked||!!activeDocument?.workOrderId&&!["number","issueDate","dueDate","style"].includes(id);
 $("inclusive").disabled=locked||!!activeDocument?.workOrderId;$("add").disabled=locked||!!activeDocument?.workOrderId;$("undoLines").disabled=$("add").disabled||!undoLines.length;$("redoLines").disabled=$("add").disabled||!redoLines.length;
 for(const e of $("items").querySelectorAll("input,button,select"))e.disabled=locked||!!activeDocument?.workOrderId||e.hasAttribute("data-discount-value")&&e.parentElement.parentElement.querySelector("[data-discount-mode]").value==="none";
 $("sample").disabled=!!activeDocument||documentBusy;$("save").disabled=!!activeDocument||documentBusy;$("restore").disabled=!!activeDocument||documentBusy;
 $("newDocument").disabled=documentBusy;$("openDocument").disabled=documentBusy;$("savedDocument").disabled=documentBusy;
 $("exportDocumentBackup").disabled=documentBusy;$("importDocumentBackup").disabled=documentBusy;$("downloadPreImport").disabled=documentBusy;
 $("saveDocument").disabled=example||issued||documentBusy;$("assignNumber").disabled=$("saveDocument").disabled||!!activeDocument?.formalReplacement||!!$("number").value.trim()||!$("business").value.trim();
 $("copyDocument").disabled=!activeDocument||dirty||documentBusy||!!activeDocument.formalReplacement;
 $("deleteDocument").disabled=!activeDocument||issued||documentBusy||!!activeDocument?.sourceDocumentId||!!activeDocument?.formalReplacement;
 const targets=activeDocument&&!activeDocument.workOrder&&(!quoteLocked(activeDocument)||quoteState(activeDocument)==="accepted")?conversionTargets(activeDocument.kind):[];
 $("convertDocument").disabled=!targets.length||dirty||documentBusy;
 $("convertTarget").disabled=!targets.length||dirty||documentBusy;
 if($("convertTarget").dataset.kind!==targets.join(",")){
  $("convertTarget").replaceChildren(...targets.map(t=>new Option(t[0].toUpperCase()+t.slice(1),t)));
  $("convertTarget").dataset.kind=targets.join(",");
 }
 $("documentInfo").textContent=activeDocument?(quoteLocked(activeDocument)?("Quote · "+quoteState(activeDocument)+" · Read-only"):activeDocument.voidInfo?"Void · Read-only · "+activeDocument.voidInfo.reason:activeDocument.status==="issued"?"Issued · Read-only":("Draft · Revision "+activeDocument.revision+(dirty?" · Unsaved changes":"")))+(activeDocument.sourceDocumentId?" · Converted from saved document":""):"No saved document open";
 for(const id of ["useBusiness","useCustomer","useService"])$(id).disabled=locked||!!activeDocument?.workOrderId;
 $("autoSave").disabled=!activeDocument||issued||documentBusy;
 if(issued&&$("autoSave").checked){$("autoSave").checked=false;$("autoSaveStatus").textContent="Automatic saving is off for issued documents."}
 updateNoteProposal();updateReplacementControls();
 updateHistory(dirty);updateQuoteControls();updateWorkControls();attachmentPanel?.refresh();
}
async function refreshDocuments(){
 documents=(await listDocuments()).filter(r=>!r.industryInput);const select=$("savedDocument"),previous=activeDocument?.id||select.value;
 select.replaceChildren(new Option("Choose a saved document",""));
 for(const r of documents)select.append(new Option(r.kind+" · "+(r.document.number||"Unnumbered")+" · "+(r.document.customer||"No customer")+" · "+(r.voidInfo?"void":r.status)+(r.formalReplacement?" · Replacement":""),r.id));
 if(documents.some(r=>r.id===previous))select.value=previous;
}
function openDocument(r){if(activeDocument?.id!==r.id){$("autoSave").checked=false;$("autoSaveStatus").textContent="Automatic saving is off."}activeDocument=r;autoSaveInterruptedId=null;apply(r.document);$("savedDocument").value=r.id}
function updateReplacementControls(){
 const r=activeDocument,forward=r&&documents.find(x=>x.formalReplacement?.originalId===r.id),link=r?.formalReplacement;
 const panel=$("formalReplacementPanel");
 $("issue").textContent=isReplacementDraft()?"Review replacement before issuing":"Add issued invoice to tracker";
 if(!panel)return; // Some cached shells predate the replacement panel.
 const start=$("formalReplacementStart"),attest=$("replacementDraftAttest"),related=$("openReplacementRelation");
 const eligible=canStartReplacement(r),mayStart=eligible&&!forward&&replacementWritesEnabled;
 if(r!==replacementSource){replacementSource=r;attest.checked=false;}
 panel.hidden=!eligible&&!link;start.hidden=!mayStart;
 $("createReplacementDraft").disabled=!mayStart||documentBusy||!attest.checked;
 attest.disabled=documentBusy;
 related.hidden=!forward&&!link;related.disabled=documentBusy||docDirty();
 related.textContent=link?"Open voided original":"Open existing replacement";
 $("formalReplacementInfo").textContent=link?
  ("Replaces voided invoice "+link.originalNumber+". "+(isReplacementDraft()?(replacementWritesEnabled?"Save edits and assign a fresh number before review. Invoice files are available only after issue.":"Issuing replacements is paused. The draft and link stay saved."):"The original record stays unchanged.")):
  forward?("One linked replacement "+(forward.document.number||"draft")+" already exists."):(replacementWritesEnabled?"":"Creating replacements is paused.");
 if($("formalReplacementReview").open)$("replacementConfirm").disabled=documentBusy||!replacementPending||!$("replacementIssueAttest").checked;
}
async function openReplacementReview(){
 if(!replacementWritesEnabled||!$("formalReplacementReview")||!ready(true)||!isReplacementDraft())return;
 return documentAction(async()=>{
  const opened=activeDocument,input=current,review=await reviewReplacementIssue(opened,input,today());
  replacementPending={opened,input,review};
  const summary=$("formalReplacementSummary"),d=review.input,v=review.ledger;
  summary.replaceChildren();
  for(const [label,value] of [["Voided original",v.number+" · "+v.currency+" "+v.total+" · "+v.voidInfo.date],["New invoice number",d.number],["Business / Customer",d.business+" → "+d.customer],["Issue / due date",d.issueDate+" / "+d.dueDate],["Replacement total",d.currency+" "+d.total],["Document discount",d.discount],["Shipping / tax rate",d.shipping+" / "+d.shippingRate+"%"]]){
   const term=document.createElement("dt"),desc=document.createElement("dd");term.textContent=label;desc.textContent=value;summary.append(term,desc);
  }
  $("formalReplacementItems").replaceChildren(...d.lines.map(line=>{
   const item=document.createElement("li");item.textContent=line.description+" — "+line.quantity+" × "+line.price+" · Tax "+line.taxRate+"%"+(line.discountPercent!==undefined?" · Discount "+line.discountPercent+"%":line.lineDiscount!==undefined?" · Discount "+line.lineDiscount:"");return item;
  }));
  $("formalReplacementNotes").textContent=d.notes;
  $("replacementIssueAttest").checked=false;$("replacementConfirm").disabled=true;
  $("formalReplacementReview").showModal();$("replacementCancel").focus();
 },text=>{if(text){status(text);const target=$("status");target.tabIndex=-1;target.focus({preventScroll:true});target.scrollIntoView({block:"center"});}});
}
if($("formalReplacementPanel")){
 $("replacementDraftAttest").onclick=updateReplacementControls;
 $("replacementIssueAttest").onclick=updateReplacementControls;
 $("createReplacementDraft").onclick=()=>documentAction(async()=>{
  const draft=await saveReplacementDraft(activeDocument,today(),$("replacementDraftAttest").checked);
  openDocument(draft);
  try{await refreshDocuments()}catch(e){docMessage("The linked draft is saved but the library did not refresh: "+e.message);return;}
  docMessage("Linked replacement draft saved. No invoice was issued and the original remains void.");
  $("number").focus();
 });
 $("openReplacementRelation").onclick=()=>{
  if(docDirty())return;
  documentAction(async()=>{
   const opened=activeDocument;await refreshDocuments();
   const related=documents.find(r=>opened?.formalReplacement?r.id===opened.formalReplacement.originalId:r.formalReplacement?.originalId===opened?.id);
   if(!related)throw Error("Linked invoice no longer available. Reopen the library or check the complete backup.");
   openDocument(related);docMessage("Linked invoice opened.");
  });
 };
 $("replacementCancel").onclick=()=>$("formalReplacementReview").close();
 $("formalReplacementReview").addEventListener("close",()=>{replacementPending=null;$("replacementIssueAttest").checked=false;});
 $("replacementConfirm").onclick=event=>{
  if(!event.isTrusted||!replacementPending||!$("replacementIssueAttest").checked||documentBusy)return;
  const pending=replacementPending;replacementPending=null;$("formalReplacementReview").close();
  documentAction(async()=>{
   const issued=await issueReplacement(pending.opened,pending.input,pending.review,today(),true);
   openDocument(issued);try{await refreshDocuments()}catch(e){status("Replacement was issued locally, but the library did not refresh: "+e.message);return;}
   status("Replacement issued locally. The original remains void. Nothing was sent.");
  },status);
 };
}
const docMessage=v=>$("documentStatus").textContent=v;
let themeBusy=true;
function syncThemeButton(){$("theme").disabled=themeBusy||documentBusy}
function applyTheme(theme){const dark=theme==="dark";document.body.classList.toggle("dark",dark);$("theme").setAttribute("aria-pressed",String(dark))}
syncThemeButton();
readWorkspaceTheme().then(applyTheme,e=>status("Theme preference was unavailable: "+e.message)).finally(()=>{themeBusy=false;syncThemeButton()});
async function documentAction(fn,feedback=docMessage){if(documentBusy)return;documentBusy=true;syncThemeButton();feedback("");render();try{await fn()}catch(e){feedback(e.message)}finally{documentBusy=false;syncThemeButton();render()}}
$("documentPanel").addEventListener("toggle",()=>{if($("documentPanel").open)documentAction(refreshDocuments)});
$("saveDocument").onclick=()=>documentAction(async()=>{activeDocument=await saveDocument(read(),activeDocument);await refreshDocuments();openDocument(activeDocument);docMessage("Document saved on this device.")});
$("assignNumber").onclick=()=>documentAction(async()=>{const r=await assignNumberSafely(read(),activeDocument);openDocument(r);docMessage("Number "+r.document.number+" assigned; draft saved on this device.");await refreshDocuments()});
$("openDocument").onclick=()=>documentAction(async()=>{if(!confirm("Replace the current editor contents? Unsaved changes will be lost."))return;const id=$("savedDocument").value;await refreshDocuments();const r=documents.find(x=>x.id===id);if(!r)throw Error("Choose a saved document.");openDocument(r);docMessage("Saved document opened.")});
$("newDocument").onclick=()=>{if(!confirm("Start a new document? Unsaved changes will be lost."))return;activeDocument=null;$("autoSave").checked=false;$("autoSaveStatus").textContent="Automatic saving is off.";apply({...blank(),kind:["invoice","estimate","quote"].includes(document.body.dataset.preset)?document.body.dataset.preset:"invoice"});docMessage("New unsaved document.")};
$("copyDocument").onclick=()=>documentAction(async()=>{if(!activeDocument||docDirty())throw Error("Save or reopen the document first.");const copiesIssuedInvoice=activeDocument.kind==="invoice"&&(activeDocument.status==="issued"||Boolean(activeDocument.trackerId));if(!confirm(copiesIssuedInvoice?"Create a separate draft with a new ID and a blank invoice number? This is not a correction. It will not change or void the original invoice or clear its outstanding balance."+($("suggestedNote")&&proposalSource&&$("suggestedNote").value!==proposalSource.document.notes?" Any proposed note will be left out. Download it before switching.":""):"Create an independent copy with a new ID and blank number? This is not a linked conversion."))return;const r=await deriveDocument(activeDocument,"copy",today());await refreshDocuments();openDocument(r);docMessage(copiesIssuedInvoice?"Separate draft created. The original invoice and its outstanding balance are unchanged. Assign a new number.":"Independent copy created. Assign a new number.")});
$("convertDocument").onclick=()=>documentAction(async()=>{if(!activeDocument||docDirty())throw Error("Save changes before converting.");const kind=$("convertTarget").value;if(!confirm("Create a linked "+kind+" draft? The source stays unchanged; no payment or acceptance is recorded."))return;const r=await deriveDocument(activeDocument,kind,today());await refreshDocuments();openDocument(r);docMessage("Linked "+kind+" created. Assign a new number and check dates.")});
$("deleteDocument").onclick=()=>documentAction(async()=>{if(!activeDocument||!confirm("Delete this unlinked saved draft?"))return;await deleteDocument(activeDocument);activeDocument=null;$("autoSave").checked=false;$("autoSaveStatus").textContent="Automatic saving is off.";apply(blank());await refreshDocuments();docMessage("Saved document deleted.")});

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
function downloadWorkspaceBackup(raw,filename){
 const url=URL.createObjectURL(new Blob([raw],{type:"application/json"})),a=document.createElement("a");
 a.href=url;a.download=filename;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1500);
}
$("exportDocumentBackup").onclick=()=>documentAction(async()=>{
 const raw=await exportDocumentBackup(today()),parsed=parseDocumentBackup(raw,today());downloadWorkspaceBackup(raw,"document-library-backup.json");
 docMessage("Backup exported: "+parsed.documents.length+" documents, "+parsed.invoices.length+" tracker invoices, "+parsed.operations.length+" operations, "+parsed.library.length+" shortcuts, "+(parsed.quickDraft?"one quick draft":"no quick draft")+(parsed.settings?", "+parsed.settings.theme+" theme":"")+(parsed.documents.some(r=>r.formalReplacement)?", with formal replacement links":parsed.settings?" (version 4)":"")+". Store it securely."+ (parsed.detached?" Some tracker invoices have no saved source document.":""));
});
$("downloadPreImport").onclick=()=>documentAction(async()=>{const raw=await previousWorkspaceBackup();if(!raw)throw Error("No pre-import recovery snapshot saved.");downloadWorkspaceBackup(raw,"workspace-before-last-import.json");docMessage("Pre-import recovery snapshot exported. It is not encrypted.");});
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
 if(error instanceof SyntaxError)return Error("This backup could not be read as JSON. No saved data changed. Choose an intact library backup exported by Business Document Studio.");
 if(error?.message==="Unsupported document backup format or record count")return Error("This is not a supported library backup. Choose a Business Document Studio library JSON (versions 1 through 5) within the record limit. No saved data changed.");
 return restoreStorageError(error);
}
$("importDocumentBackup").onclick=()=>$("documentBackupFile").click();
$("documentBackupFile").onchange=()=>{
 const file=$("documentBackupFile").files[0];$("documentBackupFile").value="";if(!file)return;
 documentAction(async()=>{
  if(file.size>10*1024*1024)throw Error("Document backup exceeds 10 MB");
  let raw,rows;
  try{raw=await file.text()}catch{throw Error("This backup file could not be opened. No saved data changed. Choose the file again or try a saved copy.")}
  try{rows=await previewDocumentImport(raw,today())}catch(e){throw describeReadOrPreviewError(e)}
  if(!rows.documents.length&&!rows.invoices.length&&!rows.operations.length&&!rows.library.length&&!rows.quickDraft&&!rows.settings)throw Error("Backup is empty.");
  if(!confirm("Import "+rows.documents.length+" saved documents and "+rows.invoices.length+" tracker invoices and "+rows.operations.length+" operations, "+rows.library.length+" shortcuts, "+(rows.quickDraft?"one quick draft":"no quick draft")+(rows.settings?", and the "+rows.settings.theme+" theme":"")+"? Conflict preflight passed. Conflicts at commit abort the entire import. Existing data and unsaved editor contents are not overwritten. The previous recovery snapshot will be replaced by a snapshot of the current saved workspace."+(rows.detached?" "+rows.detached+" tracker invoices have no source document in this backup.":""))){backupImportMessage("Import canceled. No saved data changed.");return;}
  let result;try{result=await importDocumentBackup(raw,today())}catch(e){throw restoreStorageError(e)}
  if(result.theme)applyTheme(result.theme);
  try{await refreshDocuments();await refreshLibrary()}catch(e){backupImportMessage("Backup imported; list refresh failed: "+e.message);return}
  backupImportMessage("Backup imported: "+result.documents+" documents, "+result.invoices+" tracker invoices, "+result.operations+" operations, "+result.library+" shortcuts, "+(result.quickDraft?"one quick draft":"no quick draft")+". Pre-import snapshot saved locally.");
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
$("restoreRevision").onclick=()=>documentAction(async()=>{
 if(!activeDocument||docDirty()||$("historyVersion").value==="")throw Error("Save or discard current edits and choose a previous revision.");
 const revision=Number($("historyVersion").value);
 if(!confirm("Restore the contents of revision "+revision+" as a new revision? The document identity and source links stay unchanged."))return;
 const r=await restoreRevision(activeDocument,revision);openDocument(r);await refreshDocuments();
 docMessage("Historical version restored as revision "+r.revision+".");
});
function scheduleAutosave(){
 clearTimeout(autoTimer);autoTimer=null;
 if(!$("autoSave").checked||!activeDocument||activeDocument.status!=="draft"||quoteLocked(activeDocument)||example||documentBusy||!docDirty())return;
 if(!snapshot){$("autoSaveStatus").textContent="Automatic save paused: correct invalid fields. Changes are not saved.";return}
 $("autoSaveStatus").textContent="Unsaved changes; automatic save pending.";
 autoTimer=setTimeout(runAutosave,2000);
}
async function runAutosave(){
 autoTimer=null;
 if(documentBusy||!$("autoSave").checked||!activeDocument||activeDocument.status!=="draft"||quoteLocked(activeDocument)||!docDirty())return;
 let input;
 try{input=cleanDocument(read())}catch(e){$("autoSaveStatus").textContent="Automatic save paused: "+e.message;return}
 const before=activeDocument;documentBusy=true;autoSaving=true;render();
 $("autoSaveStatus").textContent="Saving locally...";
 try{
  const r=await saveDocument(input,before);
  activeDocument=r;autoSaveInterruptedId=null;
  try{await refreshDocuments()}catch(e){/* saved snapshot is still authoritative */}
  $("autoSaveStatus").textContent="Automatically saved revision "+r.revision+".";
 }catch(e){
  autoSaveInterruptedId=before.id;
  $("autoSave").checked=false;
  $("autoSaveStatus").textContent="Automatic save stopped: "+e.message+" Your current edits are still in the editor.";
 }finally{autoSaving=false;documentBusy=false;render()}
}
$("autoSave").addEventListener("change",()=>{
 $("autoSaveStatus").textContent=$("autoSave").checked?"Automatic saving enabled for this open draft.":"Automatic saving is off.";
 scheduleAutosave();
});
window.addEventListener("beforeunload",e=>{
 // A failed auto-save switches itself off, but the active draft may still have unsaved edits.
 if(($("autoSave").checked||activeDocument?.id===autoSaveInterruptedId)&&(autoSaving||docDirty())){e.preventDefault();e.returnValue=""}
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

function updateWorkControls(){
 const q=activeDocument,w=q?.workOrder,visible=q?.kind==="quote"&&quoteState(q)==="accepted";
 $("docWorkPanel").hidden=!visible;
 if(!visible)return;
 const mode=w?.status||"new",key=(q.id||"")+":"+mode+":"+(w?.revision??-1);
 if($("docWorkPanel").dataset.key!==key){
  $("docWorkPanel").dataset.key=key;
  for(const id of ["workNumber","workScope","workAssignee","workBy","workReference","changeDescription"])$(id).value="";
  $("workChangeType").value="add";
  $("workReduceTarget").replaceChildren(new Option("Choose original item",""),...q.document.lines.map((l,i)=>new Option((i+1)+". "+l.description,String(i))));
  $("workDate").value=today();$("changeQty").value="1";$("changeRate").value="0";$("changeTax").value="0";
  $("workChangeExport").replaceChildren(new Option("Select approved change",""),...(w?.changes||[]).map(x=>new Option(x.number,x.id)));
 }
 $("workStartFields").hidden=!["new","open"].includes(mode);$("workAssigneeWrap").hidden=mode!=="new";$("workChangeFields").hidden=mode!=="open";$("workEvidence").hidden=!["new","open"].includes(mode);
 $("workStart").hidden=mode!=="new";$("workAddChange").hidden=mode!=="open";$("workComplete").hidden=mode!=="open";$("workInvoice").hidden=mode!=="completed";$("workExport").hidden=!w;$("workChangeExport").hidden=!w?.changes.length;$("workExportChange").hidden=!w?.changes.length;
 for(const id of ["workStart","workAddChange","workComplete","workInvoice","workExport","workExportChange"])$(id).disabled=documentBusy;
 const reducing=$("workChangeType").value==="reduce";
 $("workReduceTargetWrap").hidden=!reducing;$("workReduceHelp").hidden=!reducing;
 $("changeDescription").parentElement.hidden=reducing;$("changeTax").parentElement.hidden=reducing;
 $("workInfo").textContent=w?("Work order "+w.number+" · "+w.status+" · "+w.changes.length+" approved changes · "+q.document.currency+" "+calc(workProjection(q,w)).total):"No work order created.";
 $("workChanges").replaceChildren(...(w?.changes||[]).map(c=>{const p=document.createElement("li");p.textContent=c.number+" · "+(c.reduction?"Reduction · ":"")+c.scope+" · "+c.approval.date+" · "+c.approval.by;return p}));
}
const workEvidence=()=>({date:$("workDate").value,by:$("workBy").value,reference:$("workReference").value});
function workAction(action,input){return documentAction(async()=>{
 if(!activeDocument||docDirty())throw Error("Reopen the saved quote first.");
 if(!confirm(action==="invoice"?"Create a linked invoice draft from completed work? No invoice is issued and no payment is recorded.":"Confirm that the work or change described has actually been authorized or completed?"))return;
 const n=await changeWork(activeDocument,action,input,today());openDocument(n.invoice||n.quote);await refreshDocuments();
 docMessage(action==="start"?"Work order created.":action==="change"?"Approved change order recorded.":action==="complete"?"Work completion recorded.":"Work-linked invoice draft created.");
})}
$("workStart").onclick=()=>workAction("start",{number:$("workNumber").value,scope:$("workScope").value,assignee:$("workAssignee").value,confirmation:workEvidence()});
function populateReduction(){const q=activeDocument,target=$("workReduceTarget").value;if(!q?.workOrder||target==="")return;const l=workProjection(q,q.workOrder).lines[Number(target)];if(l){$("changeQty").value=l.quantity;$("changeRate").value=l.price}}
$("workChangeType").onchange=()=>{if($("workChangeType").value==="reduce")populateReduction();else {$("changeQty").value="1";$("changeRate").value="0";}updateWorkControls()};
$("workReduceTarget").onchange=populateReduction;
$("workAddChange").onclick=()=>{const reduce=$("workChangeType").value==="reduce",target=$("workReduceTarget").value;if(reduce&&target===""){docMessage("Choose an original item to reduce.");return;}workAction("change",{number:$("workNumber").value,scope:$("workScope").value,...(reduce?{reduction:{target:Number(target),quantity:$("changeQty").value,price:$("changeRate").value}}:{line:{description:$("changeDescription").value,quantity:$("changeQty").value,price:$("changeRate").value,taxRate:$("changeTax").value}}),confirmation:workEvidence()})};
$("workComplete").onclick=()=>workAction("complete",{confirmation:workEvidence()});
$("workInvoice").onclick=()=>workAction("invoice",{});
function exportWork(change=false){try{const q=activeDocument,w=q?.workOrder,c=change?w?.changes.find(x=>x.id===$("workChangeExport").value):null;if(!w||change&&!c)throw Error("Select an approved change.");downloadStructured(workRows(q,c?.id),c?.number||w.number,"docx");docMessage("Work document generated locally.")}catch(e){docMessage(e.message)}}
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
  logoRevision++;logo=profile.logo;$("documentLogo").value="";$("business").value=profile.name;
  $("logoStatus").textContent="Saved company logo applied.";render();
 }
});
attachmentPanel=mountAttachments($("documentPanel"),{
 record:()=>activeDocument,
 editable:()=>!!activeDocument&&activeDocument.status==="draft"&&!quoteLocked(activeDocument)&&!activeDocument.formalReplacement&&!documentBusy&&!docDirty(),
 commit:async(expected,files)=>{
  if(documentBusy||docDirty()||activeDocument?.id!==expected.id||activeDocument.revision!==expected.revision)throw Error("Reopen the current saved draft.");
  if(typeof documentStore.saveDraftAttachments!=="function")throw Error("Workspace version differs. Reload the latest page.");
  documentBusy=true;render();
  try{openDocument(await documentStore.saveDraftAttachments(expected,files,today()));await refreshDocuments()}finally{documentBusy=false;render()}
 }
});
const workspace=$("main-content");workspace.removeAttribute("aria-busy");workspace.inert=false;

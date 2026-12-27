import {selectRequested} from "./saved-index.mjs";
import {bolExample,bolDocument} from "./core/bill-of-lading.mjs";
import {emptyBol,emptyCargo,packagingOptions,validateBolDraft,serializeBolBackup,parseBolBackup} from "./core/bol-drafts.mjs";
import {bolPdf,bolDocx,bolXlsx} from "./bol-export.mjs";
import {listBolDrafts,saveDraft,removeDraft,reviewDraftImport,importDrafts} from "./bol-store.mjs";
const $=id=>document.getElementById(id),form=$("bolForm"),nodes=["pdf","docx","xlsx","print"].map($);
const el=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n};
const option=(v,t=v)=>{const n=el("option",t);n.value=v;return n};
let active=null,records=[],dirty=false,busy=false,valid=null,loading=false;
let timer=null,editEpoch=0,autosaveBlocked=false;
const actions=["saveDraft","openDraft","deleteDraft","newDraft","example","copyDraft","restoreRevision","backup","importBackup","autosave"];
function cancelAutosave(){clearTimeout(timer);timer=null}
function scheduleAutosave(){
 cancelAutosave();
 if(dirty&&!busy&&!autosaveBlocked&&$("autosave").checked)timer=setTimeout(autoSave,1400);
}
function unlockActions(){for(const key of actions)$(key).disabled=false;refreshHistory();renumber()}
async function autoSave(){
 timer=null;if(!dirty||busy||autosaveBlocked||!$("autosave").checked)return;
 busy=true;const epoch=editEpoch;
 for(const key of actions)$(key).disabled=true;
 $("saveStatus").textContent="Saving changes locally…";
 try{
  const saved=await saveDraft(active,read());active=saved;
  dirty=epoch!==editEpoch;
  $("saveStatus").textContent=dirty?"New changes waiting to save":"Auto-saved locally · revision "+saved.revision;
  await refresh();
 }catch(e){autosaveBlocked=true;error(e);$("saveStatus").textContent+=" Automatic saving paused; reopen the saved draft or retry with Save."}
 finally{busy=false;unlockActions();scheduleAutosave()}
}
const date=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-")};
function field(parent,label,name,max,choices=null,required=false){
 const l=el("label",label),input=el(choices?"select":"input");
 input.name=name;if(choices)for(const [v,t] of choices)input.append(option(v,t));else input.maxLength=max;
 input.required=required;l.append(input);parent.append(l);return input;
}
for(const [key,title] of [["shipperSnapshot","Shipper"],["consigneeSnapshot","Consignee"],["carrierSnapshot","Carrier"]]){
 const fs=el("fieldset"),grid=el("div");fs.append(el("legend",title));grid.className="bol-field-grid";fs.append(grid);$("parties").append(fs);
 field(grid,title+" name",key+".name",160,null,true);field(grid,title+" contact",key+".contact",160);field(grid,title+" address",key+".address",500);
}
const fields=[["description","Cargo description",240],["packaging","Package type",0,packagingOptions.map(x=>[x,x[0].toUpperCase()+x.slice(1)])],["customPackaging","Other packaging label",40],["quantity","Package quantity",16],["weight","Weight input",20],["weightMode","Weight basis",0,[["per-unit","Per package"],["line-total","Line total"]]],["weightUnit","Weight unit",0,[["lb","lb"],["kg","kg"]]],["dimensions","Dimensions (optional)",100],["reference","Cargo reference (optional)",100]];
function addCargo(value=emptyCargo()){
 const fs=el("fieldset"),grid=el("div"),heading=el("legend");fs.className="bol-cargo";grid.className="bol-field-grid";fs.append(heading,grid);$("cargoLines").append(fs);
 for(const [k,label,max,choices] of fields){
  const n=field(grid,label,"cargo."+k,max,choices,["description","quantity","weight"].includes(k));n.value=value[k]??"";if(k==="quantity")n.inputMode="numeric";if(k==="weight")n.inputMode="decimal";
 }
 const showCustom=()=>{const n=grid.querySelector('[name="cargo.customPackaging"]'),show=grid.querySelector('[name="cargo.packaging"]').value==="other";n.parentElement.hidden=!show;n.required=show;};
 showCustom();grid.querySelector('[name="cargo.packaging"]').addEventListener("change",showCustom);
 const actions=el("div");actions.className="bol-row-actions";const remove=el("button","Remove cargo line");remove.type="button";remove.addEventListener("click",()=>{if($("cargoLines").children.length>1){fs.remove();renumber();changed()}});actions.append(remove);fs.append(actions);renumber();return fs;
}
function renumber(){const rows=[...$("cargoLines").children];rows.forEach((r,i)=>{r.querySelector("legend").textContent="Cargo line "+(i+1);r.querySelector("button").disabled=rows.length<=1});$("addCargo").disabled=rows.length>=250}
function read(){
 const d=emptyBol();for(const k of Object.keys(d)){
  if(k==="cargoLines"||k==="kind"||k==="schema")continue;
  if(k.endsWith("Snapshot"))for(const p of ["name","address","contact"])d[k][p]=form.elements.namedItem(k+"."+p).value;
  else d[k]=form.elements.namedItem(k).value;
 }
 d.cargoLines=[...$("cargoLines").children].map(r=>Object.fromEntries(fields.map(([k])=>[k,r.querySelector('[name="cargo.'+k+'"]').value])));return validateBolDraft(d);
}
function load(d,record=null){
 cancelAutosave();autosaveBlocked=false;editEpoch++;loading=true;active=record;for(const k of Object.keys(d)){
  if(k==="cargoLines"||k==="kind"||k==="schema")continue;
  if(k.endsWith("Snapshot"))for(const p of ["name","address","contact"])form.elements.namedItem(k+"."+p).value=d[k][p]??"";
  else form.elements.namedItem(k).value=d[k]??"";
 }
 $("cargoLines").replaceChildren();for(const line of d.cargoLines)addCargo(line);loading=false;dirty=false;refreshHistory();render();
 $("saveStatus").textContent=record?"Saved locally · revision "+record.revision:"Not yet saved";
}
function render(){
 valid=null;nodes.forEach(b=>b.disabled=true);$("bolError").textContent="";$("exportStatus").textContent="";
 const paper=$("bolPaper");paper.replaceChildren();let d;
 try{d=read();valid=bolDocument(d)}catch(e){$("previewStatus").textContent="Complete or correct fields to export";$("bolError").textContent=e.message;paper.append(el("p","Your printable document will appear here after the required shipment details are complete."));return}
 $("previewStatus").textContent="Ready to export";paper.classList.toggle("compact",d.layout==="short");paper.append(el("h3",valid.rows[0][1]));
 function dl(rows,cls){const n=el("dl");if(cls)n.className=cls;for(const [k,v] of rows)n.append(el("dt",k),el("dd",v));return n}
 paper.append(dl(valid.rows.slice(1)));
 const wrap=el("div"),table=el("table"),thead=el("thead"),tbody=el("tbody"),tr=el("tr");wrap.className="bol-table-scroll";wrap.tabIndex=0;wrap.setAttribute("aria-label","Cargo table, scroll horizontally if necessary");
 for(const h of valid.items[0]){const th=el("th",h);th.scope="col";tr.append(th)}thead.append(tr);
 for(const row of valid.items.slice(1)){const r=el("tr");for(const v of row)r.append(el("td",v));tbody.append(r)}table.append(thead,tbody);wrap.append(table);paper.append(wrap,dl(valid.totals,"bol-totals"));
 const notes=el("p",valid.notes),notice=el("p",valid.notice);notes.className="bol-notes";notice.className="bol-disclaimer";paper.append(notes,notice);nodes.forEach(b=>b.disabled=false);
}
function changed(){if(loading)return;editEpoch++;dirty=true;
 $("saveStatus").textContent=autosaveBlocked?"Unsaved changes · automatic saving paused":$("autosave").checked?"Unsaved changes · automatic save pending":"Unsaved changes · save locally to keep them";
 render();scheduleAutosave()
}
$("autosave").onchange=()=>{if($("autosave").checked)scheduleAutosave();else cancelAutosave()};
form.addEventListener("input",changed);form.addEventListener("change",changed);form.addEventListener("submit",e=>e.preventDefault());
function refreshHistory(){
 const select=$("history");select.replaceChildren(option("","Choose prior revision"));
 for(const h of [...(active?.history??[])].reverse())select.append(option(String(h.revision),"Revision "+h.revision));
 $("restoreRevision").disabled=!active?.history?.length;$("deleteDraft").disabled=!active;
}
async function refresh(){
 records=await listBolDrafts();const select=$("savedDrafts");select.replaceChildren(option("","Choose a saved draft"));
 for(const r of [...records].reverse())select.append(option(r.id,(r.input.number||"Untitled freight draft")+" · revision "+r.revision));
 if(active)select.value=active.id;selectRequested(select);
}
function mayDiscard(){return !dirty||confirm("Discard unsaved changes? Saved drafts are not deleted.")}
function error(e){$("saveStatus").textContent=e.message+" Current edits remain in this tab."}
async function run(fn){
 if(busy)return;cancelAutosave();busy=true;
 for(const key of actions)$(key).disabled=true;
 // Lock form controls during a transaction so new edits cannot be mistaken for saved ones.
 const inputs=[...form.querySelectorAll("input,select,textarea,button")].map(n=>[n,n.disabled]);for(const [n] of inputs)n.disabled=true;
 try{await fn()}catch(e){error(e)}finally{
  busy=false;for(const [n,disabled] of inputs)n.disabled=disabled;
  unlockActions();
 }
}
$("newDraft").onclick=()=>{if(mayDiscard())load(emptyBol(date()))};
$("example").onclick=()=>{if(mayDiscard()){load(validateBolDraft(bolExample()));dirty=true;$("saveStatus").textContent="Fictional example · not saved"}};
$("addCargo").onclick=()=>{if($("cargoLines").children.length<250){const row=addCargo();row.querySelector("input").focus();changed()}};
$("saveDraft").onclick=()=>run(async()=>{const saved=await saveDraft(active,read());active=saved;dirty=false;autosaveBlocked=false;$("saveStatus").textContent="Saved locally · revision "+saved.revision;await refresh()});
$("openDraft").onclick=()=>{if(!$("savedDrafts").value||!mayDiscard())return;const id=$("savedDrafts").value;run(async()=>{await refresh();const r=records.find(x=>x.id===id);if(!r)throw Error("Draft no longer exists");load(r.input,r);$("savedDrafts").value=r.id})};
$("deleteDraft").onclick=()=>{if(active&&confirm("Delete this draft and its saved revisions? Export a backup first if you want to keep them."))run(async()=>{await removeDraft(active);load(emptyBol(date()));await refresh();$("saveStatus").textContent="Draft deleted"})};
$("copyDraft").onclick=()=>{const d=read();if(confirm("Copy these shipment fields to a new unsaved document? The number and signature fields will be cleared.")){d.number="";d.shipperSignature=d.carrierSignature=d.receiverSignature="";load(d);dirty=true;$("saveStatus").textContent="New copy · not yet saved"}};
$("restoreRevision").onclick=()=>{if(!active||$("history").value===""||!mayDiscard())return;const h=active.history.find(x=>String(x.revision)===$("history").value);if(h){load(h.input,active);dirty=true;$("saveStatus").textContent="Prior revision loaded · save to create a new revision"}};
function download(bytes,type,name){const url=URL.createObjectURL(new Blob([bytes],{type})),a=el("a");a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1500)}
$("backup").onclick=()=>run(async()=>{const rows=await listBolDrafts();download(serializeBolBackup(rows),"application/json","bds-freight-backup.json");$("saveStatus").textContent="Saved drafts exported; unsaved edits are not included"});
$("importBackup").onchange=()=>{const file=$("importBackup").files[0];$("importBackup").value="";if(!file)return;run(async()=>{if(file.size>8*1024*1024+1024)throw Error("Backup is too large");const incoming=parseBolBackup(await file.text());const review=await reviewDraftImport(incoming);if(!review.added){$("saveStatus").textContent="No new freight drafts. Nothing was imported.";return}if(!confirm("Add "+review.added+" freight drafts from this backup? "+review.unchanged+" unchanged. Existing drafts and financial records will not be replaced."))return;const count=await importDrafts(review);await refresh();$("saveStatus").textContent="Freight backup merged · "+count+" saved drafts"})};
for(const [ext,fn,mime] of [["pdf",bolPdf,"application/pdf"],["docx",bolDocx,"application/vnd.openxmlformats-officedocument.wordprocessingml.document"],["xlsx",bolXlsx,"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"]]){
 $(ext).onclick=()=>{try{const d=read(),name=d.number.replace(/[^A-Za-z0-9_-]/g,"_").slice(0,64)||"bill-of-lading";download(fn(d),mime,name+"."+ext);$("exportStatus").textContent="Download generated · "+ext.toUpperCase()}catch(e){$("exportStatus").textContent=e.message}};
}
$("print").onclick=()=>{if(valid)window.print()};
window.addEventListener("beforeunload",e=>{if(dirty||busy){e.preventDefault();e.returnValue=""}});
load(emptyBol(date()));refresh().catch(error);

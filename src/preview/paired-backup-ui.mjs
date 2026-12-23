// Local paired backup UI. Existing v3 library import/export are deliberately separate.
import {tx} from "./document-store.mjs";
import {requireCleaningQuoteGeneration} from "./core/r51-storage-compat.mjs";
import {makeDocumentBackup,parseDocumentBackup} from "./core/document-backup.mjs";
import {eligibleOriginal,createCorrection,correctionContext} from "./core/correction-draft.mjs";
import {openArchive,checkArchive,appendSnapshot} from "./core/sealed-note-archive.mjs";
import {planMemoRestore,captureTrustedCheckpoint} from "./core/paired-restore.mjs";
const namespace="review-only-memo:v1:", memoKey=id=>namespace+id;
const validMemoKey=key=>typeof key==="string"&&key.startsWith(namespace)&&/^[a-zA-Z0-9_-]{1,100}$/.test(key.slice(namespace.length));
function recordLabel(key,value){
 const id=key.slice(namespace.length);
 let number="";
 try {
  if(value?.archive?.length<=2*1024*1024) {
   const metadata=JSON.parse(value.archive)?.original;
   if(metadata?.id===id&&typeof metadata.snapshot?.number==="string")
    number=metadata.snapshot.number.slice(0,64).replace(/[\u0000-\u001f\u007f]/g," ");
  }
 }catch{}
 return (number||"Original unavailable")+" · "+id;
}
function memoEntries(){
 return tx(["workspace"],"readonly",(t,q,done)=>{
  const list=[],bound=IDBKeyRange.bound(namespace,namespace+"\uffff");
  q(t.objectStore("workspace").openCursor(bound),cursor=>{
   if(!cursor)return done(list);
   if(validMemoKey(cursor.key))list.push({key:cursor.key, label:recordLabel(cursor.key,cursor.value)});
   cursor.continue();
  });
 });
}
function readMemo(key){
 if(!validMemoKey(key))throw Error("Select a restored memo first.");
 return tx(["workspace"],"readonly",(t,q,done)=>q(t.objectStore("workspace").get(key),done));
}
function deleteMemo(key,observed){
 if(!validMemoKey(key)||observed===undefined)throw Error("Select a restored memo first.");
 return tx(["workspace"],"readwrite",(t,q,done)=>{
  const store=t.objectStore("workspace");
  q(store.get(key),current=>{
   if(current===undefined||JSON.stringify(current)!==JSON.stringify(observed))
    throw Error("Memo changed. Recheck the saved copy before removing it.");
   q(store.delete(key),()=>done(true));
  });
 });
}
function mountMemoCleanup(node){
 const panel=document.createElement("details");
 panel.id="reviewMemoCleanup";
 panel.innerHTML=`<summary>Manage restored local memos</summary>
<p id="memoCleanupHelp" class="tiny">Memos stay in this browser until you remove them. This list also includes memos for void or unavailable originals. Removing a memo deletes only its local copy and saved matching point. It does not delete invoices, payments, credits, or downloaded files.</p>
<div class="fields"><label class="wide">Restored memo<select id="memoCleanupItem" aria-describedby="memoCleanupHelp"></select></label>
<div class="libraryButtons wide"><button type="button" class="secondary" id="memoCleanupReload">Refresh restored memos</button>
<button type="button" id="memoCleanupReview">Review local removal</button>
<button type="button" id="memoCleanupConfirm" hidden>Remove this memo from this browser</button>
<button type="button" class="secondary" id="memoCleanupCancel" hidden>Cancel removal</button></div>
<p class="tiny wide" role="status" id="memoCleanupStatus" tabindex="-1"></p></div>`;
 node.append(panel);
 const el=id=>panel.querySelector("#memoCleanup"+id),item=el("Item"),review=el("Review"),confirm=el("Confirm"),cancel=el("Cancel"),status=el("Status");
 let pending,busy=false,openedOnce=false;
 const say=(s,focus=false)=>{status.textContent=s;if(focus)status.focus()};
 function sync(){
  item.disabled=el("Reload").disabled=busy;review.disabled=busy||!item.value;
  confirm.disabled=cancel.disabled=busy;confirm.hidden=cancel.hidden=!pending;
 }
 async function refresh(){
  const rows=await memoEntries(),chosen=item.value;
  item.replaceChildren(new Option("Choose a restored memo",""),...rows.map(r=>new Option(r.label,r.key)));
  if(rows.some(r=>r.key===chosen))item.value=chosen;
  return rows.length;
 }
 async function run(fn){
  if(busy)return;busy=true;sync();
  try{await fn()}catch(e){say(e.message,true)}finally{busy=false;sync()}
 }
 el("Reload").onclick=()=>run(async()=>{
  pending=null;const n=await refresh();say(n?n+" restored local memo(s).":"No restored local memos.");
 });
 panel.addEventListener("toggle",()=>{
  if(panel.open&&!openedOnce){openedOnce=true;el("Reload").click()}
  if(!panel.open&&!busy){pending=null;sync()}
 });
 item.onchange=()=>{pending=null;sync();say("")};
 review.onclick=()=>run(async()=>{
  const key=item.value,copy=await readMemo(key);
  if(copy===undefined)throw Error("Memo no longer exists. Refresh restored memos.");
  pending={key,copy};
  say("Ready to remove "+recordLabel(key,copy)+". This cannot be undone here. Keep any downloaded backup that you still need.",true);
 });
 const dismiss=()=>{pending=null;sync();say("Canceled. Nothing removed.");review.focus()};
 cancel.onclick=dismiss;
 panel.addEventListener("keydown",e=>{if(e.key==="Escape"&&pending&&!busy){e.preventDefault();e.stopPropagation();dismiss()}});
 confirm.onclick=()=>run(async()=>{
  if(!pending)return;
  const {key,copy}=pending;pending=null;
  await deleteMemo(key,copy);await refresh();say("Restored memo removed from this browser. The invoice and ledger are unchanged.",true);
 });
 sync();
}
const stores=["documents","invoices","operations","entries","workspace"];
const today=()=>{const n=new Date();return [n.getFullYear(),String(n.getMonth()+1).padStart(2,"0"),String(n.getDate()).padStart(2,"0")].join("-")};
function read(t,q,key,done){
 const w=t.objectStore("workspace");
 const calls=[...stores.slice(0,4).map(k=>t.objectStore(k).getAll()),w.get("current"),w.get("preImport"),w.get(key),w.get("bol-library:v1")];
 const state=[];
 for(const [i,r] of calls.entries())q(r,value=>{state[i]=value;if(i===calls.length-1)done(state)});
}
async function prepare(backupV3,memoArchive,previousCheckpoint){
 const id=JSON.parse(memoArchive)?.original?.id;
 if(typeof id!=="string"||!/^[a-zA-Z0-9_-]{1,100}$/.test(id))throw Error("Select a valid memo archive.");
 const key=memoKey(id),date=today();
 const state=await tx(stores,"readonly",(t,q,done)=>read(t,q,key,done));
 const [docs,invoices,ops,library,quickDraft,,old]=state;
 const currentV3=makeDocumentBackup(docs,invoices,date,ops,{library,quickDraft:quickDraft??null});
 const plan=await planMemoRestore({backupV3,memoArchive,previousCheckpoint,date,currentV3,existingHead:old?.head});
 if(plan.plannedWorkspace && state[7]!==undefined && (!Array.isArray(state[7])||state[7].length))throw Error("Use full workspace import for a workspace containing freight drafts. No changes made.");
 return {key,date,state,plan,memoArchive,currentV3,newer:JSON.parse(backupV3).schemaVersion===5};
}
function commit(x){
 return tx(stores,"readwrite",(t,q,done)=>{
  if(x.newer)requireCleaningQuoteGeneration(t);
  read(t,q,x.key,state=>{
  if(x.date!==today()||JSON.stringify(state)!==JSON.stringify(x.state))throw Error("Workspace changed after preview. Check the pair again; no restore was written.");
  const w=t.objectStore("workspace"),p=x.plan.plannedWorkspace;
  if(p){
   if(state[7]!==undefined && (!Array.isArray(state[7])||state[7].length))throw Error("A paired memo restore cannot replace the recovery snapshot in a workspace with freight drafts. Use the full workspace backup first. Nothing was imported.");
   // Match the existing app's original backup semantics. The separate memo never becomes an invoice.
   q(w.put(x.currentV3,"preImport"),()=>{});
   for(const [store,rows] of [["documents",p.documents],["invoices",p.invoices],["operations",p.operations],["entries",p.library]])
    for(const value of rows)q(t.objectStore(store).add(value),()=>{});
   if(p.quickDraft!==null)q(w.add(p.quickDraft,"current"),()=>{});
  }
  q(w.put({head:x.plan.memoHead,archive:x.memoArchive},x.key),()=>done(x.plan.kind));
  });
 });
}

function safeDownload(content,name){
 const url=URL.createObjectURL(new Blob([content],{type:"application/json"})),a=document.createElement("a");
 a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1500);
}
async function prepareExport(opened,note,displayOnly){
 if(!eligibleOriginal(opened))throw Error("Open a saved issued invoice in the document library first.");
 const date=today(),[docs,invoices,ops,library,quickDraft,,memo]=await tx(stores,"readonly",(t,q,done)=>read(t,q,memoKey(opened.id),done));
 const raw=makeDocumentBackup(docs,invoices,date,ops,{library,quickDraft:quickDraft??null});
 const parsed=parseDocumentBackup(raw,date),source=parsed.documents.find(d=>d.id===opened.id),ledger=parsed.invoices.find(t=>t.id===opened.trackerId);
 const ctx=await correctionContext(opened,source,ledger,date);
 const old=memo?await checkArchive(memo.archive,{source,ledger,date,trustedHead:memo.head}):null;
 if(displayOnly){
  if(!old?.a.entries.length)throw Error("No restored review memo is saved for this invoice.");
  return old.lastNote;
 }
 let memoArchive;
 if(old?.a.entries.length&&(note.trim()===ctx.originalNote.trim()||note.trim()===old.lastNote.trim()))memoArchive=memo.archive;
 else{
  const start=old?{raw:memo.archive,head:memo.head}:await openArchive(source,ledger,date);
  const draft=JSON.stringify(createCorrection(ctx,note));
  memoArchive=(await appendSnapshot(start.raw,{source,ledger,date,expectedHead:start.head,proposal:draft})).raw;
 }
 return {backupV3:raw,memoArchive,checkpoint:await captureTrustedCheckpoint({backupV3:raw,memoArchive},date)};
}
export function mountPairedBackup(library,getActive,getNote){
 if(!library)return;
 const node=document.createElement("details");
 node.id="reviewMemoBackup";
 node.innerHTML=`<summary>Back up or restore a review memo</summary>
<p id="qaPairHelp" class="tiny">Review memos do not change, replace or issue an invoice. For an issued invoice, first type a proposed memo in the linked note correction panel. Prepare both files, then save the matching code separately from the files. Backup files are not encrypted. Ordinary document-library backup does not include restored memos.</p>
<div class="fields">
 <div class="libraryButtons wide">
 <button type="button" id="qaPairExport">Prepare matching files</button>
 <button type="button" class="secondary" id="qaPairRead">Read last restored memo</button></div>
 <pre class="wide" id="qaPairExcerpt" hidden></pre>
 <div class="libraryButtons wide" id="qaPairDownloads" hidden>
 <button type="button" id="qaPairV3Download">Download matching workspace backup</button>
 <button type="button" id="qaPairMemoDownload">Download memo archive</button></div>
 <label class="wide" id="qaPairCodeWrap" hidden>Matching code (store separately)<input id="qaPairCode" readonly autocomplete="off"></label>
 <label class="wide">Matching workspace backup file<input id="qaPairV3" type="file" accept=".json,application/json" aria-describedby="qaPairHelp"></label>
 <label class="wide">Memo archive file<input id="qaPairNotes" type="file" accept=".json,application/json"></label>
 <label class="wide">Separately saved matching code<input id="qaPairPin" autocomplete="off" maxlength="64" autocapitalize="none" spellcheck="false"></label>
 <div class="libraryButtons wide">
 <button type="button" id="qaPairReview">Review paired restore</button>
 <button type="button" id="qaPairConfirm" hidden>Confirm paired restore</button>
 <button type="button" id="qaPairCancel" hidden>Cancel paired restore</button></div>
 <p role="status" class="tiny wide" id="qaPairStatus" tabindex="-1"></p></div>`;
 library.append(node);
 mountMemoCleanup(node);
 const el=id=>node.querySelector("#qaPair"+id),v3=el("V3"),notes=el("Notes"),pin=el("Pin"),
  review=el("Review"),confirm=el("Confirm"),cancel=el("Cancel"),summary=node.querySelector("summary");
 let approved=null,out=null,busy=false;
 function controls(){
  for(const id of ["V3","Notes","Pin","Review","Confirm","Cancel","Export","Read"])el(id).disabled=busy;
  confirm.hidden=cancel.hidden=!approved;
  el("Downloads").hidden=el("CodeWrap").hidden=!out;
  el("V3Download").disabled=el("MemoDownload").disabled=busy||!out;
 }
 const say=(s,focus=true)=>{
  const status=el("Status");status.textContent=s;
  if(focus&&s){status.focus({preventScroll:true});status.scrollIntoView({block:"center"})}
 };
 async function run(fn){
  if(busy)return;busy=true;controls();
  try{await fn()}catch(e){say(e.message||"Could not complete review memo action. Nothing was applied.")}
  finally{busy=false;controls()}
 }
 function hideExport(){
  out=null;el("Excerpt").hidden=true;el("Excerpt").textContent="";el("Code").value="";
 }
 library.querySelector("#savedDocument")?.addEventListener("change",()=>{if(!busy){hideExport();controls()}});
 for(const input of [v3,notes,pin])for(const ev of ["input","change"])input.addEventListener(ev,()=>{if(!busy){approved=null;controls();say("",false)}});
 el("Export").onclick=()=>run(async()=>{
  approved=null;hideExport();
  const opened=getActive();
  const result=await prepareExport(opened,getNote(),false);
  if(opened!==getActive())throw Error("The open document changed. Open it again before preparing downloads.");
  out=result;el("Code").value=out.checkpoint;
  say("Matching files are ready. Save both files and keep the code separately.");
 });
 el("Read").onclick=()=>run(async()=>{
  approved=null;hideExport();const opened=getActive(),note=await prepareExport(opened,"",true);
  if(opened!==getActive())throw Error("The open document changed.");
  el("Excerpt").textContent=note;el("Excerpt").hidden=false;say("Review-only memo displayed above. The issued invoice is unchanged.");
 });
 el("V3Download").onclick=()=>{if(out)safeDownload(out.backupV3,"document-library-backup.json")};
 el("MemoDownload").onclick=()=>{if(out)safeDownload(out.memoArchive,"review-memo-archive.json")};
 review.onclick=()=>run(async()=>{
  approved=null;
  if(!v3.files[0]||!notes.files[0])throw Error("Select both files and enter the separately saved matching code.");
  if(v3.files[0].size>10*1024*1024||notes.files[0].size>2*1024*1024)throw Error("File exceeds the restore limit.");
  approved=await prepare(await v3.files[0].text(),await notes.files[0].text(),pin.value.trim());
  const p=approved.plan;
  say((p.kind==="memo-only"?"Restore memo only.":"Restore original backup and review-only memo.")+" Nothing has been restored yet.");
  controls();confirm.disabled=false;confirm.focus();
 });
 function abandon(){
  approved=null;controls();say("Canceled. Nothing was restored.",false);review.focus();
 }
 cancel.onclick=abandon;
 node.addEventListener("keydown",e=>{if(e.key==="Escape"&&!e.defaultPrevented&&approved&&!busy){e.preventDefault();abandon()}});
 confirm.onclick=()=>run(async()=>{
  if(!approved)return;
  const pending=approved;approved=null;
  const k=await commit(pending);
  say((k==="memo-only"?"Memo restored; ledger unchanged.":"Original backup and memo restored.")+" Reopen the document library to continue.");
 });
 summary.addEventListener("click",()=>{if(node.open&&!busy){approved=null;hideExport();controls()}});
 controls();
}

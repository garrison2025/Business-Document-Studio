import {BRAND_BYTES,BRAND_LIMIT,companyBrand,parseBrands,serializeBrands,mergeBrands,checkBrandPixels} from "./core/company-brand-profiles.mjs";
import {tx} from "./document-store.mjs";
const currentKey="companyBrandProfiles",recoveryKey="companyBrandProfilesBeforeImport";
const blank=serializeBrands([]);
function withState(mode,work){
 return tx(["workspace"],mode,(t,q,done)=>{
  const s=t.objectStore("workspace");
  q(s.get(currentKey),raw=>{const before=raw===undefined?blank:raw;work(s,q,done,before,parseBrands(before))});
 });
}
const profiles=()=>withState("readonly",(s,q,done,before,rows)=>done(rows));
const store=raw=>new Blob([raw],{type:"application/json"});
function download(raw,name){
 const url=URL.createObjectURL(store(raw)),a=document.createElement("a");
 a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1500);
}
async function verifyImageDecoding(incoming){
 for(const profile of incoming){
  let image;
  try{
   const {bytes,width,height}=await checkBrandPixels(profile.logo);
   image=await createImageBitmap(new Blob([bytes],{type:"image/png"}));
   if(image.width!==width||image.height!==height)throw Error("Unexpected image dimensions.");
  }catch{throw Error("A company logo could not be decoded. No logo profiles were imported.")}
  finally{image?.close()}
 }
}
function mountCompanyBrands(library,{draft,usable,apply}){
 const host=document.createElement("details");
 host.id="companyBrandProfiles";
 host.innerHTML=`<summary>Reusable company logos</summary>
 <p class="muted tiny">Explicitly save a company name and its current logo for reuse. Nothing is uploaded or automatically applied. These optional profiles are separate from name shortcuts, documents and the ledger.</p>
 <div class="fields">
 <label class="wide">Saved company logo profile<select id="brandSelected"><option value="">Choose a company</option></select></label>
 <div class="libraryButtons wide">
 <button type="button" id="brandSave">Save current company and logo</button>
 <button type="button" id="brandApply" disabled>Apply selected profile</button>
 <button type="button" id="brandDelete" disabled>Remove selected profile</button>
 </div></div>
 <p class="muted tiny">Logo backups are unencrypted and separate from document backups. Keep them securely. A restore never replaces an existing company with the same name.</p>
 <div class="libraryButtons">
 <button type="button" id="brandExport">Export company logos</button>
 <button type="button" id="brandImport">Preview company logo backup</button>
 <button type="button" id="brandPrior">Download pre-import logo backup</button>
 </div>
 <input id="brandFile" type="file" accept=".json,application/json" hidden>
 <div id="brandPreview" hidden>
 <p id="brandPreviewText"></p><ol id="brandPreviewNames"></ol>
 <div class="libraryButtons">
 <button type="button" id="brandConfirm">Import reviewed company logos</button>
 <button type="button" id="brandCancel">Cancel logo import</button>
 </div></div><p id="brandStatus" role="status"></p>`;
 // Keep independent disclosures under the same library card without nesting summaries.
 library.after(host);
 const e=(name)=>host.querySelector("#brand"+name),say=(text)=>{e("Status").textContent=text};
 let seen=[],pending=null,busy=false;
 const choice=()=>seen.find(r=>r.key===e("Selected").value);
 function controls(){
  for(const k of ["Save","Export","Import","Prior","Selected","Confirm","Cancel"])e(k).disabled=busy;
  for(const k of ["Apply","Delete"])e(k).disabled=busy||!choice();
 }
 function update(rows){
  const selected=e("Selected").value;seen=rows;
  e("Selected").replaceChildren(new Option("Choose a company",""),...rows.map(r=>new Option(r.name,r.key)));
  if(rows.some(r=>r.key===selected))e("Selected").value=selected;
  controls();
 }
 function clearPreview(){
  pending=null;e("Preview").hidden=true;e("PreviewNames").replaceChildren();e("PreviewText").textContent="";
 }
 async function run(fn){
  if(busy)return;
  busy=true;controls();
  try{await fn()}catch(error){
   say(error?.name==="QuotaExceededError"?"Local storage is full. No company logos or recovery snapshot were changed.":error?.message||"Company logo operation failed.");
  }finally{busy=false;controls()}
 }
 host.addEventListener("toggle",()=>{if(host.open)run(async()=>update(await profiles()))});
 e("Selected").onchange=controls;
 e("Save").onclick=()=>run(async()=>{
  clearPreview();
  if(!usable())throw Error("Open an editable document first.");
  const {name,logo}=draft(),row=companyBrand(name,logo);
  const next=await withState("readwrite",(s,q,done,before,rows)=>{
   if(rows.some(x=>x.key===row.key))throw Error("A logo profile with this company name already exists. Remove it first to save a replacement.");
   const combined=mergeBrands(rows,[row]);
   q(s.put(combined,currentKey),()=>done(parseBrands(combined)));
  });
  update(next);e("Selected").value=row.key;say("Company name and logo saved on this device.");
 });
 e("Apply").onclick=()=>run(async()=>{
  const wanted=choice();if(!wanted||!usable())throw Error("Choose a profile and open an editable document.");
  const rows=await profiles(),fresh=rows.find(row=>row.key===wanted.key&&row.logo===wanted.logo&&row.name===wanted.name);
  if(!fresh){update(rows);throw Error("This company profile changed in another tab. Review it again.")}
  if(!usable())throw Error("Open an editable document first.");
  apply(fresh);say("Company and logo applied to the current editor only.");
 });
 e("Delete").onclick=()=>run(async()=>{
  clearPreview();const wanted=choice();if(!wanted)throw Error("Choose a company logo profile.");
  if(!confirm("Remove the saved logo profile for "+wanted.name+"? Existing documents stay unchanged."))return;
  const next=await withState("readwrite",(s,q,done,before,rows)=>{
   if(!rows.some(row=>row.key===wanted.key&&row.logo===wanted.logo&&row.name===wanted.name))throw Error("This company profile changed in another tab. Reopen the list first.");
   const saved=rows.filter(row=>row.key!==wanted.key),raw=serializeBrands(saved);
   q(s.put(raw,currentKey),()=>done(saved));
  });
  update(next);say("Company logo profile removed. Existing documents are unchanged.");
 });
 e("Export").onclick=()=>run(async()=>{
  const raw=await withState("readonly",(s,q,done,before)=>done(before));
  download(raw,"company-logo-profiles-v1.json");say("Company logo backup exported. Store it securely; it is not encrypted.");
 });
 e("Prior").onclick=()=>run(async()=>{
  const raw=await tx(["workspace"],"readonly",(t,q,done)=>q(t.objectStore("workspace").get(recoveryKey),done));
  if(raw===undefined)throw Error("No pre-import logo backup is available.");
  parseBrands(raw);download(raw,"company-logos-before-last-import-v1.json");say("Pre-import logo backup exported. Store it securely.");
 });
 e("Import").onclick=()=>{if(!busy)e("File").click()};
 e("File").onchange=()=>run(async()=>{
  const file=e("File").files[0];e("File").value="";clearPreview();
  if(!file)return;
  if(file.size>BRAND_BYTES)throw Error("The company logo backup exceeds 4 MB.");
  const incoming=parseBrands(await file.text());
  if(!incoming.length)throw Error("This backup does not contain any logo profiles.");
  await verifyImageDecoding(incoming);
  pending=await withState("readonly",(s,q,done,before,rows)=>{
   const next=mergeBrands(rows,incoming);done({before,next,count:incoming.length});
  });
  for(const row of incoming){const li=document.createElement("li");li.textContent=row.name;e("PreviewNames").append(li)}
  e("PreviewText").textContent="Review "+incoming.length+" of up to "+BRAND_LIMIT+" logo profiles to add. No changes have been made.";
  e("Preview").hidden=false;say("Logo backup preview ready. Nothing was imported.");
 });
 e("Cancel").onclick=()=>{clearPreview();e("Import").focus();say("Logo restore cancelled. Nothing was imported.")};
 e("Confirm").onclick=()=>run(async()=>{
  const review=pending;clearPreview();
  if(!review)throw Error("Preview the logo backup again before importing.");
  const saved=await withState("readwrite",(s,q,done,before)=>{
   if(before!==review.before)throw Error("Company logos changed after preview. Review the backup again; nothing was imported.");
   const rows=parseBrands(review.next);
   q(s.put(before,recoveryKey),()=>{});
   q(s.put(review.next,currentKey),()=>done(rows));
  });
  update(saved);say(review.count+" company logo profiles imported. Documents and ledger were not changed.");
  e("Import").disabled=false;e("Import").focus();
 });
 controls();
}
export {mountCompanyBrands};

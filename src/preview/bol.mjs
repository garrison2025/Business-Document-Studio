import {blankLine,calculate,columns,documentData,empty,fields} from "./bol-data.mjs";
import {file} from "./bol-files.mjs";

const $=id=>document.getElementById(id);
const el=(tag,text="")=>{const node=document.createElement(tag);node.textContent=text;return node};
let draft=empty(),active=null,dirty=false,revision=0,timer;
function message(s){$("message").textContent=s;clearTimeout(timer);timer=setTimeout(()=>$("message").textContent="",6500)}
function guard(fn){return async()=>{try{await fn()}catch(e){message(e.message)}}}
function touch(){dirty=true;$("confirm").checked=false;render()}
function control(parent,[key,title,type],data){
 const label=el("label",title),node=el(Array.isArray(type)?"select":"input");
 if(Array.isArray(type)){
  if(!data[key])node.add(new Option("Select…",""));
  for(const v of type)node.add(new Option(v,v));
 }else{
  node.type=type||"text";node.maxLength=key==="instructions"?400:120;
  if(key==="weight"||key==="count")node.inputMode=key==="count"?"numeric":"decimal";
 }
 node.value=data[key];node.dataset.key=key;
 node.oninput=()=>{data[key]=node.value;touch()};
 label.append(node);parent.append(label);
}
function drawCargo(){
 $("cargo").replaceChildren();
 draft.cargoLines.forEach((l,i)=>{
  const row=el("div"),bar=el("div"),remove=el("button","Remove");
  row.className="line";bar.className="bar";remove.disabled=draft.cargoLines.length===1;
  remove.setAttribute("aria-label","Remove cargo row "+(i+1));
  remove.onclick=()=>{
   draft.cargoLines.splice(i,1);drawCargo();touch();
   $("cargo").children[Math.min(i,draft.cargoLines.length-1)].querySelector("input").focus();
  };
  bar.append(el("b","Cargo "+(i+1)),remove);row.append(bar);
  for(const spec of columns)control(row,spec,l);
  $("cargo").append(row);
 });
 $("add").disabled=draft.cargoLines.length>=100;
}
function render(){
 $("ref").textContent=draft.number||"Shipment preview";
 const box=$("preview");box.replaceChildren();
 for(const [k,label] of fields.slice(1))if(draft[k])box.append(el("p",label+": "+draft[k]));
 try{
  const {groups,totals,amounts}=calculate(draft,false,true);
  const packages=groups.map(([p,n])=>p+" × "+n).join("  ·  "),weight=totals.map(([u,n])=>n+" "+u).join("  ·  ");
  box.prepend(el("strong",packages+"  /  "+weight));
  draft.cargoLines.forEach((l,i)=>box.append(el("p",l.description+" · "+l.count+" "+l.pack+" · "+l.weight+" "+l.unit+" ("+l.basis+") → "+amounts[i]+" "+l.unit)));
 }catch(e){box.append(el("p",e.message))}
 try{
  for(const [k,v] of documentData(draft).totals.slice(-3))box.append(el("p",k+": "+v));
  $("validation").textContent="Ready for review. Verify the number and cargo."}
 catch(e){$("validation").textContent=e.message}
}
function mount(data,id=null,rev=0){
 draft=structuredClone(data);active=id;revision=rev;dirty=false;
 $("confirm").checked=false;$("layout").value=draft.layout;
 $("details").replaceChildren();$("more").replaceChildren();
 fields.forEach((s,i)=>control($(i<10?"details":"more"),s,draft));
 $("more").hidden=draft.layout==="Simple"&&!fields.slice(10).some(([k])=>draft[k]);
 drawCargo();render();
}
$("layout").onchange=()=>{
 draft.layout=$("layout").value;
 $("more").hidden=draft.layout==="Simple"&&!fields.slice(10).some(([k])=>draft[k]);touch();
};
$("add").onclick=()=>{draft.cargoLines.push(blankLine());drawCargo();touch();$("cargo").lastElementChild.querySelector("input").focus()};
function review(){
 const {data}=calculate(draft);
 if(!$("confirm").checked)throw Error("Check the shipment confirmation before exporting.");
 return data;
}
function download(bytes,name,type){
 const a=el("a");a.download=name;a.href=URL.createObjectURL(new Blob([bytes],{type}));
 a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
}
for(const b of document.querySelectorAll("[data-out]"))b.onclick=guard(()=>{
 const data=review(),fmt=b.dataset.out;
 download(file(data,fmt),"BOL-"+data.number.replace(/[^a-zA-Z0-9_-]/g,"_")+"."+fmt,fmt==="pdf"?"application/pdf":"application/octet-stream");
});
$("print").onclick=guard(()=>{review();window.print()});

// An isolated store keeps freight revisions out of the accounting schema.
function transaction(mode,fn){
 return new Promise((resolve,reject)=>{
  const r=indexedDB.open("bds-freight",1);
  r.onupgradeneeded=()=>r.result.createObjectStore("shipments",{keyPath:"id"});
  r.onerror=()=>reject(r.error);
  r.onsuccess=()=>{
   const db=r.result,t=db.transaction("shipments",mode),store=t.objectStore("shipments");
   let result,error;
   const q=store.getAll();
   q.onsuccess=()=>{try{result=fn(q.result,store)}catch(e){error=e;t.abort()}};
   t.oncomplete=()=>{db.close();resolve(result)};
   t.onabort=()=>{db.close();reject(error||t.error||Error("Local save failed."))};
  };
 });
}
async function refresh(){
 const records=await transaction("readonly",rows=>rows);
 $("history").replaceChildren();
 for(const r of records.sort((a,b)=>b.updated-a.updated)){
  for(let i=r.versions.length-1;i>=0;i--){
   const opt=new Option((r.versions[i].number||"Untitled")+" · r"+(i+1)+" · "+r.id.slice(0,6),r.id+":"+i);
   opt.selected=r.id===active&&i===revision-1;$("history").add(opt);
  }
 }
}
const discard=()=>!dirty||confirm("Discard unsaved edits in this form?");
$("new").onclick=()=>{if(discard())mount(empty())};
$("save").onclick=guard(async()=>{
 const snap=JSON.stringify(draft),data=calculate(draft,true).data,id=active||crypto.randomUUID(),expected=revision;
 const count=await transaction("readwrite",(rows,s)=>{
  const old=rows.find(x=>x.id===id),versions=old?.versions||[];
  if(versions.length!==expected)throw Error("This shipment changed. Reopen it or back up your current edits.");
  if(versions.length>=100)throw Error("Revision limit reached. Back up the shipment and start a new one.");
  versions.push(data);s.put({id,updated:Date.now(),versions});return versions.length;
 });
 if(active=== (expected?id:null)&&JSON.stringify(draft)===snap){active=id;revision=count;dirty=false}
 message("Saved locally · revision "+count);await refresh();
});
function selection(){
 const [id,i]=$("history").value.split(":");
 if(!id)throw Error("Save or restore a shipment first.");
 return [id,Number(i)];
}
$("open").onclick=guard(async()=>{
 const [id,i]=selection(),r=await transaction("readonly",rows=>rows.find(x=>x.id===id));
 if(!r)throw Error("Shipment no longer available.");
 if(discard()){mount(r.versions[i],id,r.versions.length);message("Opened revision "+(i+1)+". Saving appends a revision.")}
});
$("remove").onclick=guard(async()=>{
 const [id]=selection();
 if(!confirm("Delete all saved revisions of "+$("history").selectedOptions[0].text+"?"))return;
 await transaction("readwrite",(_,s)=>s.delete(id));
 if(id===active){active=null;revision=0;dirty=true}
 await refresh();message("Saved revisions deleted. The open form is unchanged.");
});
$("backup").onclick=guard(async()=>{
 const data=calculate(draft,true).data;
 const versions=await transaction("readonly",rows=>rows.find(x=>x.id===active)?.versions||[]);
 if(JSON.stringify(versions.at(-1))!==JSON.stringify(data))versions.push(data);
 download(JSON.stringify({format:"bds-bol-1",versions}),"shipment-backup.json","application/json");
});
$("restore").onclick=()=>$("upload").click();
$("upload").onchange=guard(async()=>{
 const f=$("upload").files[0];$("upload").value="";
 if(!f)return;
 if(f.size>16000000)throw Error("Backup is too large.");
 const p=JSON.parse(await f.text());
 if(p.format!=="bds-bol-1"||!Array.isArray(p.versions)||!p.versions.length||p.versions.length>101)throw Error("Select a shipment backup.");
 const versions=p.versions.map(x=>calculate(x,true).data);
 if(!discard())return;
 const id=crypto.randomUUID();
 await transaction("readwrite",(_,s)=>s.add({id,versions,updated:Date.now()}));
 mount(versions.at(-1),id,versions.length);await refresh();message("Restored as a new shipment.");
});
window.addEventListener("beforeunload",e=>{if(dirty){e.preventDefault();e.returnValue=""}});
mount(draft);refresh().catch(()=>message("Local history unavailable. You can still export files."));

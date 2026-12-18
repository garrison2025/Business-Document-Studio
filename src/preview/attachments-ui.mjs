import {fileLimit,countLimit,documentLimit,pngLimits,fileBytes,makeAttachment} from "./core/attachments.mjs";
import {encodeCanvasLogo} from "./core/document-logo.mjs";
const el=(tag,text)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;return e};
async function prepare(file){
 if(file.size<1||file.size>fileLimit)throw Error("Choose a file up to 1 MB.");
 const bytes=new Uint8Array(await file.arrayBuffer());
 if(file.type==="application/pdf")return makeAttachment(file.name,"application/pdf",bytes);
 if(!["image/png","image/jpeg","image/webp"].includes(file.type))throw Error("Choose PNG, JPEG, WebP or PDF.");
 const png=bytes[0]===137&&bytes[1]===80&&bytes[2]===78&&bytes[3]===71,jpg=bytes[0]===255&&bytes[1]===216&&bytes[2]===255,webp=String.fromCharCode(...bytes.subarray(0,4))==="RIFF"&&String.fromCharCode(...bytes.subarray(8,12))==="WEBP";
 if(!png&&!jpg&&!webp)throw Error("File contents do not match a raster image.");
 const image=await createImageBitmap(file);
 try{
  const canvas=document.createElement("canvas"),factor=Math.min(1,1600/image.width,1600/image.height);
  canvas.width=Math.max(1,Math.floor(image.width*factor));canvas.height=Math.max(1,Math.floor(image.height*factor));
  canvas.getContext("2d").drawImage(image,0,0,canvas.width,canvas.height);
  const data=encodeCanvasLogo(canvas,pngLimits),name=file.name.replace(/\.[^.]+$/,"")+".png";
  return makeAttachment(name,"image/png",fileBytes(data));
 }finally{image.close()}
}
function saveFile(f){const url=URL.createObjectURL(new Blob([fileBytes(f.data)],{type:f.type})),a=el("a");a.href=url;a.download=f.name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000)}
export function mountAttachments(parent,{record,editable,commit}){
 const panel=el("section");panel.className="attachment-panel";panel.append(el("h3","Local attachments"),el("p","Save the draft first. Up to five files, 1 MB each and 3 MB per document. Images are re-encoded as PNG (max 1600 px); PDFs are downloadable, never embedded. Files are included only in the full workspace backup, not in generated invoices or copies."));
 const label=el("label","Add attachment"),input=el("input");input.type="file";input.accept=".png,.jpg,.jpeg,.webp,.pdf";input.id="attachmentFile";label.append(input);
 const list=el("div"),status=el("p");list.id="attachmentList";status.id="attachmentStatus";status.setAttribute("role","status");panel.append(label,list,status);parent.append(panel);
 let key="",pending=false;
 function refresh(){
  const r=record(),files=r?.attachments||[],can=editable()&&!pending;
  input.disabled=!can||files.length>=countLimit;
  const current=(r?.id||"")+":"+files.map(f=>f.sha256).join(",")+":"+can;
  if(current===key)return;key=current;list.replaceChildren();
  if(!files.length)list.append(el("p","No saved attachments."));
  for(const f of files){
   const row=el("div");row.className="attachment-row";
   if(f.type==="image/png"){const image=el("img");image.alt="Attachment preview: "+f.name;image.src="data:image/png;base64,"+f.data;row.append(image)}
   row.append(el("span",f.name+" · "+Math.ceil(f.size/1024)+" KB"));
   const dl=el("button","Download");dl.type="button";dl.onclick=()=>saveFile(f);row.append(dl);
   if(can){const remove=el("button","Remove");remove.type="button";remove.onclick=()=>{if(confirm("Remove this saved attachment? Keep your original file if needed."))mutate(r,files.filter(x=>x.sha256!==f.sha256))};row.append(remove)}
   list.append(row);
  }
 }
 async function mutate(expected,files){
  if(!editable()||pending)return;
  pending=true;refresh();status.textContent="";
  try{await commit(expected,files);status.textContent="Attachments saved locally."}catch(e){status.textContent=e.message}finally{pending=false;key="";refresh()}
 }
 input.addEventListener("change",async()=>{
  const file=input.files?.[0],expected=record();input.value="";
  if(!file||!editable()||pending)return;
  pending=true;refresh();status.textContent="Preparing file locally…";
  try{
   const f=await prepare(file);
   if(!editable()||record()?.id!==expected.id||record()?.revision!==expected.revision)throw Error("Draft changed while preparing the file. Reopen and retry.");
   const files=[...(expected.attachments||[]),f];
   if(files.length>countLimit||files.reduce((n,x)=>n+x.size,0)>documentLimit)throw Error("Attachment limit exceeded.");
   await commit(expected,files);status.textContent="Attachments saved locally.";
  }catch(e){status.textContent=e.message}finally{pending=false;key="";refresh()}
 });
 refresh();return {refresh};
}

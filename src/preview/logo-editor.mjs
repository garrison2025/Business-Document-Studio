import {logoData} from "./core/document-logo.mjs";
function logoEditor(input,remove,status,onUpdate){
 let value,version=0;
 const set=(v)=>{version++;value=v;input.value="";status.textContent="";remove.disabled=input.disabled||!value};
 input.onchange=async()=>{
  const file=input.files?.[0],local=++version;if(!file)return;input.value="";
  try{
   if(file.size>2*1024*1024||!["image/png","image/jpeg","image/webp"].includes(file.type))throw Error("Select PNG, JPEG or WebP up to 2 MB.");
   const bytes=new Uint8Array(await file.slice(0,12).arrayBuffer());
   const png=bytes[0]===137&&bytes[1]===80&&bytes[2]===78&&bytes[3]===71,jpeg=bytes[0]===255&&bytes[1]===216&&bytes[2]===255;
   const webp=String.fromCharCode(...bytes.slice(0,4))==="RIFF"&&String.fromCharCode(...bytes.slice(8,12))==="WEBP";
   if(!png&&!jpeg&&!webp)throw Error("The selected file is not a supported raster image.");
   const bitmap=await createImageBitmap(file);
   try{
    const scale=Math.min(1,320/bitmap.width,160/bitmap.height),c=document.createElement("canvas");
    c.width=Math.max(1,Math.floor(bitmap.width*scale));c.height=Math.max(1,Math.floor(bitmap.height*scale));
    c.getContext("2d").drawImage(bitmap,0,0,c.width,c.height);
    const data=c.toDataURL("image/png").split(",")[1];logoData(data);
    if(local!==version||input.disabled)return;
    value=data;status.textContent="Logo added on this device.";onUpdate();
   }finally{bitmap.close()}
  }catch(e){if(local===version)status.textContent=e.message}
 };
 remove.onclick=()=>{if(input.disabled)return;set(undefined);status.textContent="Logo removed.";onUpdate()};
 return {set,get:()=>value,controls:()=>{remove.disabled=input.disabled||!value},attach(container){
  if(!value)return;
  const img=document.createElement("img");img.alt="Business logo";img.width=120;img.height=60;img.className="privateLogo";img.src="data:image/png;base64,"+value;container.prepend(img);
 }};
}
export {logoEditor};

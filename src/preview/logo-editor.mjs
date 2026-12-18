import {rasterDimensions,checkDecodedRaster} from "./core/raster-input.mjs";
import {encodeCanvasLogo} from "./core/document-logo.mjs";
function logoEditor(input,remove,status,onUpdate){
 let value,version=0;
 const set=(v)=>{version++;value=v;input.value="";status.textContent="";remove.disabled=input.disabled||!value};
 input.onchange=async()=>{
  const file=input.files?.[0],local=++version;if(!file)return;input.value="";
  try{
   if(file.size>2*1024*1024||!["image/png","image/jpeg","image/webp"].includes(file.type))throw Error("Select PNG, JPEG or WebP up to 2 MB.");
   rasterDimensions(new Uint8Array(await file.arrayBuffer()),file.type);
   const bitmap=await createImageBitmap(file);
   try{
    checkDecodedRaster(bitmap);
    const scale=Math.min(1,320/bitmap.width,160/bitmap.height),c=document.createElement("canvas");
    c.width=Math.max(1,Math.floor(bitmap.width*scale));c.height=Math.max(1,Math.floor(bitmap.height*scale));
    c.getContext("2d").drawImage(bitmap,0,0,c.width,c.height);
    const data=encodeCanvasLogo(c);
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

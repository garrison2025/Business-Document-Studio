// Inspect bounded untrusted raster files before allocating browser-decoded pixels.
const MAX_EDGE=8192, MAX_PIXELS=24_000_000;
const invalid=()=>{throw Error("The selected file is not a supported raster image.")};
const ascii=(b,offset,n)=>String.fromCharCode(...b.subarray(offset,offset+n));
const u24=(b,o)=>b[o]|b[o+1]<<8|b[o+2]<<16;
function check(width,height){
 if(!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1)invalid();
 if(width>MAX_EDGE||height>MAX_EDGE||width*height>MAX_PIXELS)throw Error("Image exceeds 8192 pixels per side or 24 megapixels. Resize it before adding.");
 return {width,height};
}
function png(b,v){
 if(b.length<33||v.getUint32(0)!==0x89504e47||v.getUint32(4)!==0x0d0a1a0a||v.getUint32(8)!==13||ascii(b,12,4)!=="IHDR")invalid();
 const size=check(v.getUint32(16),v.getUint32(20));
 for(let o=8;o+12<=b.length;){
  const n=v.getUint32(o),type=ascii(b,o+4,4);
  if(n>b.length-o-12)invalid();
  if(type==="acTL")throw Error("Animated images are not supported.");
  if(type==="IDAT")return size;
  o+=12+n;
 }
 invalid();
}
function jpeg(b,v){
 if(b.length<4||b[0]!==255||b[1]!==216)invalid();
 const frames=new Set([0xc0,0xc1,0xc2,0xc3,0xc5,0xc6,0xc7,0xc9,0xca,0xcb,0xcd,0xce,0xcf]);
 let size;
 for(let o=2;o<b.length;){
  if(b[o++]!==255)invalid();
  while(b[o]===255)o++;
  const marker=b[o++];
  if(marker===0xda){if(!size)invalid();return size;}
  if(marker===0xd9||marker===0||marker===0xd8||o+2>b.length)invalid();
  const n=v.getUint16(o);
  if(n<2||o+n>b.length)invalid();
  if(frames.has(marker)){
   if(n<8||size)invalid();
   size=check(v.getUint16(o+5),v.getUint16(o+3));
  }
  o+=n;
 }
 invalid();
}
function webp(b,v){
 if(b.length<20||ascii(b,0,4)!=="RIFF"||ascii(b,8,4)!=="WEBP"||v.getUint32(4,true)+8!==b.length)invalid();
 let canvas,frame;
 for(let o=12;o+8<=b.length;){
  const type=ascii(b,o,4),n=v.getUint32(o+4,true),p=o+8;
  if(n>b.length-p||p+n+(n%2)>b.length)invalid();
  if(type==="ANIM"||type==="ANMF")throw Error("Animated images are not supported.");
  if(type==="VP8X"){
   if(n!==10||canvas||o!==12)invalid();
   if(b[p]&2)throw Error("Animated images are not supported.");
   canvas=check(u24(b,p+4)+1,u24(b,p+7)+1);
  }
  if(type==="VP8 "){
   if(frame||n<10||(b[p]&1)||b[p+3]!==157||b[p+4]!==1||b[p+5]!==42)invalid();
   frame=check(v.getUint16(p+6,true)&0x3fff,v.getUint16(p+8,true)&0x3fff);
  }
  if(type==="VP8L"){
   if(frame||n<5||b[p]!==47)invalid();
   const packed=v.getUint32(p+1,true);
   if(packed>>>29)invalid();
   frame=check((packed&0x3fff)+1,((packed>>>14)&0x3fff)+1);
  }
  o=p+n+(n%2);
  if(o===b.length){
   if(!frame||canvas&&(canvas.width!==frame.width||canvas.height!==frame.height))invalid();
   return frame;
  }
 }
 invalid();
}
export function rasterDimensions(bytes,type){
 if(!(bytes instanceof Uint8Array)||bytes.length<12)invalid();
 const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 if(type==="image/png")return png(bytes,v);
 if(type==="image/jpeg")return jpeg(bytes,v);
 if(type==="image/webp")return webp(bytes,v);
 invalid();
}
// Check browser-decoded dimensions as a second guard (e.g. orientation metadata).
export function checkDecodedRaster(image){return check(image.width,image.height)}

const LIMIT=196608;
function decode(value,limit=LIMIT){
 if(typeof value!=="string"||value.length>limit||!/^[A-Za-z0-9+/]+={0,2}$/.test(value)||value.length%4!==0)throw Error("Invalid PNG logo.");
 const bytes=Uint8Array.from(atob(value),c=>c.charCodeAt(0));
 return {bytes,dv:new DataView(bytes.buffer)};
}
function header(bytes,dv,maxW=320,maxH=160){
 if(bytes.length<57||dv.getUint32(0)!==2303741511||dv.getUint32(4)!==218765834||dv.getUint32(8)!==13||dv.getUint32(12)!==1229472850)throw Error("Invalid PNG logo.");
 const width=dv.getUint32(16),height=dv.getUint32(20);
 if(!width||!height||width>maxW||height>maxH)throw Error("Invalid logo dimensions.");
 if(bytes[24]!==8||![2,6].includes(bytes[25])||bytes[26]!==0||bytes[27]!==0||bytes[28]!==0)throw Error("Unsupported logo encoding.");
 return {width,height};
}
function crc(bytes,from,to){let c=0xffffffff;for(let i=from;i<to;i++){c^=bytes[i];for(let bit=0;bit<8;bit++)c=(c>>>1)^((c&1)?0xedb88320:0)}return (c^0xffffffff)>>>0}
function logoData(value,limits={}){
 const {bytes,dv}=decode(value,limits.limit),{width,height}=header(bytes,dv,limits.maxW,limits.maxH);
 const permitted=new Map([[0x49484452,13],[0x73424742,1],[0x70485973,9],[0x67414d41,4],[0x6348524d,32],[0x49454e44,0]]);
 let offset=8,seenData=false;
 while(offset+12<=bytes.length){
  const n=dv.getUint32(offset),type=dv.getUint32(offset+4),tail=offset+12+n;if(tail>bytes.length)break;
  if(crc(bytes,offset+4,tail-4)!==dv.getUint32(tail-4))throw Error("Damaged PNG logo.");
  if(type===0x49444154&&n)seenData=true;
  else if(!permitted.has(type)||permitted.get(type)!==n||type===0x49484452&&offset!==8)throw Error("Unsupported PNG logo metadata.");
  if(type===1229278788&&n===0&&seenData&&tail===bytes.length)return {bytes,width,height};
  offset=tail;
 }
 throw Error("Invalid PNG logo structure.");
}
// Only for our freshly rendered browser Canvas, never a file or backup value.
function encodeCanvasLogo(canvas,limits={}){
 const url=canvas.toDataURL("image/png"),prefix="data:image/png;base64,";
 if(!url.startsWith(prefix))throw Error("The browser did not produce a PNG logo.");
 const value=url.slice(prefix.length),{bytes,dv}=decode(value,limits.limit);
 header(bytes,dv,limits.maxW,limits.maxH);
 let offset=8,seenData=false;
 const removable=new Map();
 while(offset+12<=bytes.length){
  const n=dv.getUint32(offset),type=dv.getUint32(offset+4),tail=offset+12+n;
  if(tail>bytes.length||type===0x49454e44&&tail!==bytes.length)throw Error("Invalid PNG logo structure.");
  if(type===0x73424954||type===0x73524742){
   // WebKit writes all-8 sBIT and perceptual sRGB for the default sRGB canvas.
   // Such tags are redundant for this 8-bit raster. Never normalize uploaded or backup PNG bytes.
   const significant=type===0x73424954;
   if(removable.has(type)||seenData||offset===8||n!==(significant?(bytes[25]===6?4:3):1)||!bytes.subarray(offset+8,tail-4).every(v=>v===(significant?8:0)))throw Error("Unsupported PNG logo metadata.");
   if(crc(bytes,offset+4,tail-4)!==dv.getUint32(tail-4))throw Error("Damaged PNG logo.");
   removable.set(type,[offset,tail]);
  }
  if(type===0x49444154)seenData=true;
  offset=tail;
 }
 if(offset!==bytes.length)throw Error("Invalid PNG logo structure.");
 // Only the known WebKit case needs normalization; ordinary outputs go through unchanged.
 if(!removable.has(0x73424954)){logoData(value,limits);return value}
 const ranges=[...removable.values()],output=new Uint8Array(bytes.length-ranges.reduce((sum,[a,b])=>sum+b-a,0));
 let previous=0,position=0;
 for(const [from,to] of ranges){
  output.set(bytes.subarray(previous,from),position);position+=from-previous;previous=to;
 }
 output.set(bytes.subarray(previous),position);
 let binary="";
 for(let i=0;i<output.length;i+=8192)binary+=String.fromCharCode(...output.subarray(i,i+8192));
 const normalized=btoa(binary);
 logoData(normalized,limits);return normalized;
}
export {logoData,encodeCanvasLogo};

// A separate, opt-in package. It is never part of ordinary document backup v1–v3.
import {party} from "./library.mjs";
import {logoData} from "./document-logo.mjs";
const TYPE="bds-company-brand-profiles",VERSION=1;
const BRAND_LIMIT=20,BRAND_BYTES=4*1024*1024;
function ownKeys(value,keys){
 if(!value||typeof value!=="object"||Array.isArray(value)||Object.keys(value).length!==keys.length||!keys.every(k=>Object.hasOwn(value,k)))throw Error("Invalid company logo backup fields.");
 return value;
}
function companyBrand(name,logo){
 const {key,name:canonical}=party("business",name);
 if(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u.test(canonical)||!canonical.normalize("NFKC").trim())throw Error("Enter a visible company name without control characters.");
 if(!logo)throw Error("Add a company logo before saving its profile.");
 logoData(logo);
 return {key,name:canonical,logo};
}
function validated(profiles){
 if(!Array.isArray(profiles)||profiles.length>BRAND_LIMIT)throw Error("Keep at most "+BRAND_LIMIT+" company logo profiles.");
 const keys=new Set();
 return profiles.map(row=>{
  ownKeys(row,["key","name","logo"]);
  const clean=companyBrand(row.name,row.logo);
  if(clean.key!==row.key||keys.has(row.key))throw Error("Duplicate or mismatched company name in the logo backup.");
  keys.add(clean.key);return clean;
 }).sort((a,b)=>a.key<b.key?-1:a.key>b.key?1:0);
}
function parseBrands(raw){
 if(typeof raw!=="string"||raw.length>BRAND_BYTES||new TextEncoder().encode(raw).length>BRAND_BYTES)throw Error("The company logo backup exceeds 4 MB.");
 let data;try{data=JSON.parse(raw)}catch{throw Error("This is not a readable company logo backup.")}
 ownKeys(data,["type","schemaVersion","profiles"]);
 if(data.type!==TYPE||data.schemaVersion!==VERSION)throw Error("Choose a version 1 company logo backup, not a document backup.");
 return validated(data.profiles);
}
function serializeBrands(profiles){
 const raw=JSON.stringify({type:TYPE,schemaVersion:VERSION,profiles:validated(profiles)});
 if(new TextEncoder().encode(raw).length>BRAND_BYTES)throw Error("The company logo backup exceeds 4 MB.");
 return raw;
}
function mergeBrands(current,incoming){
 const keys=new Set(current.map(row=>row.key));
 if(incoming.some(row=>keys.has(row.key)))throw Error("A company with the same name already exists. No logo profiles were imported.");
 const next=[...current,...incoming];
 return serializeBrands(next);
}
// Native image decoders can recover damaged files differently. Check bounded PNG
// scanlines before asking a browser decoder to open imported reusable artwork.
async function checkBrandPixels(encoded){
 const image=logoData(encoded),{bytes,width,height}=image;
 const v=new DataView(bytes.buffer),chunks=[];
 let length=0,afterIDAT=false;
 for(let offset=8;offset+12<=bytes.length;){
  const n=v.getUint32(offset),type=v.getUint32(offset+4);
  if(type===0x49444154){
   if(afterIDAT)throw Error("PNG image data chunks are out of sequence.");
   chunks.push(bytes.subarray(offset+8,offset+8+n));length+=n;
  }else if(chunks.length)afterIDAT=true;
  offset+=n+12;
 }
 if(length<6)throw Error("PNG image data is incomplete.");
 const compressed=new Uint8Array(length);let cursor=0;
 for(const chunk of chunks){compressed.set(chunk,cursor);cursor+=chunk.length}
 const cm=compressed[0],fl=compressed[1],trailer=new DataView(compressed.buffer).getUint32(length-4);
 if((cm&15)!==8||(cm>>>4)>7||((cm<<8)|fl)%31!==0||(fl&32)!==0)throw Error("Invalid PNG image compression header.");
 let read=0,total=0,a=1,b=0;
 const row=width*(bytes[25]===6?4:3)+1,expected=row*height;
 const source=new ReadableStream({pull(controller){
  if(read>=length){controller.close();return}
  const end=Math.min(length,read+1024);controller.enqueue(compressed.subarray(read,end));read=end;
 }});
 const reader=source.pipeThrough(new DecompressionStream("deflate")).getReader();
 try{
  for(;;){
   const {value,done}=await reader.read();if(done)break;
   if(total+value.length>expected)throw Error("PNG image exceeds the declared scanline size.");
   for(let i=0;i<value.length;i++,total++){
    const x=value[i];
    if(total%row===0&&x>4)throw Error("Invalid PNG scanline filter.");
    a=(a+x)%65521;b=(b+a)%65521;
   }
  }
  if(total!==expected||((b<<16)|a)>>>0!==trailer)throw Error("PNG image data length or checksum does not match.");
 }finally{
  try{await reader.cancel()}catch{}
  reader.releaseLock();
 }
 return image;
}
export {BRAND_LIMIT,BRAND_BYTES,companyBrand,mergeBrands,parseBrands,serializeBrands,checkBrandPixels};

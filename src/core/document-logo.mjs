const LIMIT=196608;
function logoData(value){
 if(typeof value!=="string"||value.length>LIMIT||!/^[A-Za-z0-9+/]+={0,2}$/.test(value)||value.length%4!==0)throw Error("Invalid PNG logo.");
 const bytes=Uint8Array.from(atob(value),c=>c.charCodeAt(0)),dv=new DataView(bytes.buffer);
 if(bytes.length<57||dv.getUint32(0)!==2303741511||dv.getUint32(4)!==218765834||dv.getUint32(8)!==13||dv.getUint32(12)!==1229472850)throw Error("Invalid PNG logo.");
 const width=dv.getUint32(16),height=dv.getUint32(20);
 if(!width||!height||width>320||height>160)throw Error("Invalid logo dimensions.");
 if(bytes[24]!==8||![2,6].includes(bytes[25])||bytes[26]!==0||bytes[27]!==0||bytes[28]!==0)throw Error("Unsupported logo encoding.");
 const permitted=new Map([[0x49484452,13],[0x73424742,1],[0x70485973,9],[0x67414d41,4],[0x6348524d,32],[0x49454e44,0]]);
 let offset=8,seenData=false;
 const crc=(from,to)=>{let c=0xffffffff;for(let i=from;i<to;i++){c^=bytes[i];for(let bit=0;bit<8;bit++)c=(c>>>1)^((c&1)?0xedb88320:0)}return (c^0xffffffff)>>>0};
 while(offset+12<=bytes.length){
  const n=dv.getUint32(offset),type=dv.getUint32(offset+4),tail=offset+12+n;if(tail>bytes.length)break;
  if(crc(offset+4,tail-4)!==dv.getUint32(tail-4))throw Error("Damaged PNG logo.");
  if(type===0x49444154&&n)seenData=true;
  else if(!permitted.has(type)||permitted.get(type)!==n||type===0x49484452&&offset!==8)throw Error("Unsupported PNG logo metadata.");
  if(type===1229278788&&n===0&&seenData&&tail===bytes.length)return {bytes,width,height};
  offset=tail;
 }
 throw Error("Invalid PNG logo structure.");
}
export {logoData};

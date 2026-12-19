import {regular,bold} from "./pdf-font-data.mjs";
// Windows-1252 printable repertoire. PDF simple TrueType fonts use WinAnsiEncoding.
// Explicit ToUnicode mapping preserves selectable/extractable text.
const special=[0x20ac,null,0x201a,0x0192,0x201e,0x2026,0x2020,0x2021,0x02c6,0x2030,0x0160,0x2039,0x0152,null,0x017d,null,null,0x2018,0x2019,0x201c,0x201d,0x2022,0x2013,0x2014,0x02dc,0x2122,0x0161,0x203a,0x0153,null,0x017e,0x0178];
const entries=Array.from({length:224},(_,i)=>[i+32,i+32]).map(([b,c])=>[b,b===127?null:b>=128&&b<=159?special[b-128]:c]).filter(([,c])=>c!==null);
const encode=new Map(entries.map(([b,c])=>[c,b]));
export function safePdfText(value){
 const s=String(value??"").replace(/\r\n?/g,"\n").replace(/\t/g,"    ").normalize("NFC");
 for(const c of s)if(c!=="\n"&&!encode.has(c.codePointAt(0)))throw Object.assign(Error("Direct PDF supports Western European text and common currency symbols. Use Print / Save PDF for other characters."),{code:"PDF_UNSUPPORTED_TEXT"});
 return s;
}
export function escapePdfText(value){
 let out="";
 for(const c of safePdfText(value)){
  if(c==="\n"){out+="\\n";continue}
  const b=encode.get(c.codePointAt(0));
  out+=b>=128?"\\"+b.toString(8).padStart(3,"0"):c==="("||c===")"||c==="\\"?"\\"+c:c;
 }
 return out;
}
function inspectFont(bytes){
 const v=new DataView(bytes.buffer),u16=i=>v.getUint16(i),i16=i=>v.getInt16(i),u32=i=>v.getUint32(i),tables={};
 for(let i=0;i<u16(4);i++){const p=12+16*i;tables[String.fromCharCode(...bytes.slice(p,p+4))]=u32(p+8)}
 const head=tables.head,hhea=tables.hhea,os=tables["OS/2"],hmtx=tables.hmtx,cmap=tables.cmap,units=u16(head+18),scale=n=>Math.round(n*1000/units);
 if(!head||!hhea||!os||!hmtx||!cmap||!units||scale(u16(hmtx))!==600||(u16(os+8)&2)!==0)throw Error("Invalid embedded font metrics or embedding permission");
 let fmt;
 for(let i=0;i<u16(cmap+2);i++){const p=cmap+4+8*i,at=cmap+u32(p+4);if(u16(p)===3&&u16(p+2)===1&&u16(at)===4)fmt=at}
 if(fmt===undefined)throw Error("Missing Unicode cmap");
 const n=u16(fmt+6)/2,end=fmt+14,start=end+2*n+2,delta=start+2*n,range=delta+2*n;
 function glyph(cp){for(let i=0;i<n;i++)if(cp<=u16(end+i*2)){if(cp<u16(start+i*2))return 0;const off=u16(range+i*2);if(!off)return (cp+i16(delta+i*2))&65535;const g=u16(range+i*2+off+2*(cp-u16(start+i*2)));return g?(g+i16(delta+i*2))&65535:0}return 0}
 for(const [,cp] of entries){const g=glyph(cp);if(!g||scale(u16(hmtx+4*Math.min(g,u16(hhea+34)-1)))!==600)throw Error("Missing or non-monospace embedded glyph U+"+cp.toString(16))}
 return {bbox:[36,38,40,42].map(i=>scale(i16(head+i))),ascent:scale(i16(hhea+4)),descent:scale(i16(hhea+6)),cap:scale(u16(os)>=2?i16(os+88):i16(hhea+4))};
}
const hex=(v,n)=>v.toString(16).toUpperCase().padStart(n,"0");
const cmapEntries=entries.map(([b,c])=>"<"+hex(b,2)+"> <"+hex(c,4)+">");
const cmapText="/CIDInit /ProcSet findresource begin\n12 dict begin\nbegincmap\n/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def\n/CMapName /BDStudioWinAnsiUCS def\n/CMapType 2 def\n1 begincodespacerange\n<00> <FF>\nendcodespacerange\n"+Array.from({length:Math.ceil(cmapEntries.length/100)},(_,i)=>{const a=cmapEntries.slice(i*100,i*100+100);return a.length+" beginbfchar\n"+a.join("\n")+"\nendbfchar"}).join("\n")+"\nendcmap\nCMapName currentdict /CMap defineresource pop\nend\nend";
const stream=(dict,data)=>"<< "+dict+" /Length "+data.length+" >>\nstream\n"+data+"\nendstream";
let cache;
function fonts(){if(!cache)cache=[regular,bold].map((base,i)=>{const binary=atob(base),bytes=Uint8Array.from(binary,c=>c.charCodeAt(0));return {binary,metrics:inspectFont(bytes),name:"BDStudioMono-"+(i?"Bold":"Regular")}});return cache}
export function installPdfFonts(objs){
 const unicode=objs.length;objs.push(stream("",cmapText));
 for(const [i,f] of fonts().entries()){
  const file=objs.length,descriptor=file+1,m=f.metrics;
  objs.push(stream("/Length1 "+f.binary.length,f.binary));
  objs.push("<< /Type /FontDescriptor /FontName /"+f.name+" /Flags 33 /FontBBox ["+m.bbox.join(" ")+"] /ItalicAngle 0 /Ascent "+m.ascent+" /Descent "+m.descent+" /CapHeight "+m.cap+" /StemV "+(i?120:80)+" /FontFile2 "+file+" 0 R >>");
  objs[3+i]="<< /Type /Font /Subtype /TrueType /BaseFont /"+f.name+" /FirstChar 32 /LastChar 255 /Widths ["+Array(224).fill(600).join(" ")+"] /Encoding /WinAnsiEncoding /FontDescriptor "+descriptor+" 0 R /ToUnicode "+unicode+" 0 R >>";
 }
}

import {zip,xml,crc32,workbookPrintFit} from "./exports.mjs";
import {csvFields} from "../core/tracker-csv.mjs";
const MIME="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",NS="http://schemas.openxmlformats.org/spreadsheetml/2006/main",REL="http://schemas.openxmlformats.org/officeDocument/2006/relationships",PACK="http://schemas.openxmlformats.org/package/2006/relationships";
const LIMIT=2*1024*1024,EXPANDED=5*1024*1024;
const allowed=new Set(["[Content_Types].xml","_rels/.rels","docProps/app.xml","docProps/core.xml","docProps/custom.xml","xl/workbook.xml","xl/_rels/workbook.xml.rels","xl/styles.xml","xl/theme/theme1.xml","xl/sharedStrings.xml","xl/worksheets/sheet1.xml"]);
function makeTrackerRegister(records){
 if(records.length>1000)throw Error("This register supports up to 1000 invoices. Use a JSON backup for larger registers.");
 const definitions=["Status","BDS transaction count"],header=csvFields.map(([,v])=>v).concat(definitions);
 const parts={
  "[Content_Types].xml":'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="'+MIME+".main+xml"+'"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
  "_rels/.rels":'<Relationships xmlns="'+PACK+'"><Relationship Id="rId1" Type="'+REL+'/officeDocument" Target="xl/workbook.xml"/></Relationships>',
  "xl/workbook.xml":'<workbook xmlns="'+NS+'" xmlns:r="'+REL+'"><sheets><sheet name="Invoice Register" sheetId="1" r:id="rId1"/></sheets></workbook>',
  "xl/_rels/workbook.xml.rels":'<Relationships xmlns="'+PACK+'"><Relationship Id="rId1" Type="'+REL+'/worksheet" Target="worksheets/sheet1.xml"/></Relationships>'
 };
 const rows=[header,...records.map(r=>csvFields.map(([key])=>r[key]).concat(r.status,String(r.events.length)))];
 const sheet=rows.map((row,i)=>'<row r="'+(i+1)+'">'+row.map((v,j)=>{
  const ref=String.fromCharCode(65+j)+(i+1);
  if(i&&(j===4||j===8)&&/^\d+(?:\.\d+)?$/.test(v))return '<c r="'+ref+'"><v>'+v+'</v></c>';
  return '<c r="'+ref+'" t="inlineStr"><is><t xml:space="preserve">'+xml(v)+'</t></is></c>';
 }).join("")+'</row>').join("");
 parts["xl/worksheets/sheet1.xml"]='<worksheet xmlns="'+NS+'"><cols><col min="1" max="3" width="27" customWidth="1"/><col min="4" max="9" width="18" customWidth="1"/></cols><sheetData>'+sheet+'</sheetData></worksheet>';
 workbookPrintFit(parts);
 return zip(parts);
}
async function unzipRegister(bytes){
 if(!(bytes instanceof Uint8Array)||bytes.length<22||bytes.length>LIMIT)throw Error("XLSX exceeds 2 MB or is invalid.");
 const d=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),u16=i=>d.getUint16(i,true),u32=i=>d.getUint32(i,true);
 const checked=(condition,text="Unsupported or damaged XLSX archive.")=>{if(!condition)throw Error(text)};
 let end=bytes.length-22;
 // The accepted profile has no ZIP comments, trailing bytes, multiple disks or ZIP64.
 checked(u32(end)===0x06054b50&&u16(end+20)===0&&u16(end+4)===0&&u16(end+6)===0);
 const count=u16(end+10),central=u32(end+16);
 checked(count>0&&count<=allowed.size&&u16(end+8)===count&&central<=end&&u32(end+12)===end-central);
 let pos=central,total=0;const entries=new Map(),regions=[],decode=new TextDecoder("utf-8",{fatal:true});
 for(let i=0;i<count;i++){
  checked(pos+46<=end&&u32(pos)===0x02014b50&&u16(pos+34)===0);
  const method=u16(pos+10),flags=u16(pos+8),crc=u32(pos+16),compressed=u32(pos+20),size=u32(pos+24),n=u16(pos+28),extra=u16(pos+30),comment=u16(pos+32),local=u32(pos+42);
  checked((method===0||method===8)&&!(flags&~0x080E)&&n>0&&n<=120&&pos+46+n+extra+comment<=end&&local+30<=central);
  const name=decode.decode(bytes.subarray(pos+46,pos+46+n));
  checked(allowed.has(name)&&!entries.has(name),"Unsupported or unsafe workbook entry.");
  checked(u32(local)===0x04034b50&&u16(local+6)===flags&&u16(local+8)===method&&u16(local+26)===n);
  if(!(flags&8))checked(u32(local+14)===crc&&u32(local+18)===compressed&&u32(local+22)===size);
  const at=local+30+n+u16(local+28),after=at+compressed;
  checked(after<=central&&decode.decode(bytes.subarray(local+30,local+30+n))===name);
  checked(!regions.some(([a,b])=>local<b&&after>a));regions.push([local,after]);
  total+=size;checked(total<=EXPANDED&&size>0);
  const payload=bytes.subarray(at,after);let output;
  if(method===0){checked(compressed===size);output=payload}
  else{
   if(typeof DecompressionStream!=="function")throw Error("Compressed workbooks are unsupported in this browser. Save as CSV instead.");
   const reader=new Blob([payload]).stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader();
   output=new Uint8Array(size);let written=0;
   try{while(true){const {value,done}=await reader.read();if(done)break;if(written+value.length>size){await reader.cancel();throw Error("Workbook exceeds its declared size.");}output.set(value,written);written+=value.length}}
   finally{reader.releaseLock()}
   checked(written===size);
  }
  checked(crc32(output)===crc);entries.set(name,decode.decode(output));pos+=46+n+extra+comment;
 }
 checked(pos===end);return entries;
}
function parseXml(source,root,ns){
 if(!source||/<!DOCTYPE|<!ENTITY/i.test(source))throw Error("Unsupported or unsafe workbook XML.");
 const d=new DOMParser().parseFromString(source,"application/xml"),e=d.documentElement;
 if(e.localName!==root||e.namespaceURI!==ns||d.getElementsByTagName("parsererror").length)throw Error("Invalid workbook XML.");
 return e;
}
const children=(node,local,ns=NS)=>[...node.children].filter(e=>e.localName===local&&e.namespaceURI===ns);
function parseTrackerRegisterXml(parts){
 const workbook=parseXml(parts.get("xl/workbook.xml"),"workbook",NS);
 const sheets=children(workbook,"sheets"),list=sheets.length===1?children(sheets[0],"sheet"):[];
 if(list.length!==1||list[0].getAttribute("name")!=="Invoice Register"||["hidden","veryHidden"].includes(list[0].getAttribute("state")))throw Error("Use the single Invoice Register sheet (or save a CSV).");
 const relationships=parseXml(parts.get("xl/_rels/workbook.xml.rels"),"Relationships",PACK),allowedRelationships=new Set([REL+"/worksheet",REL+"/styles",REL+"/theme",REL+"/sharedStrings"]);
 const r=[...relationships.children];
 if(r.some(x=>x.localName!=="Relationship"||x.namespaceURI!==PACK||x.hasAttribute("TargetMode")||!allowedRelationships.has(x.getAttribute("Type"))))throw Error("Workbook links or unusual relationships are not supported.");
 const sheetLinks=r.filter(x=>x.getAttribute("Type")===REL+"/worksheet");
 if(sheetLinks.length!==1||sheetLinks[0].getAttribute("Id")!==list[0].getAttributeNS(REL,"id")||!["worksheets/sheet1.xml","/xl/worksheets/sheet1.xml"].includes(sheetLinks[0].getAttribute("Target")))throw Error("Invalid worksheet link.");
 const drawing=parseXml(parts.get("xl/worksheets/sheet1.xml"),"worksheet",NS);
 if([...drawing.getElementsByTagNameNS("*","f")].length||[...drawing.children].some(x=>["drawing","legacyDrawing","oleObjects","controls","dataValidations","hyperlinks","tableParts","extLst"].includes(x.localName)))throw Error("Formulas, objects or links are not accepted. Paste values or export CSV.");
 let shared=[];
 if(parts.has("xl/sharedStrings.xml")){
  const table=parseXml(parts.get("xl/sharedStrings.xml"),"sst",NS);
  shared=children(table,"si").map(x=>[...x.getElementsByTagNameNS(NS,"t")].map(n=>n.textContent).join(""));
  if(shared.length>12000)throw Error("Workbook has too many strings.");
 }
 const content=children(drawing,"sheetData");
 if(content.length!==1)throw Error("Workbook has no worksheet data.");
 const rs=children(content[0],"row");if(rs.length>1001)throw Error("Workbook exceeds 1000 invoice rows.");
 let previous=0,header=null;const items=[];
 for(const row of rs){
  const line=Number(row.getAttribute("r"));
  if(!Number.isInteger(line)||line<=previous||line>1001)throw Error("Unsupported worksheet row address.");
  previous=line;const cells=new Map();
  for(const c of children(row,"c")){
   const ref=/^([A-Z]{1,2})([1-9][0-9]{0,3})$/.exec(c.getAttribute("r")||"");if(!ref||Number(ref[2])!==line)throw Error("Unsupported cell address.");
   const column=[...ref[1]].reduce((n,x)=>n*26+x.charCodeAt(0)-64,0)-1;
   if(column>=80||cells.has(column))throw Error("Invalid or repeated worksheet column.");
   const t=c.getAttribute("t")||"n",v=children(c,"v")[0]?.textContent??"";let value;
   if(t==="s"){if(!/^\d+$/.test(v)||Number(v)>=shared.length)throw Error("Invalid shared string.");value=shared[Number(v)]}
   else if(t==="inlineStr"){value=[...c.getElementsByTagNameNS(NS,"t")].map(n=>n.textContent).join("")}
   else if(t==="n"||t==="str"){value=v}
   else throw Error("Unsupported worksheet cell type. Use plain text and numbers.");
   if(value.length>5000)throw Error("An XLSX field is too long.");
   cells.set(column,value);
  }
  if(![...cells.values()].some(Boolean))continue;
  if(!header){
   if(line!==1)throw Error("The first row must be the header.");
   header=Array.from({length:Math.max(...cells.keys())+1},(_,j)=>cells.get(j)||"");
   if(header.some(x=>!x.trim()))throw Error("Every XLSX column needs a header.");
  }else{
   if([...cells].some(([i,v])=>i>=header.length&&v))throw Error("Worksheet has cells beyond the mapped columns.");
   items.push({line,row:header.map((_,j)=>cells.get(j)||"")});
  }
 }
 if(!header)throw Error("The worksheet is empty.");
 return {header,rows:items};
}
async function readTrackerRegister(bytes){return parseTrackerRegisterXml(await unzipRegister(bytes))}
export {makeTrackerRegister,readTrackerRegister,unzipRegister,parseTrackerRegisterXml,MIME};

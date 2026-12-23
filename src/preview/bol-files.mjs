import {documentData,packs} from "./bol-data.mjs";
import {xml,zip} from "./exports.mjs";
import {structuredDocx,singleSheetParts} from "./structured-export.mjs";
import {packPdfPages} from "./structured-pdf.mjs";
import {safePdfText,escapePdfText} from "./pdf-fonts.mjs";

function wrap(text,n){
 let s=safePdfText(text),out=[];
 while(s.length>n){
  const k=s.lastIndexOf(" ",n)>0?s.lastIndexOf(" ",n):n;
  out.push(s.slice(0,k));s=s.slice(k).trimStart();
 }
 return [...out,s];
}
export function previewSvg(input){
 const elements=[];
 pdf(documentData(input,"sample"),elements);
 return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 612 792" font-family="monospace"><rect x="1" y="1" width="610" height="790" fill="white" stroke="#557477"/>'+elements.join("")+'</svg>';
}
function pdf(d,svg){
 const pages=[];
 let ops,y;
 function label(s,x,size=10,bold=false,ink="0.08 0.18 0.24"){
  if(svg)svg.push('<text x="'+x+'" y="'+(792-y)+'" font-size="'+size+'" font-weight="'+(bold?700:400)+'" fill="'+(ink==="1 1 1"?"white":"#132e40")+'">'+xml(s)+'</text>');
  ops.push(ink+" rg BT /F"+(bold?2:1)+" "+size+" Tf "+x+" "+y+" Td ("+escapePdfText(safePdfText(s))+") Tj ET");
 }
 function rule(){ops.push("0.72 0.80 0.81 RG 0.6 w 40 "+y+" m 572 "+y+" l S")}
 function finish(){
  y=32;label("Freight terms do not confirm payment. User-prepared form.",40,9);
  label("Page "+(pages.length+1),508,9,true);pages.push(ops.join("\n")+"\n");
 }
 function start(){
  ops=[];y=746;label(d.rows[0][1],40,16,true);y-=22;
  label("ROAD FREIGHT   /   "+(d.rows[1][1]?.length>70?"See full reference on page 1":d.rows[1][1]||"BOL ________________________"),40,9,true,"0.02 0.38 0.35");
  y-=12;rule();y-=17;
 }
 function ensure(h,table=false){if(y-h<46){finish();start();if(table)header()}}
 function pair([key,value]){
  const lines=wrap(value||"____________________________________________",57);
  ensure(lines.length*13+8);label(key,40,10,true);
  for(const line of lines){label(line,215);y-=13}
  y-=6;
 }
 const xs=[42,205,252,314,386,467,500];
 function header(){
  if(svg)svg.push('<rect x="40" y="'+(792-y-16)+'" width="532" height="22" fill="#143945"/>');
  ops.push("0.08 0.22 0.27 rg 40 "+(y-6)+" 532 22 re f");
  ["GOODS / REF","COUNT","PACK","BASIS","WEIGHT","UNIT","TOTAL"].forEach((s,i)=>label(s,xs[i],9,true,"1 1 1"));y-=23;
 }
 start();
 for(const row of d.rows.slice(1))pair(row);
 y-=10;ensure(55);header();
 for(const row of d.items.slice(1)){
  const lines=wrap(row[0],28);
  ensure(lines.length*12+12,true);
  row.slice(1).forEach((v,j)=>label(v,xs[j+1],j===5?8:9));
  for(const line of lines){label(line,42,9);y-=12}
  y-=1;rule();y-=11;
 }
 y-=8;ensure(d.totals.length*19+28);
 for(const row of d.totals)pair(row);
 for(const line of wrap(d.notice,96)){ensure(12);label(line,40,9);y-=12}
 finish();return packPdfPages(pages,612,792);
}
function workbook(d){
 const parts=singleSheetParts(),rows=[];
 const txt=v=>'<c t="inlineStr"><is><t xml:space="preserve">'+xml(v)+'</t></is></c>';
 const num=v=>'<c><v>'+v+'</v></c>';
 const formula=(f,v)=>'<c'+(v===""?' t="str"':'')+'><f>'+xml(f)+'</f><v>'+v+'</v></c>';
 const add=cells=>rows.push('<row r="'+(rows.length+1)+'">'+cells.map((cell,j)=>cell.replace("<c",'<c r="'+String.fromCharCode(65+j)+(rows.length+1)+'"')).join("")+'</row>');
 for(const [k,v] of d.rows)add([txt(k),txt(v)]);
 add([txt("Basis: Each or Line total. Use lb or kg. Enter one package type per row.")]);
 add(d.items[0].map(txt));
 const first=rows.length+1,last=first+d.items.length-2,range=c=>c+first+":"+c+last;
 for(const row of d.items.slice(1)){
  const i=rows.length+1;
  const valid=['A'+i+'<>""','ISNUMBER(B'+i+')','B'+i+'>0','B'+i+'<=99999','INT(B'+i+')=B'+i,
   'OR('+packs.map(k=>'C'+i+'="'+k+'"').join(',')+')','OR(D'+i+'="Each",D'+i+'="Line total")',
   'ISNUMBER(E'+i+')','E'+i+'>0','E'+i+'<100000','ROUND(E'+i+',3)=E'+i,'OR(F'+i+'="lb",F'+i+'="kg")'];
  const f='IF(COUNTA(A'+i+':F'+i+')=0,"",IF(AND('+valid.join(',')+'),ROUND(IF(D'+i+'="Each",B'+i+'*E'+i+',E'+i+'),3),"CHECK INPUT"))';
  add([...row.slice(0,6).map((v,j)=>!v?"<c/>":[1,4].includes(j)?num(v):txt(v)),formula('IFERROR('+f+',"CHECK INPUT")',row[6])]);
 }
 const sum=(label,filter,values,keys)=>{
  for(const k of keys){
   const name=label+" ("+k+")",value=d.totals.find(r=>r[0]===name)?.[1]||"0";
   add([txt(name),formula('IF(COUNTIF('+range("G")+',"CHECK INPUT")>0,"CHECK INPUT",ROUND(SUMIF('+range(filter)+',"'+k+'",'+range(values)+'),3))',value)]);
  }
 };
 sum("Count","C","B",packs);sum("Weight","F","G",["lb","kg"]);
 for(const r of d.totals.slice(-3))add(r.map(txt));
 add([txt(d.notice)]);
 parts["xl/workbook.xml"]=parts["xl/workbook.xml"].replace("</workbook>",'<calcPr fullCalcOnLoad="1"/></workbook>');
 parts["xl/worksheets/sheet1.xml"]='<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><cols>'+[38,20,16,16,16,10,20].map((w,i)=>'<col min="'+(i+1)+'" max="'+(i+1)+'" width="'+w+'" customWidth="1"/>').join("")+'</cols><sheetData>'+rows.join("")+'</sheetData></worksheet>';
 return zip(parts);
}
export function file(input,format,mode){
 const doc=documentData(input,mode);
 if(format==="pdf")return pdf(doc);
 if(format==="docx")return structuredDocx(doc,{density:"compact"});
 if(format==="xlsx")return workbook(doc);
 throw Error("Unknown file format.");
}

import {calculateBol,bolDocument,bolExample} from "../core/bill-of-lading.mjs";
import {structuredDocx} from "./structured-export.mjs";
import {zip,xml} from "./exports.mjs";
import {safePdfText,escapePdfText,installPdfFonts} from "./pdf-fonts.mjs";
export const bolDocx=input=>structuredDocx(bolDocument(input),{density:input.layout==="short"?"compact":"airy"});
export function bolXlsx(input){
 const r=calculateBol(input),d=bolDocument(input);
 // Excel has 15 significant digits. Refuse lossy numeric exports rather than silently rounding.
 for(const v of [...r.lines.map(x=>x.lineWeight),...r.weightTotals.map(x=>x.weight)])
  if(v.split(".")[0].length>12)throw Error("Weight exceeds precise spreadsheet range (12 whole digits plus 3 decimals).");
 const rows=d.rows.map(x=>x.map(v=>({v})));
 rows.push([{v:"Cargo manifest"}]);
 rows.push(d.items[0].map(v=>({v})));
 const first=rows.length+1;
 for(const [i,x] of r.lines.entries()){
  const n=first+i,values=d.items[i+1];
  rows.push(values.slice(0,6).map((v,j)=>({v,numeric:j===2||j===4})).concat({v:x.lineWeight,numeric:true,formula:'ROUND(IF(D'+n+'="per-unit",C'+n+'*E'+n+',E'+n+'),3)'}));
 }
 const last=rows.length;
 rows.push([{v:"Grouped totals (units must not be combined)"}]);
 for(const t of r.packageTotals){
  const n=rows.length+1,match=t.packaging;
  // Excel SUMIF treats wildcard characters specially; SUMPRODUCT with exact equality avoids that.
  rows.push([{v:"Package total"},{v:match},{v:t.count,numeric:true,formula:'SUMPRODUCT(--EXACT(B'+first+':B'+last+',B'+n+'),C'+first+':C'+last+')'}]);
 }
 for(const t of r.weightTotals){
  const n=rows.length+1;
  rows.push([{v:"Weight total"},{v:t.unit},{v:t.weight,numeric:true,formula:'ROUND(SUMIF(F'+first+':F'+last+',B'+n+',G'+first+':G'+last+'),3)'}]);
 }
 for(const [label,value] of [["Notes",d.notes],["Notice",d.notice]]) {
  const chunks=String(value).split("\n").flatMap(line=>line.match(/.{1,180}/gu)||[""]);
  for(const [i,v] of chunks.entries())rows.push([{v:i?label+" (continued)":label},{v}]);
 }
 return freightWorkbook(rows);
}
function freightWorkbook(rows){
 const ns="http://schemas.openxmlformats.org/spreadsheetml/2006/main";
 const sheet=rows.map((row,i)=>{
  const lines=Math.max(1,...row.map(({v},j)=>String(v).split("\n").reduce((n,line)=>n+Math.max(1,Math.ceil(line.length/(j===0?48:17))),0)));
  return '<row r="'+(i+1)+'" ht="'+Math.min(409,Math.max(18,lines*15))+'" customHeight="1">'+row.map(({v,numeric,formula},j)=>{
  const ref=String.fromCharCode(65+j)+(i+1);
  return numeric?'<c r="'+ref+'" s="1"'+(formula&&v===""?' t="str"':"")+'>'+(formula?'<f>'+xml(formula)+'</f>':'')+'<v>'+xml(v)+'</v></c>':'<c r="'+ref+'" s="1" t="inlineStr"><is><t xml:space="preserve">'+xml(v)+'</t></is></c>';
 }).join("")+'</row>';}).join("");
 return zip({
  "[Content_Types].xml":'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
  "_rels/.rels":'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>',
  "xl/workbook.xml":'<workbook xmlns="'+ns+'" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Freight manifest" sheetId="1" r:id="rId1"/></sheets><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>',
  "xl/_rels/workbook.xml.rels":'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>',
  "xl/styles.xml":'<styleSheet xmlns="'+ns+'"><fonts count="1"><font><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>',
  "xl/worksheets/sheet1.xml":'<worksheet xmlns="'+ns+'"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><cols><col min="1" max="1" width="55" customWidth="1"/><col min="2" max="7" width="20" customWidth="1"/></cols><sheetData>'+sheet+'</sheetData><pageMargins left="0.3" right="0.3" top="0.5" bottom="0.5" header="0.2" footer="0.2"/><pageSetup paperSize="1" orientation="landscape" fitToWidth="1" fitToHeight="0"/></worksheet>'
 });
}
export function bolPdf(input){
 const d=bolDocument(input),W=612,H=792,M=42,pages=[];
 let y=H-M,ops=[];
 const lineGap=input.layout==="short"?3:5;
 function txt(s,size=10,bold=false){ops.push("BT /"+(bold?"F2":"F1")+" "+size+" Tf 1 0 0 1 "+M+" "+y+" Tm ("+escapePdfText(s)+") Tj ET");y-=size+lineGap}
 function finish(){ops.push("BT /F1 9 Tf 1 0 0 1 42 25 Tm (Page "+(pages.length+1)+") Tj ET");pages.push(ops.join("\n"));ops=[];y=H-M}
 function header(){txt("STRAIGHT BILL OF LADING",16,true);if(pages.length)txt("Continued - see first page for document number",9)}
 function block(text,size=10,bold=false){
  const n=Math.floor((W-2*M)/(size*.6));
  for(let line of safePdfText(text).split("\n")){
   do{let k=line.length<=n?line.length:line.lastIndexOf(" ",n);if(k===0&&line.length>n||k<0)k=n;if(y<60){finish();header()}txt(line.slice(0,k),size,bold);line=line.slice(k).trimStart()}while(line.length);
  }
 }
 header();for(const row of d.rows.slice(1))block(row.join(": "));
 block("CARGO MANIFEST",12,true);
 for(const [i,row] of d.items.slice(1).entries()){block((i+1)+". "+row[0],10,true);block("Package: "+row[1]+" | Qty: "+row[2]+" | Basis: "+row[3]);block("Weight input: "+row[4]+" "+row[5]+" | Line weight: "+row[6]+" "+row[5]);}
 block("GROUPED TOTALS",12,true);for(const t of d.totals)block(t.join(": "),10,true);
 block(d.notes);block(d.notice,9);finish();
 const objs=[null,"<< /Type /Catalog /Pages 2 0 R >>",null,"<< /Type /Font /Subtype /Type1 /BaseFont /Courier /Encoding /WinAnsiEncoding >>","<< /Type /Font /Subtype /Type1 /BaseFont /Courier-Bold /Encoding /WinAnsiEncoding >>"],refs=[];
 for(const stream of pages){const id=objs.length;refs.push(id+" 0 R");objs.push("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 "+W+" "+H+"] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents "+(id+1)+" 0 R >>","<< /Length "+stream.length+" >>\nstream\n"+stream+"\nendstream")}
 objs[2]="<< /Type /Pages /Count "+pages.length+" /Kids ["+refs.join(" ")+"] >>";installPdfFonts(objs);
 let out="%PDF-1.4\n%\xE2\xE3\xCF\xD3\n",offsets=[0];for(let i=1;i<objs.length;i++){offsets.push(out.length);out+=i+" 0 obj\n"+objs[i]+"\nendobj\n"}
 const xref=out.length;out+="xref\n0 "+objs.length+"\n0000000000 65535 f \n";for(let i=1;i<objs.length;i++)out+=String(offsets[i]).padStart(10,"0")+" 00000 n \n";
 out+="trailer\n<< /Size "+objs.length+" /Root 1 0 R >>\nstartxref\n"+xref+"\n%%EOF\n";return Uint8Array.from(out,c=>c.charCodeAt(0));
}

export function blankBolDocument(){
 return {rows:[["Title","STRAIGHT BILL OF LADING — BLANK"],...["BOL number (your reference)","Document date","Shipper name / contact","Shipper address","Consignee name / contact","Consignee address","Carrier name / contact","Carrier address","Shipment reference","Origin / destination","Ship / receive dates","Freight terms (prepaid / collect)","Shipper signature","Carrier signature","Receiver signature"].map(x=>[x,""])],
 items:[["Cargo description / dimensions / ref","Package type","Qty","Weight basis","Weight input","Unit","Line weight"],...Array.from({length:3},()=>Array(7).fill(""))],
 totals:[["Package counts (specify each type)",""],["Weight total (lb)",""],["Weight total (kg)",""]],notes:"",notice:"Complete all applicable fields and confirm carrier requirements. Freight terms do not confirm payment. This blank form is not an issued carrier document."};
}
export function blankBolXlsx(){
 const d=blankBolDocument(),rows=d.rows.map(r=>r.map(v=>({v})));
 rows.push([{v:"Cargo manifest - complete the five cargo rows"}]);
 rows.push(d.items[0].map(v=>({v})));
 const first=rows.length+1;
 for(let i=0;i<5;i++){
  const n=first+i,c="C"+n,e="E"+n;
  const formula='IF(COUNTBLANK(A'+n+':F'+n+')=6,"",IF(IFERROR(AND(A'+n+'<>"",OR(B'+n+'="box",B'+n+'="pallet",B'+n+'="crate",B'+n+'="drum",B'+n+'="bag",B'+n+'="bundle",B'+n+'="piece",AND(LEFT(B'+n+',7)="other: ",LEN(B'+n+')>7)),ISNUMBER('+c+'),'+c+'>0,'+c+'<=999999,MOD('+c+',1)=0,ISNUMBER('+e+'),'+e+'>0,'+e+'<=9999999.999,ROUND('+e+',3)='+e+',OR(D'+n+'="per-unit",D'+n+'="line-total"),OR(F'+n+'="lb",F'+n+'="kg")),FALSE),ROUND(IF(D'+n+'="per-unit",'+c+'*'+e+','+e+'),3),"CHECK"))';
  rows.push(Array.from({length:6},()=>({v:""})).concat({v:"",numeric:true,formula}));
 }
 const last=rows.length,range="G"+first+":G"+last;
 rows.push([{v:"Grouped totals - correct all CHECK rows first"}]);
 const guard='OR(COUNTIF('+range+',"CHECK")>0,COUNT('+range+')=0)';
 for(const p of ["box","pallet","crate","drum","bag","bundle","piece","","",""]){
  const n=rows.length+1;
  rows.push([{v:"Package total"},{v:p},{v:"",numeric:true,formula:'IF(OR('+guard+',B'+n+'=""),"",SUMPRODUCT(--EXACT(B'+first+':B'+last+',B'+n+'),C'+first+':C'+last+'))'}]);
 }
 for(const unit of ["lb","kg"]){
  const n=rows.length+1;
  rows.push([{v:"Weight total"},{v:unit},{v:"",numeric:true,formula:'IF('+guard+',"",ROUND(SUMIF(F'+first+':F'+last+',B'+n+','+range+'),3))'}]);
 }
 rows.push([{v:"Instructions"},{v:"Use box, pallet, crate, drum, bag, bundle, piece, or an explicit other: label. Match package labels exactly in the totals section."}],
 [{v:"Weight basis"},{v:"Choose per-unit or line-total; weight unit lb or kg. Do not add different units."}],
 [{v:"Notes / handover instructions"},{v:""}],[{v:"Notice"},{v:"Spreadsheets can be edited; verify calculations, complete all fields, and confirm carrier requirements before use."}]);
 return freightWorkbook(rows);
}
export function publicBolExample(){
 const d=bolExample();d.instructions="FICTIONAL EXAMPLE - NOT FOR SHIPMENT. "+d.instructions;return d;
}

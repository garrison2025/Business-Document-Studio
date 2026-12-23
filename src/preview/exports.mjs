import {detailRows,detailFields} from "../core/document-details.mjs";
import {documentStyle,isAdvancedStyle} from "../core/invoice-styles.mjs";
import {logoData} from "../core/document-logo.mjs";
function utf8(str){const a=[];for(const ch of String(str)){let n=ch.codePointAt(0);if(n>=0xd800&&n<=0xdfff)n=0xfffd;if(n<128)a.push(n);else if(n<2048)a.push(192|(n>>6),128|(n&63));else if(n<65536)a.push(224|(n>>12),128|((n>>6)&63),128|(n&63));else a.push(240|(n>>18),128|((n>>12)&63),128|((n>>6)&63),128|(n&63));}return Uint8Array.from(a);}

function xml(s){return String(s??"").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g,"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&apos;");}

function crc32(b){let c=0xffffffff;for(const n of b){c^=n;for(let i=0;i<8;i++)c=(c>>>1)^((c&1)?0xedb88320:0);}return (c^0xffffffff)>>>0;}

function zip(entries){const parts=[],central=[];let pos=0,cs=0;for(const [name,value] of Object.entries(entries)){const n=utf8(name),b=value instanceof Uint8Array?value:utf8(value),crc=crc32(b);const h=new Uint8Array(30+n.length),d=new DataView(h.buffer);d.setUint32(0,0x04034b50,true);d.setUint16(4,20,true);d.setUint16(6,0x800,true);d.setUint16(12,33,true);d.setUint32(14,crc,true);d.setUint32(18,b.length,true);d.setUint32(22,b.length,true);d.setUint16(26,n.length,true);h.set(n,30);const k=new Uint8Array(46+n.length),v=new DataView(k.buffer);v.setUint32(0,0x02014b50,true);v.setUint16(4,20,true);v.setUint16(6,20,true);v.setUint16(8,0x800,true);v.setUint16(14,33,true);v.setUint32(16,crc,true);v.setUint32(20,b.length,true);v.setUint32(24,b.length,true);v.setUint16(28,n.length,true);v.setUint32(42,pos,true);k.set(n,46);parts.push(h,b);central.push(k);pos+=h.length+b.length;cs+=k.length;}const end=new Uint8Array(22),v=new DataView(end.buffer);v.setUint32(0,0x06054b50,true);v.setUint16(8,central.length,true);v.setUint16(10,central.length,true);v.setUint32(12,cs,true);v.setUint32(16,pos,true);const result=new Uint8Array(pos+cs+22);let at=0;for(const p of [...parts,...central,end]){result.set(p,at);at+=p.length;}return result;}

function packageParts(main,ct,xlsx=false){return {"[Content_Types].xml":'<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/'+main+'" ContentType="'+ct+'"/>'+(xlsx?'<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>':'')+'</Types>',"_rels/.rels":'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="'+main+'"/></Relationships>'};}

const literal = key => key;
function discountDetail(d,s,i,text){
 const l=d.lines[i];if(l.discountPercent===undefined&&l.lineDiscount===undefined)return "";
 if(!Array.isArray(s.line_discounts)||typeof s.line_discounts[i]!=="string")throw Error("Missing line discount calculation snapshot");
 return " ["+text("Line discount")+": "+(l.discountPercent!==undefined?l.discountPercent+"%":d.currency+" "+l.lineDiscount)+"; "+text("amount")+" "+s.line_discounts[i]+"]";
}
function rowsOf(d,s,text){const rows=[[d.kind.toUpperCase(),d.number],["From",d.business],["To",d.customer],["Issued",d.issueDate],[d.kind==="invoice"?"Due":"Valid until",d.dueDate],["Currency",d.currency],["Description","Quantity","Unit price","Tax %","Gross"],...d.lines.map((l,i)=>[l.description+discountDetail(d,s,i,text),l.quantity,l.price,l.taxRate,s.gross[i]]),["Subtotal","","","",s.subtotal],...(s.line_discount_total!==undefined?[["Line discounts","","","",s.line_discount_total]]:[]),["Document discount","","","",s.document_discount??d.discount],["Shipping","","","",d.shipping],["Shipping tax %","","","",d.shippingRate],["Tax ("+(d.inclusive?"included":"additional")+")","","","",s.tax],["Total","","","",s.total],["Notes",d.notes]];return rows.map((r,i)=>i===6?r.map(text):i<6||i>=7+d.lines.length?[text(r[0]),...r.slice(1)]:r);}

function wordLogo(p,logo){
 let drawing="";
 if(logo){
  const {bytes,width,height}=logoData(logo),cx=width*5700,cy=height*5700;
  p["word/media/logo.png"]=bytes;
  p["[Content_Types].xml"]=p["[Content_Types].xml"].replace("</Types>",'<Default Extension="png" ContentType="image/png"/></Types>');
  p["word/_rels/document.xml.rels"]='<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdLogo" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/logo.png"/></Relationships>';
  drawing='<w:p><w:r><w:drawing><wp:inline xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"><wp:extent cx="'+cx+'" cy="'+cy+'"/><wp:docPr id="1" name="Business logo" descr="Business logo"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="0" name="logo.png"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" r:embed="rIdLogo"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="'+cx+'" cy="'+cy+'"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>';
 }
 return drawing;
}
function makeDocx(d,s,{text=literal}={}){
 const p=packageParts("word/document.xml","application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"),rows=rowsOf(d,s,text),style=documentStyle(d.kind,d.style),advanced=isAdvancedStyle(style.id);
 const para=(value,{bold=false,size=22,ink="182438",align="left",after=80,keep=false}={})=>String(value??"").split(/\r\n|\n|\r/).map(t=>'<w:p><w:pPr>'+(keep?'<w:keepNext/>':'')+'<w:spacing w:after="'+after+'" w:line="276" w:lineRule="auto"/><w:jc w:val="'+align+'"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial"/>'+(bold?'<w:b/>':'')+'<w:color w:val="'+ink+'"/><w:sz w:val="'+size+'"/></w:rPr><w:t xml:space="preserve">'+xml(t)+'</w:t></w:r></w:p>').join("");
 const widths=[3960,1320,1920,1320,1920],full=10440, vertical=advanced?(style.density==="compact"?44:style.density==="airy"?128:90):90;
 const tableStart='<w:tbl><w:tblPr><w:tblW w:w="'+full+'" w:type="dxa"/><w:tblBorders><w:top w:val="single" w:sz="'+style.border+'" w:color="'+style.ink+'"/><w:bottom w:val="single" w:sz="'+style.border+'" w:color="'+style.ink+'"/><w:insideH w:val="single" w:sz="4" w:color="'+style.line+'"/></w:tblBorders><w:tblLayout w:type="fixed"/><w:tblCellMar><w:top w:w="'+vertical+'" w:type="dxa"/><w:left w:w="90" w:type="dxa"/><w:bottom w:w="'+vertical+'" w:type="dxa"/><w:right w:w="90" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>'+widths.map(w=>'<w:gridCol w:w="'+w+'"/>').join("")+'</w:tblGrid>';
 const itemRow=(r,header=false)=>'<w:tr>'+(header?'<w:trPr><w:cantSplit/><w:tblHeader/></w:trPr>':'')+widths.map((w,i)=>'<w:tc><w:tcPr><w:tcW w:w="'+w+'" w:type="dxa"/>'+(header?'<w:shd w:val="clear" w:fill="'+style.fill+'"/>':'')+'</w:tcPr>'+para(r[i]??"",{size:20,bold:header,ink:header?style.ink:"182438",align:i===0?"left":"right",after:30})+'</w:tc>').join("")+'</w:tr>';
 const amountRow=r=>{const total=r[0]==="Total",keep=r[0]===text("Tax (included)")||r[0]===text("Tax (additional)"),bg=total?'<w:shd w:val="clear" w:fill="'+style.fill+'"/>':'';return '<w:tr><w:trPr><w:cantSplit/></w:trPr><w:tc><w:tcPr><w:tcW w:w="'+(full-widths[4])+'" w:type="dxa"/><w:gridSpan w:val="4"/>'+bg+'</w:tcPr>'+para(r[0],{bold:total,size:total?24:20,ink:total?style.ink:"182438",align:"right",after:30,keep})+'</w:tc><w:tc><w:tcPr><w:tcW w:w="'+widths[4]+'" w:type="dxa"/>'+bg+'</w:tcPr>'+para(r[4]??"",{bold:total,size:total?24:20,ink:total?style.ink:"182438",align:"right",after:30,keep})+'</w:tc></w:tr>'};
 let body=wordLogo(p,d.logo)+para(rows[0].join(": "),{size:style.titleSize,bold:true,ink:style.ink,align:style.align,after:200,keep:true})+[...rows.slice(1,6),...detailRows(d).map(([k,v])=>[text(k),v])].map(r=>para(r.join(": "))).join("");
 body+=tableStart+itemRow(rows[6],true)+rows.slice(7,7+d.lines.length).map(r=>itemRow(r)).join("")+"</w:tbl>";
 body+=para("",{after:40})+tableStart+rows.slice(7+d.lines.length,-1).map(amountRow).join("")+"</w:tbl>"+para(text("Notes")+": "+d.notes,{after:80});
 p["word/document.xml"]='<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>'+body+'<w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="900" w:right="900" w:bottom="900" w:left="900" w:header="720" w:footer="720" w:gutter="0"/></w:sectPr></w:body></w:document>';
 return zip(p);
}

// OOXML styles use a single neutral palette, explicit editable/formula cells,
 // and currency-specific precision without changing any formulas or references.
function workbookStyles(p,currency,typedDates=false){
 const precision=currency==="JPY"?0:currency==="KWD"?3:2;
 const money=precision===0?"#,##0":"#,##0."+"0".repeat(precision);
 p["[Content_Types].xml"]=p["[Content_Types].xml"].replace("</Types>",'<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>');
 p["xl/_rels/workbook.xml.rels"]=p["xl/_rels/workbook.xml.rels"].replace("</Relationships>",'<Relationship Id="rIdStyles" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>');
 const font=(bold=false,color="182438",size=11)=>'<font>'+(bold?"<b/>":"")+'<sz val="'+size+'"/><color rgb="FF'+color+'"/><name val="Arial"/></font>';
 const xf=(fontId,fillId,numFmtId=0,wrap=false)=>'<xf numFmtId="'+numFmtId+'" fontId="'+fontId+'" fillId="'+fillId+'" borderId="'+(fillId===3?1:0)+'" xfId="0" applyBorder="1" applyFont="1" applyFill="1" applyNumberFormat="1" applyAlignment="1"><alignment vertical="center"'+(wrap?' wrapText="1"':'')+'/></xf>';
 p["xl/styles.xml"]='<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="'+(typedDates?3:2)+'"><numFmt numFmtId="164" formatCode="'+money+'"/><numFmt numFmtId="165" formatCode="0.####"/>'+(typedDates?'<numFmt numFmtId="166" formatCode="yyyy-mm-dd"/>':"")+'</numFmts><fonts count="4">'+font()+font(true,"FFFFFF")+font(true,"203449",16)+font(true,"115E59")+'</fonts><fills count="5"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF203449"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFF0F6FB"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFE7F4F0"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left/><right/><top/><bottom style="thin"><color rgb="FFD5E1EC"/></bottom><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="'+(typedDates?10:9)+'">'+[xf(0,0),xf(1,2,0,true),xf(2,0),xf(0,3,49,true),xf(0,3),xf(0,0,164),xf(3,4,164),xf(3,4),xf(0,0,0,true),...(typedDates?[xf(0,3,166)]:[])].join("")+'</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
}
const styleAttr=n=>n?' s="'+n+'"':"";
const rowHeight=(r,height)=>'<row r="'+r+'" ht="'+height+'" customHeight="1">';
function detailMerge(first,rows,lastColumn){return rows.length?'<mergeCells count="'+rows.length+'">'+rows.map((_,i)=>'<mergeCell ref="B'+(first+i)+':'+lastColumn+(first+i)+'"/>').join("")+'</mergeCells>':""}
function workbookPrintFit(p){
 const file="xl/worksheets/sheet1.xml",xml=p[file];
 const setup='<pageSetup paperSize="1" orientation="landscape" fitToWidth="1" fitToHeight="0"/>';
 p[file]=xml.replace("<cols>",'<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><cols>')
  .replace("</worksheet>",(/<pageMargins\b/.test(xml)?"":'<pageMargins left="0.3" right="0.3" top="0.5" bottom="0.5" header="0.2" footer="0.2"/>')+setup+"</worksheet>");
}
function workbookLogo(p,logo){
 if(!logo)return;
 const {bytes,width,height}=logoData(logo),scale=Math.min(1,112/width,55/height),cx=Math.round(width*scale*9525),cy=Math.round(height*scale*9525);
 const drawingType="application/vnd.openxmlformats-officedocument.drawing+xml";
 p["[Content_Types].xml"]=p["[Content_Types].xml"].replace("</Types>",'<Default Extension="png" ContentType="image/png"/><Override PartName="/xl/drawings/drawing1.xml" ContentType="'+drawingType+'"/></Types>');
 p["xl/media/logo.png"]=bytes;
 p["xl/worksheets/_rels/sheet1.xml.rels"]='<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdLogo" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/drawing" Target="../drawings/drawing1.xml"/></Relationships>';
 p["xl/drawings/_rels/drawing1.xml.rels"]='<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdImage" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/logo.png"/></Relationships>';
 p["xl/worksheets/sheet1.xml"]=p["xl/worksheets/sheet1.xml"].replace("</worksheet>",'<drawing xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" r:id="rIdLogo"/></worksheet>');
 p["xl/drawings/drawing1.xml"]='<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><xdr:oneCellAnchor><xdr:from><xdr:col>3</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>0</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from><xdr:ext cx="'+cx+'" cy="'+cy+'"/><xdr:pic><xdr:nvPicPr><xdr:cNvPr id="1" name="Business logo" descr="Business logo"/><xdr:cNvPicPr/></xdr:nvPicPr><xdr:blipFill><a:blip r:embed="rIdImage"/><a:stretch><a:fillRect/></a:stretch></xdr:blipFill><xdr:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="'+cx+'" cy="'+cy+'"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></xdr:spPr></xdr:pic><xdr:clientData/></xdr:oneCellAnchor></xdr:wsDr>';
}
function makeXlsx(d,s,{text=literal}={}){
 const p=packageParts("xl/workbook.xml","application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml",true),base=rowsOf(d,s,text),details=detailRows(d).map(([k,v])=>[text(k),v]),rows=[...base,...details];
 p["xl/workbook.xml"]='<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="'+xml(text("Document sheet")==="Document sheet"?"Document":text("Document sheet"))+'" sheetId="1" r:id="rId1"/></sheets></workbook>';
 p["xl/_rels/workbook.xml.rels"]='<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>';
 const data=rows.map((r,i)=>rowHeight(i+1,i===0?26:i===6?30:i>=base.length?48:18)+r.map((v,j)=>{
  const ref=String.fromCharCode(65+j)+(i+1),numeric=i>=7&&i<base.length-1&&j>0&&/^\d+(?:\.\d+)?$/.test(v)&&v.replace(".","").replace(/^0+|0+$/g,"").length<=15;
  const total=r[0]==="Total",style=i===0?2:i===6?1:total?(j===4?6:7):numeric?(j===4?5:0):i>=base.length&&j===1?8:0;
  const c='<c r="'+ref+'"'+styleAttr(style);
  return numeric?c+'><v>'+xml(v)+'</v></c>':c+' t="inlineStr"><is><t xml:space="preserve">'+xml(v)+'</t></is></c>';
 }).join("")+'</row>').join("");
 p["xl/worksheets/sheet1.xml"]='<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><cols><col min="1" max="1" width="42" customWidth="1"/><col min="2" max="5" width="18" customWidth="1"/></cols><sheetData>'+data+'</sheetData>'+detailMerge(base.length+1,details,"E")+'</worksheet>';
 workbookStyles(p,d.currency);workbookPrintFit(p);workbookLogo(p,d.logo);return zip(p);
}
// Spreadsheet formula range deliberately keeps integer products below Excel's 15-digit limit.
// The exact browser engine and unrestricted value snapshot remain available outside this range.
const FORMULA_MINOR_LIMIT=9000000n, FORMULA_PRODUCT_LIMIT=900000000000000n;
function scaledInput(value,places,maximum){
 if(typeof value!=="string"||!/^(?:\d+\.?\d{0,6}|\.\d{1,6})$/.test(value)||value.length>25)throw Error("Invalid formula input");
 const [whole,frac=""]=value.split(".");
 if(frac.slice(places).replace(/0/g,""))throw Error("Formula input precision exceeded");
 const n=BigInt(whole||"0")*10n**BigInt(places)+BigInt(frac.slice(0,places).padEnd(places,"0"));
 if(n>maximum)throw Error("Formula input range exceeded");return n;
}
function roundRatio(n,d){return n/d+(2n*(n%d)>=d?1n:0n)}
function formulaPlan(d){
 if(!["USD","EUR","GBP","CAD","AUD","JPY","KWD"].includes(d.currency)||typeof d.inclusive!=="boolean"||!Array.isArray(d.lines)||!d.lines.length||d.lines.length>1000)throw Error("Unsupported formula document");
 const dp=d.currency==="JPY"?0:d.currency==="KWD"?3:2,unit=10n**BigInt(dp),money=v=>roundRatio(scaledInput(v,6,9000000000000n),1000000n/unit),rate=v=>scaledInput(v,6,100000000n);
 const stable=d.allocationMode==="stable-line-id-v1";
 const ids=d.lines.map(l=>l.id);if(stable&&(ids.some(id=>typeof id!=="string"||!/^[-_0-9A-Za-z]{1,100}$/.test(id))||new Set(ids).size!==ids.length))throw Error("Invalid stable line ids.");
 const priorities=new Map(stable?[...ids].sort().map((id,i)=>[id,i+1]):[]);
 const lines=d.lines.map((l,i)=>{
  if((!stable&&l.id!==undefined)||l.discountPercent!==undefined||l.lineDiscount!==undefined&&l.lineDiscount!=="0")throw Error("Custom line IDs and line discounts are not supported by this editable workbook");
  const product=scaledInput(l.quantity,4,100000000000n)*scaledInput(l.price,4,100000000000n);
  if(product>FORMULA_PRODUCT_LIMIT)throw Error("Quantity / price product exceeds formula range");
  return {product,gross:roundRatio(product,100000000n/unit),rate:rate(l.taxRate),priority:stable?priorities.get(l.id):i+1};
 });
 const subtotal=lines.reduce((a,l)=>a+l.gross,0n),discount=money(d.discount),shipping=money(d.shipping),shippingRate=rate(d.shippingRate);
 if(subtotal+shipping>FORMULA_MINOR_LIMIT||discount>subtotal)throw Error("Editable workbook amount exceeds safe range or discount exceeds subtotal");
 const taxFor=(base,r)=>roundRatio(base*r,100000000n+(d.inclusive?r:0n));
 for(const l of lines){l.floor=subtotal?discount*l.gross/subtotal:0n;l.remainder=subtotal?discount*l.gross%subtotal:0n}
 const left=discount-lines.reduce((a,l)=>a+l.floor,0n);
 const rank=lines.map((l,i)=>({i,r:l.remainder})).sort((a,b)=>a.r===b.r?lines[a.i].priority-lines[b.i].priority:a.r>b.r?-1:1);
 rank.forEach(({i},j)=>{const l=lines[i];l.rank=BigInt(j+1);l.allocation=l.floor+(l.rank<=left?1n:0n);l.net=l.gross-l.allocation;l.tax=taxFor(l.net,l.rate)});
 const shipTax=taxFor(shipping,shippingRate),tax=lines.reduce((a,l)=>a+l.tax,shipTax),net=subtotal-discount,total=net+shipping+(d.inclusive?0n:tax);
 return {dp,unit,lines,subtotal,discount,shipping,shipTax,tax,net,total,stable};
}
function formulaCompatible(d){try{formulaPlan(d);return true}catch{return false}}

// XLSX 1900-system civil dates: take an exact UTC day and skip serial 60,
 // which Excel reserves for the nonexistent 1900-02-29.
function excelBusinessDate(value){
 if(typeof value!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(value)||value<"1900-01-01")throw Error("The editable workbook needs dates from 1900 onward. Use Excel snapshot.");
 const d=new Date(value+"T00:00:00Z");
 if(!Number.isFinite(d.getTime())||d.toISOString().slice(0,10)!==value)throw Error("Invalid workbook date. Use Excel snapshot.");
 return (d.getTime()-Date.UTC(1899,11,31))/86400000+(value>="1900-03-01"?1:0);
}
function makeFormulaXlsx(d,s,{landscaping=null,text=literal,instructions=null}={}){
 const details=landscaping?landscaping.details:!d.number&&!d.business&&!d.customer?detailFields.map(([key,label])=>[label,d[key]??""]):detailRows(d);
 const plan=formulaPlan(d),{dp,unit,lines}=plan,U=String(unit),last=7+d.lines.length,sub=last+1,disc=sub+1,ship=disc+1,shipTax=ship+1,tax=shipTax+1,total=tax+1;
 const cash=v=>{const n=String(v).padStart(dp+1,"0");return dp?n.slice(0,-dp)+"."+n.slice(-dp):n};
 // Never emit a cached result that disagrees with the browser's exact snapshot.
 if(s.gross.length!==lines.length||lines.some((l,i)=>Number(s.gross[i])!==Number(cash(l.gross)))||
 [ "subtotal","tax","total"].some(k=>Number(s[k])!==Number(cash(plan[k])))||
 s.discount_allocations&&lines.some((l,i)=>Number(s.discount_allocations[i])!==Number(cash(l.allocation))))throw Error("Formula cache differs from exact calculation");
 const p=packageParts("xl/workbook.xml","application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml",true);
 p["xl/workbook.xml"]='<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="'+xml(text("Editable document"))+'" sheetId="1" r:id="rId1"/></sheets><definedNames><definedName name="_xlnm.Print_Area" localSheetId="0">&apos;'+xml(text("Editable document").replace(/'/g,"''"))+'&apos;!$A$1:$H$'+(total+details.length+1)+'</definedName></definedNames><calcPr calcMode="auto" fullCalcOnLoad="1"/></workbook>';
 p["xl/_rels/workbook.xml.rels"]='<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>';
 const str=v=>({t:"s",v}),num=v=>({t:"n",v}),f=(v,cache)=>({t:"f",v,cache});
 const dateCell=v=>landscaping?{t:"date",v:excelBusinessDate(v)}:str(v);
 const sum=c=>"SUM("+c+"8:"+c+last+")";
 const rounded=(n,den)=>"QUOTIENT("+n+","+den+")+IF(2*MOD("+n+","+den+")>="+den+",1,0)";
 const valid=(cell,places,max)=>"AND(ISNUMBER("+cell+"),"+cell+">=0,"+cell+"<="+max+",ROUND("+cell+","+places+")="+cell+")";
 const scaled=(cell,n)=>"ROUND("+cell+"*"+n+",0)";
 const money=cell=>rounded(scaled(cell,1000000),String(1000000n/unit));
 const taxFormula=(base,cell)=>{const rt=scaled(cell,1000000),den=d.inclusive?"(100000000+"+rt+")":"100000000";return "IF("+valid(cell,6,100)+",("+rounded(base+"*"+rt,den)+")/"+U+",NA())"};
 const range="$I$"+sub,discount="$I$"+disc,priorities="$N$8:$N$"+last;
 const tieRank=n=>{const k="K"+n,p="N"+n;const rs="$K$8:$K$"+last;return plan.stable?'IF(AND(ISNUMBER('+p+'),INT('+p+')='+p+','+p+'>=1,'+p+'<='+lines.length+',COUNTIF('+priorities+','+p+')=1),COUNTIF('+rs+',">"&'+k+')+COUNTIFS('+rs+','+k+','+priorities+',"<"&'+p+')+1,NA())':'COUNTIF($K$8:$K$'+last+',">"&K'+n+')+COUNTIF($K$8:K'+n+',K'+n+')';};
 const rows=[
 [str(landscaping?landscaping.title:d.kind.toUpperCase()),str(d.number)],[str("From"),str(d.business)],[str("To"),str(d.customer)],[str(landscaping?"Issue date":"Issued"),dateCell(d.issueDate)],[str(d.kind==="invoice"?(landscaping?"Due date":"Due"):"Valid until"),dateCell(d.dueDate)],[str("Currency"),str(d.currency)],
 [str("Description"),str("Quantity"),str("Unit price"),str("Tax %"),str("Gross"),str("Allocated discount"),str("Net"),str(d.inclusive?"Tax included":"Tax"),str("Gross minor"),str("Floor"),str("Remainder"),str("Rank"),str("Scaled product"),...(plan.stable?[str("Stable line priority")]:[])],
 ...d.lines.map((l,i)=>{const n=8+i,v=lines[i],prod=scaled("B"+n,10000)+"*"+scaled("C"+n,10000);
 return [str(l.description),num(l.quantity),num(l.price),num(l.taxRate),f("I"+n+"/"+U,cash(v.gross)),
 f("(J"+n+"+IF(L"+n+"<="+discount+"-SUM($J$8:$J$"+last+"),1,0))/"+U,cash(v.allocation)),
 f("ROUND(E"+n+"-F"+n+","+dp+")",cash(v.net)),
 f(taxFormula("ROUND(G"+n+"*"+U+",0)","D"+n),cash(v.tax)),
 f("IF(M"+n+"<=900000000000000,"+rounded("M"+n,String(100000000n/unit))+",NA())",String(v.gross)),
 f("IF("+range+"=0,0,QUOTIENT("+discount+"*I"+n+","+range+"))",String(v.floor)),
 f("IF("+range+"=0,0,MOD("+discount+"*I"+n+","+range+"))",String(v.remainder)),
 f(tieRank(n),String(v.rank)),
 f("IF(AND("+valid("B"+n,4,10000000)+","+valid("C"+n,4,10000000)+(landscaping?",B"+n+">0":"")+"),"+prod+",NA())",String(v.product)),...(plan.stable?[num(v.priority)]:[])];}),
 [str("Subtotal"),null,null,null,f(range+"/"+U,cash(plan.subtotal)),null,null,null,f("IF("+sum("I")+"+I"+ship+"<=9000000,"+sum("I")+",NA())",String(plan.subtotal))],
 [str("Document discount input"),num(d.discount),null,null,null,f(discount+"/"+U,cash(plan.discount)),null,null,f("IF("+valid("B"+disc,6,9000000)+",IF("+money("B"+disc)+"<="+range+","+money("B"+disc)+",NA()),NA())",String(plan.discount))],
 [str(landscaping?"Shipping not used":"Shipping input"),...(landscaping?[f("0","0"),null,f("0","0"),null,null,null,null,f("0","0")]:[num(d.shipping),null,num(d.shippingRate),null,null,null,null,f("IF("+valid("B"+ship,6,9000000)+","+money("B"+ship)+",NA())",String(plan.shipping))])],
 [str(landscaping?"Shipping (not applicable)":"Shipping rounded"),null,null,null,f("I"+ship+"/"+U,cash(plan.shipping)),null,null,f(taxFormula("I"+ship,"D"+ship),cash(plan.shipTax))],
 [str("Total tax"),null,null,null,null,null,null,f("ROUND("+sum("H")+"+H"+shipTax+","+dp+")",cash(plan.tax))],
 [str("Total"),null,null,null,null,null,f("ROUND("+sum("G")+"+E"+shipTax+(d.inclusive?"":"+H"+tax)+","+dp+")",cash(plan.total))],
 ...details.map(r=>r.map(str)),
 [str("Notes"),str(d.notes)],
 [str(landscaping?"Edit quantity, unit price, tax or document discount for existing rows. Do not edit shipping or insert rows. Keep Excel snapshot for the original record.":plan.stable?"Edit quantity, price, tax, document discount and shipping. Ties follow the original line identity. Do not sort, reorder, or insert spreadsheet rows.":"Edit quantity, price, tax, document discount and shipping. Allocation uses largest remainder; ties go to the first row.")],
 [str("Workbook limits: 4 decimal places for quantity and price; 6 for tax and adjustments. Subtotal plus shipping <= "+cash(FORMULA_MINOR_LIMIT)+". Some quantity/price combinations have a lower product limit. Use snapshot for larger or more precise inputs. A #N/A error means an input is outside the supported range.")],
 [str("Excel and Sheets use spreadsheet arithmetic. Verify recalculated totals before issuing. Do not edit formula cells or insert/delete rows.")]];
 // Translate only schema-owned labels, never user text, formula expressions or cached values.
 if(text!==literal){
  for(let i=0;i<rows.length;i++){
   const labels=i===6?rows[i]:i<6||i>=last?[rows[i][0]]:[];
   for(const cell of labels)if(cell?.t==="s")cell.v=text(cell.v);
  }
 }
 if(instructions){const lines=instructions(cash(FORMULA_MINOR_LIMIT),plan.stable);for(let j=0;j<3;j++)rows[rows.length-3+j][0].v=lines[j]}
 const data=rows.map((r,i)=>{
  const n=i+1,isDetail=n>total&&n<=total+details.length,isNote=n===total+details.length+1,isInstruction=n>total+details.length+1;
  return rowHeight(n,n===1?26:n===7?32:isInstruction?34:isDetail?30:isNote?42:18)+r.map((v,j)=>{
   if(!v)return "";const ref=String.fromCharCode(65+j)+n;
   const style=v.t==="date"?9:n===1?2:n===7?1:n===total?(j===6?6:7):(isDetail||isNote)&&j===1?3:isInstruction?8:v.t==="f"&&j>=4&&j<=7?5:v.t==="n"&&j<4?4:((n>=8&&n<=last&&j===0)||(n>=2&&n<=6&&j===1))?3:0;
   const cell='<c r="'+ref+'"'+styleAttr(style);
   if(v.t==="f")return cell+'><f>'+xml(v.v)+'</f><v>'+xml(v.cache)+'</v></c>';
   if(v.t==="date")return cell+'><v>'+v.v+'</v></c>';
   if(v.t==="n")return cell+'><v>'+xml(String(v.v).replace(/^\./,'0.').replace(/\.$/,'').replace(/^0+(?=\d)/,''))+'</v></c>';
   return cell+' t="inlineStr"><is><t xml:space="preserve">'+xml(v.v)+'</t></is></c>';
  }).join("")+'</row>';
 }).join("");
 p["xl/worksheets/sheet1.xml"]='<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><cols><col min="1" max="1" width="38" customWidth="1"/><col min="2" max="8" width="18" customWidth="1"/><col min="9" max="'+(plan.stable?14:13)+'" width="18" hidden="1" customWidth="1"/></cols><sheetData>'+data+'</sheetData>'+'<mergeCells count="'+(details.length+4)+'">'+details.map((_,i)=>'<mergeCell ref="B'+(total+1+i)+':H'+(total+1+i)+'"/>').join("")+'<mergeCell ref="B'+(total+details.length+1)+':H'+(total+details.length+1)+'"/>'+[2,3,4].map(offset=>'<mergeCell ref="A'+(total+details.length+offset)+':H'+(total+details.length+offset)+'"/>').join("")+'</mergeCells>'+'<pageMargins left="0.3" right="0.3" top="0.5" bottom="0.5" header="0.2" footer="0.2"/></worksheet>';
 workbookStyles(p,d.currency,!!landscaping);
 workbookPrintFit(p);workbookLogo(p,d.logo);return zip(p);
}
export {wordLogo,workbookLogo,workbookPrintFit,utf8,xml,crc32,zip,makeDocx,makeXlsx,formulaCompatible,makeFormulaXlsx};

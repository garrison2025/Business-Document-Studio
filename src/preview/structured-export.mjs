import {zip,xml,wordLogo,workbookLogo} from "./exports.mjs";
function normalizeDocument(data){
 const head=data.head||data.rows,items=data.head?data.rows.filter(r=>r.length===5):data.items,totals=data.head?data.rows.filter(r=>r.length===2):(data.totals||[]);
 if(!Array.isArray(head)||!Array.isArray(items)||!Array.isArray(totals)||!head.length)throw Error("Invalid document data");
 return {head,items,totals,notes:data.notes||"",notice:data.notice||""};
}
function packageParts(main,type,extra=""){return {"[Content_Types].xml":'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/'+main+'" ContentType="'+type+'"/>'+extra+'</Types>',"_rels/.rels":'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="'+main+'"/></Relationships>'}}
function structuredDocx(data,style={}){
 const ink=/^[0-9A-F]{6}$/.test(style.ink||"")?style.ink:"182438",fill=/^[0-9A-F]{6}$/.test(style.fill||"")?style.fill:"E7F4F0",align=["left","center","right"].includes(style.align)?style.align:"left",spacing=style.density==="compact"?60:style.density==="airy"?180:100;
 const d=normalizeDocument(data),p=packageParts("word/document.xml","application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml");
 const para=(v,bold=false,size=22)=>String(v??"").split(/\r?\n/).map(t=>'<w:p><w:pPr><w:spacing w:after="'+spacing+'"/>'+(size===36?'<w:jc w:val="'+align+'"/>':'')+'</w:pPr><w:r><w:rPr>'+(bold?'<w:b/>':'')+'<w:color w:val="'+(size===36?ink:"182438")+'"/><w:sz w:val="'+size+'"/></w:rPr><w:t xml:space="preserve">'+xml(t)+'</w:t></w:r></w:p>').join("");
 let body=wordLogo(p,data.logo)+para(d.head[0][1],true,36)+d.head.slice(1).map(r=>para(r.join(": "))).join("");
 if(d.items.length){const n=d.items[0].length,widths=[Math.floor(10440*.36),...Array(n-1).fill(Math.floor(10440*.64/(n-1)))];
  if(data.head&&d.head[0][1]==="DELIVERY NOTE"&&d.items[0].join("|")==="Description|Ordered|Previously dispatched|This dispatch|Remaining"){
   // Keep large exact quantities readable on paper without truncating or rounding their text.
   for(let i=1;i<n;i++)if(d.items.slice(1).some(r=>String(r[i]).length>14&&/^\d+(?:\.\d+)?$/.test(String(r[i])))){widths[i]+=420;widths[0]-=420;}
  }
  body+='<w:tbl><w:tblPr><w:tblW w:w="10440" w:type="dxa"/><w:tblBorders><w:bottom w:val="single" w:sz="4"/><w:insideH w:val="single" w:sz="4" w:color="D9E1EA"/></w:tblBorders></w:tblPr><w:tblGrid>'+widths.map(w=>'<w:gridCol w:w="'+w+'"/>').join("")+'</w:tblGrid>'+d.items.map((r,i)=>'<w:tr>'+(i===0?'<w:trPr><w:tblHeader/></w:trPr>':'')+r.map((v,j)=>'<w:tc><w:tcPr><w:tcW w:w="'+widths[j]+'" w:type="dxa"/>'+(i===0?'<w:shd w:val="clear" w:fill="'+fill+'"/>':'')+'</w:tcPr>'+para(v,i===0,20)+'</w:tc>').join("")+'</w:tr>').join("")+'</w:tbl>';}
 body+=d.totals.map(r=>para(r.join(": "),r[0]==="Total")).join("")+para((style.notesLabel??"Notes")+": "+d.notes)+para(d.notice);
 p["word/document.xml"]='<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>'+body+'<w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="900" w:right="900" w:bottom="900" w:left="900" w:header="720" w:footer="720" w:gutter="0"/></w:sectPr></w:body></w:document>';return zip(p);
}
function structuredXlsx(data){
 const d=normalizeDocument(data),p=packageParts("xl/workbook.xml","application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml",'<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>');
 p["xl/workbook.xml"]='<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Document" sheetId="1" r:id="rId1"/></sheets></workbook>';
 p["xl/_rels/workbook.xml.rels"]='<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>';
 const numHeaders=new Set(["Qty","Quantity","Unit price","Tax %","Gross","Ordered","Previously dispatched","This dispatch","Remaining"]);
 const report=["Statement of account","Customer statement","Accounts receivable aging report"].includes(d.head[0]?.[1]);
 const rows=[...d.head.map((r,i)=>({r,numeric:report&&i>=4?[false,true]:[]})),...d.items.map((r,i)=>({r,numeric:i>0?d.items[0].map(h=>numHeaders.has(h)||report&&/^(Change|Balance|Days late|Open [A-Z]{3})$/.test(h)):[]})),...d.totals.map(r=>({r})),{r:["Notes",d.notes]},{r:["Notice",d.notice]}];
 const sheet=rows.map(({r,numeric},i)=>'<row r="'+(i+1)+'">'+r.map((value,j)=>{const ref=String.fromCharCode(65+j)+(i+1),v=String(value??"");const n=numeric?.[j]&&/^-?\d+(?:\.\d+)?$/.test(v)&&v.replace(".","").replace(/^0+/,"").length<=15;return n?'<c r="'+ref+'"><v>'+xml(v)+'</v></c>':'<c r="'+ref+'" t="inlineStr"><is><t xml:space="preserve">'+xml(v)+'</t></is></c>'}).join("")+'</row>').join("");
 p["xl/worksheets/sheet1.xml"]='<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><cols><col min="1" max="1" width="42" customWidth="1"/><col min="2" max="6" width="22" customWidth="1"/></cols><sheetData>'+sheet+'</sheetData><pageMargins left="0.3" right="0.3" top="0.5" bottom="0.5" header="0.2" footer="0.2"/><pageSetup paperSize="1" orientation="landscape" fitToWidth="1" fitToHeight="0"/></worksheet>';workbookLogo(p,data.logo);return zip(p);
}
function downloadStructured(data,number,format){if(!["docx","xlsx"].includes(format))throw Error("Invalid export format");const bytes=format==="docx"?structuredDocx(data):structuredXlsx(data),type=format==="docx"?"application/vnd.openxmlformats-officedocument.wordprocessingml.document":"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";const url=URL.createObjectURL(new Blob([bytes],{type})),a=document.createElement("a");a.href=url;a.download=(number.replace(/[^A-Za-z0-9_-]/g,"_").slice(0,64)||"document")+"."+format;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1500)}
export {normalizeDocument,structuredDocx,structuredXlsx,downloadStructured};

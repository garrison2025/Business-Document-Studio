import {choose,receiptView,labels,locale} from './receipt.mjs';
import {xml,zip} from '../../src/preview/exports.mjs';
import {safePdfText,escapePdfText,installPdfFonts} from '../../src/preview/pdf-fonts.mjs';
const M='application/vnd.openxmlformats-officedocument.',ns='http://schemas.openxmlformats.org',pr=ns+'/package/2006/relationships',rel=ns+'/officeDocument/2006/relationships',sp=ns+'/spreadsheetml/2006/main';
function parts(file,type,more=''){return {'[Content_Types].xml':'<Types xmlns="'+ns+'/package/2006/content-types"><Default Extension="rels" ContentType="'+M+'package.relationships+xml"/><Override PartName="/'+file+'" ContentType="'+M+type+'"/>'+more+'</Types>','_rels/.rels':'<Relationships xmlns="'+pr+'"><Relationship Id="rId1" Type="'+rel+'/officeDocument" Target="'+file+'"/></Relationships>'};}
const note=l=>choose(l,labels.notes);
export const docx=(raw,l,paper='letter')=>docxView(receiptView(raw,l),l,paper);
export function docxView(a,l,paper='letter'){
 const f='word/document.xml',p=parts(f,'wordprocessingml.document.main+xml'),dims=paper==='a4'?['11906','16838']:['12240','15840'];
 const line=(s,b=false)=>String(s).split(/\r?\n/).map(v=>'<w:p><w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial"/><w:lang w:val="'+locale(l)+'"/>'+(b?'<w:b/><w:sz w:val="30"/>':'<w:sz w:val="22"/>')+'</w:rPr><w:t xml:space="preserve">'+xml(v)+'</w:t></w:r></w:p>').join('');
 p[f]='<w:document xmlns:w="'+ns+'/wordprocessingml/2006/main"><w:body>'+line(a.rows[0][1],true)+a.rows.slice(1).map(([k,v])=>line(k+': '+v,k===choose(l,labels.amount))).join('')+(a.notes?line(note(l)+': '+a.notes):'')+line(a.notice)+'<w:sectPr><w:pgSz w:w="'+dims[0]+'" w:h="'+dims[1]+'"/><w:pgMar w:top="800" w:right="800" w:bottom="800" w:left="800" w:header="420" w:footer="420" w:gutter="0"/></w:sectPr></w:body></w:document>';return zip(p);
}
export const xlsx=(raw,l,paper='letter')=>xlsxView(receiptView(raw,l),l,paper);
export function xlsxView(a,l,paper='letter'){const f='xl/workbook.xml',p=parts(f,'spreadsheetml.sheet.main+xml','<Override PartName="/xl/worksheets/sheet1.xml" ContentType="'+M+'spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="'+M+'spreadsheetml.styles+xml"/>'),name=choose(l,['Payment receipt','Recibo de pago']);
 const rows=[...a.rows,[note(l),a.notes],[a.notice]],title=rows.shift();
 p[f]='<workbook xmlns="'+sp+'" xmlns:r="'+rel+'"><sheets><sheet name="'+name+'" sheetId="1" r:id="rId1"/></sheets><definedNames><definedName name="_xlnm.Print_Area" localSheetId="0">&apos;'+name+'&apos;!$A$1:$B$'+(rows.length+1)+'</definedName></definedNames></workbook>';
 p['xl/_rels/workbook.xml.rels']='<Relationships xmlns="'+pr+'"><Relationship Id="rId1" Type="'+rel+'/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="'+rel+'/styles" Target="styles.xml"/></Relationships>';
 const fmt=a.currency==='JPY'?'#,##0':a.currency==='KWD'?'#,##0.000':'#,##0.00';
 p['xl/styles.xml']='<styleSheet xmlns="'+sp+'"><numFmts count="1"><numFmt numFmtId="164" formatCode="'+fmt+'"/></numFmts><fonts count="1"><font><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="3"><xf xfId="0"/><xf xfId="0" applyAlignment="1"><alignment wrapText="1" vertical="top"/></xf><xf xfId="0" numFmtId="164" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
 const s=(cell,v)=>'<c r="'+cell+'" t="inlineStr" s="1"><is><t xml:space="preserve">'+xml(v)+'</t></is></c>';
 p['xl/worksheets/sheet1.xml']='<worksheet xmlns="'+sp+'"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><cols><col min="1" max="1" width="32" customWidth="1"/><col min="2" max="2" width="65" customWidth="1"/></cols><sheetData><row r="1">'+s('A1',title[1])+'</row>'+rows.map(([k,v],i)=>{const n=i+2,h=Math.min(390,Math.max(22,Math.ceil(String(v??k).length/(typeof v==='string'?45:23))*15+8));return '<row r="'+n+'" ht="'+h+'" customHeight="1">'+s('A'+n,k)+(k===choose(l,labels.amount)?'<c r="B'+n+'" s="2"><v>'+xml(a.amount)+'</v></c>':v===undefined?'':s('B'+n,v))+'</row>'}).join('')+'</sheetData><pageMargins left="0.35" right="0.35" top="0.45" bottom="0.45" header="0.2" footer="0.2"/><pageSetup paperSize="'+(paper==='a4'?9:1)+'" fitToWidth="1" fitToHeight="0"/></worksheet>';return zip(p);
}
export const pdf=(raw,l,paper='letter')=>pdfView(receiptView(raw,l),l,paper);
export function pdfView(a,l,paper='letter'){
 const [W,H]=paper==='a4'?[595,842]:[612,792],p=[],max=Math.floor((W-84)/6.6);let buf,y;
 function line(x,size=11,b=false){buf.push('BT /F'+(b?'2':'1')+' '+size+' Tf 1 0 0 1 42 '+y+' Tm ('+escapePdfText(x)+') Tj ET');y-=size+6;}
 function page(){buf=[];p.push(buf);y=H-44;line(a.rows[0][1],17,true);line(choose(l,['Page','Página'])+' '+p.length,9);}
 function wrap(s,b=false){for(let x of safePdfText(s).split('\n'))do{if(y<48)page();let n=x.length>max?x.lastIndexOf(' ',max):x.length;if(n<1)n=Math.min(max,x.length);line(x.slice(0,n),11,b);x=x.slice(n).trimStart();}while(x);}
 page();for(const [k,v] of a.rows.slice(1))wrap(k+': '+v,k===choose(l,labels.amount));if(a.notes)wrap(note(l)+': '+a.notes);wrap(a.notice);
 const objs=[null,'<< /Type /Catalog /Pages 2 0 R /Lang ('+locale(l)+') >>',null,'',''],kids=[];
 for(const x of p){const n=objs.length,t=x.join('\n');kids.push(n+' 0 R');objs.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 '+W+' '+H+'] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents '+(n+1)+' 0 R >>','<< /Length '+t.length+' >>\nstream\n'+t+'\nendstream');}
 objs[2]='<< /Type /Pages /Count '+p.length+' /Kids ['+kids.join(' ')+'] >>';installPdfFonts(objs);let out='%PDF-1.4\n',off=[0];for(let i=1;i<objs.length;i++){off.push(out.length);out+=i+' 0 obj\n'+objs[i]+'\nendobj\n';}const xr=out.length;out+='xref\n0 '+objs.length+'\n0000000000 65535 f \n'+off.slice(1).map(v=>String(v).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size '+objs.length+' /Root 1 0 R >>\nstartxref\n'+xr+'\n%%EOF\n';return Uint8Array.from(out,x=>x.charCodeAt(0));}

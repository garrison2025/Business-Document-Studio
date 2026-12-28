import {safePdfText,escapePdfText,installPdfFonts} from "./pdf-fonts.mjs";
export function reportPdf({rows,items=[],notice=""}){
 const pages=[];
 let ops,y;
 function text(s,x,size=10,bold=false){
  ops.push("BT /"+(bold?"F2":"F1")+" "+size+" Tf "+x+" "+y+" Td ("+escapePdfText(s)+") Tj ET");
 }
 function start(){
  ops=["0.10 0.23 0.28 rg"];y=736;
  text(rows[0][1],42,17,true);text("Page "+(pages.length+1),493);
  y-=30;pages.push(ops);
 }
 function line(cells,widths,bold=false){
  const cols=cells.map((v,i)=>safePdfText(v).split("\n").flatMap(s=>s.match(new RegExp(".{1,"+widths[i]+"}","gu"))||[""]));
  for(let k=0;k<Math.max(...cols.map(c=>c.length));k++){
   if(y<50)start();
   let x=42;
   cols.forEach((c,i)=>{text(c[k]||"",x,9,bold);x+=6*(widths[i]+1)});
   y-=13;
  }
  y-=4;
 }
 start();
 for(const pair of rows.slice(1))line(pair,[24,60],pair[0].includes("balance"));
 y-=10;
 for(const row of items)line(row,[18,17,18,14,15],row[1]==="Invoice #");
 line([notice],[86]);
 const streams=pages.map(p=>p.join("\n"));
 const objs=[null,"<< /Type /Catalog /Pages 2 0 R >>",null,"<< /Type /Font /Subtype /Type1 /BaseFont /Courier /Encoding /WinAnsiEncoding >>","<< /Type /Font /Subtype /Type1 /BaseFont /Courier-Bold /Encoding /WinAnsiEncoding >>"],refs=[];
 for(const stream of streams){const id=objs.length;refs.push(id+" 0 R");objs.push("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 "+612+" "+792+"] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents "+(id+1)+" 0 R >>","<< /Length "+stream.length+" >>\nstream\n"+stream+"\nendstream")}
 objs[2]="<< /Type /Pages /Count "+pages.length+" /Kids ["+refs.join(" ")+"] >>";installPdfFonts(objs);
 let out="%PDF-1.4\n%\xE2\xE3\xCF\xD3\n",offsets=[0];for(let i=1;i<objs.length;i++){offsets.push(out.length);out+=i+" 0 obj\n"+objs[i]+"\nendobj\n"}
 const xref=out.length;out+="xref\n0 "+objs.length+"\n0000000000 65535 f \n";for(let i=1;i<objs.length;i++)out+=String(offsets[i]).padStart(10,"0")+" 00000 n \n";
 out+="trailer\n<< /Size "+objs.length+" /Root 1 0 R >>\nstartxref\n"+xref+"\n%%EOF\n";return Uint8Array.from(out,c=>c.charCodeAt(0));
}

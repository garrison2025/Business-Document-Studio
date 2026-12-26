import {safePdfText,escapePdfText,installPdfFonts} from "./pdf-fonts.mjs";
// Printable, unfilled structured document. Manual totals. No form actions or private data.
function makeStructuredBlankPdf(data,{paper="letter",compactFields=false,compactFieldGap=7,towingForm=false,language="en-US",caption="BLANK PRINTABLE TEMPLATE - MANUAL AMOUNTS",footer="Blank template only. Complete and verify before issuing. No transaction is recorded."}={}){
 if(!["letter","a4"].includes(paper)||!Array.isArray(data?.rows)||!data.rows.length||!Array.isArray(data.items)||!Array.isArray(data.totals))throw Error("Invalid blank document");
 if(data.rows.slice(1).some(r=>r[1]!=="")||data.items.slice(1).some(r=>r.some(v=>v!==""))||data.totals.some(r=>r[1]!==""))throw Error("Only unfilled templates are allowed");
 const [W,H]=paper==="letter"?[612,792]:[595,842],M=40,C=W-2*M,ops=[],pages=[];
 const rnd=x=>Math.round(x*100)/100, safe=safePdfText;
 const wrap=(v,n)=>safe(v).split("\n").flatMap(line=>{const out=[];while(line.length>n){let k=line.lastIndexOf(" ",n);if(k<=0)k=n;out.push(line.slice(0,k));line=line.slice(k+(line[k]===" "?1:0))}out.push(line);return out});
 const txt=(v,x,y,size=10,bold=false)=>{if(safe(v).length*size*.6>W-M-x+.05)throw Error("PDF label exceeds page");ops.push("0.12 0.17 0.23 rg BT /"+(bold?"F2":"F1")+" "+size+" Tf 1 0 0 1 "+rnd(x)+" "+rnd(y)+" Tm ("+escapePdfText(safe(v))+") Tj ET")};
 const rect=(x,y,w,h)=>ops.push("0.67 0.72 0.78 RG 0.6 w "+[x,y,w,h].map(rnd).join(" ")+" re S");
 let y=H-M;
 const title=data.rows[0][1];
 function start(){for(const s of wrap(title,Math.floor(C/(16*.6)))){txt(s,M,y,16,true);y-=21}txt(caption,M,y,9,true);y-=22}
 function finish(){txt((language==="es-US"?"Página ":"Page ")+(pages.length+1),M,22,9);pages.push(ops.splice(0).join("\n"));y=H-M}
 function ensure(h){if(y-h<55){finish();start()}}
 start();
 if(compactFields){
  const fields=data.rows.slice(1),gap=towingForm?16:12,columns=fields.length>18?3:2,col=(C-gap*(columns-1))/columns;
  if(columns===3)compactFieldGap=3;
  for(let i=0;i<fields.length;i+=columns){
   const pair=fields.slice(i,i+columns).map(([label])=>wrap(label,Math.floor(col/(10*.6))));
   const labelHeight=Math.max(...pair.map(lines=>lines.length))*13;
   ensure(labelHeight+22+compactFieldGap);
   for(const [j,lines] of pair.entries()){
    const x=M+j*(col+gap);
    lines.forEach((line,k)=>txt(line,x,y-k*13));
    // Extend the writing area downward inside the existing row pitch.
    const height=towingForm?20:18;
    rect(x,y-labelHeight+3-height,col,height);
   }
   y-=labelHeight+20+compactFieldGap;
  }
 } else for(const [label] of data.rows.slice(1)){
  const labels=wrap(label,Math.floor(C/(10*.6)));ensure(labels.length*13+29);for(const l of labels){txt(l,M,y);y-=13}rect(M,y-20,C,20);y-=27;
 }
 if(data.items.length){
  const n=data.items[0].length;if(n<2||n>8||data.items.some(r=>r.length!==n))throw Error("Invalid table shape");
  const widths=[C*.30,...Array(n-1).fill(C*.70/(n-1))];
  const labels=data.items[0].map((h,i)=>wrap(h,Math.max(1,Math.floor((widths[i]-8)/(8*.6)))));
  const headH=Math.max(...labels.map(x=>x.length))*10+10;
  const head=()=>{let x=M;for(let i=0;i<n;i++){rect(x,y-headH,widths[i],headH);labels[i].forEach((v,j)=>txt(v,x+4,y-10-j*10,8,true));x+=widths[i]}y-=headH};
  const rowHeight=data.rows.length>18?24:28;
  ensure(headH+rowHeight);head();
  for(const row of data.items.slice(1)){if(y-rowHeight<55){finish();start();head()}let x=M;for(const w of widths){rect(x,y-rowHeight,w,rowHeight);x+=w}y-=rowHeight}
  y-=12;
 }
 const summaryHeight=data.totals.reduce((sum,[label])=>sum+Math.max(23,wrap(label,Math.floor((C-160)/6)).length*13+6),0);
 ensure(summaryHeight);
 for(const [label] of data.totals){const labels=wrap(label,Math.floor((C-160)/6));const h=Math.max(23,labels.length*13+6);ensure(h);labels.forEach((v,i)=>txt(v,M,y-13-i*13,10,label==="Total"));rect(W-M-150,y-h+2,150,h-4);y-=h}
 if(data.totals.length)y-=6;
 ensure(82);txt(language==="es-US"?"Notas y condiciones":"Notes / terms",M,y,10,true);rect(M,y-61,C,46);y-=71;
 for(const v of wrap(footer,Math.floor(C/(9*.6)))){ensure(14);txt(v,M,y,9);y-=14}
 finish();
 const objs=[null,"<< /Type /Catalog /Pages 2 0 R >>",null,"<< /Type /Font /Subtype /Type1 /BaseFont /Courier /Encoding /WinAnsiEncoding >>","<< /Type /Font /Subtype /Type1 /BaseFont /Courier-Bold /Encoding /WinAnsiEncoding >>"],refs=[];
 for(const stream of pages){const id=objs.length;refs.push(id+" 0 R");objs.push("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 "+W+" "+H+"] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents "+(id+1)+" 0 R >>","<< /Length "+stream.length+" >>\nstream\n"+stream+"\nendstream")}
 objs[2]="<< /Type /Pages /Count "+pages.length+" /Kids ["+refs.join(" ")+"] >>";installPdfFonts(objs);
 let out="%PDF-1.4\n%\xE2\xE3\xCF\xD3\n",offsets=[0];for(let i=1;i<objs.length;i++){offsets.push(out.length);out+=i+" 0 obj\n"+objs[i]+"\nendobj\n"}
 const xref=out.length;out+="xref\n0 "+objs.length+"\n0000000000 65535 f \n";for(let i=1;i<objs.length;i++)out+=String(offsets[i]).padStart(10,"0")+" 00000 n \n";
 out+="trailer\n<< /Size "+objs.length+" /Root 1 0 R >>\nstartxref\n"+xref+"\n%%EOF\n";return Uint8Array.from(out,c=>c.charCodeAt(0));
}
export {makeStructuredBlankPdf};

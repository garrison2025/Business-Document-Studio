function makePdf(doc,snapshot,{paper="letter"}={}){
 if(!["letter","a4"].includes(paper))throw Error("Unsupported paper size.");
 if(doc.example)throw Error("Example data cannot be exported.");
 if(!["invoice","estimate","quote"].includes(doc.kind)||!Array.isArray(doc.lines)||!doc.lines.length||doc.lines.length>1000||!Array.isArray(snapshot.gross)||snapshot.gross.length!==doc.lines.length)throw Error("Invalid document snapshot.");
 const dims=paper==="letter"?[612,792]:[595,842],W=dims[0],H=dims[1],M=46, pages=[];
 // Standard PDF Courier is a fixed-width, selectable text font. The first version
 // deliberately rejects characters outside printable ASCII rather than altering data.
 const safe=v=>{const s=String(v??"").replace(/\r\n?/g,"\n");if(!/^[\x20-\x7e\n\t]*$/.test(s))throw Error("Direct PDF currently supports ASCII text only. Use Print / Save PDF for other characters.");return s.replace(/\t/g,"    ");};
 const esc=v=>safe(v).replace(/\\/g,"\\\\").replace(/\(/g,"\\(").replace(/\)/g,"\\)");
 const wrap=(v,n)=>safe(v).split("\n").flatMap(line=>{const chunks=[];while(line.length>n){let at=line.lastIndexOf(" ",n);if(at<1)at=n;chunks.push(line.slice(0,at));line=line.slice(at+(line[at]===" "?1:0));}chunks.push(line);return chunks;});
 const max=Math.floor((W-M*2)/6), start=H-M, bottom=58;
 let lines=[],y=start;
 const line=(v,size=10,bold=false,x=M)=>{if(v.length*size*.6>W-M-x+.01)throw Error("PDF text width exceeded.");lines.push("BT /"+(bold?"F2":"F1")+" "+size+" Tf 1 0 0 1 "+x+" "+y+" Tm ("+esc(v)+") Tj ET");y-=size+6;};
 const rule=()=>{lines.push("0.82 0.86 0.89 RG 0.7 w "+M+" "+y+" m "+(W-M)+" "+y+" l S");y-=12;};
 // Continuation headers must have bounded height, even when the document number is long.
 const header=(first=false)=>{
  line(doc.kind.toUpperCase()+(first?"":" - CONTINUED"),18,true);
  if(first){
   const metadata=["Document: "+doc.number,"From: "+doc.business,"To: "+doc.customer,
    "Issue date: "+doc.issueDate+"   "+(doc.kind==="invoice"?"Due: ":"Valid until: ")+doc.dueDate,"Currency: "+doc.currency];
   for(const value of metadata)for(const l of wrap(value,max)){ensure(16);line(l);}
   ensure(20);y-=8;
  }else{
   const reference=safe("Document: "+doc.number);
   if(reference.length<=max&&!reference.includes("\n"))line(reference);
   else line("Document number: see first page");
  }
  rule();
 };
 const end=()=>{const footer="Page "+(pages.length+1);lines.push("BT /F1 9 Tf 1 0 0 1 "+(W-M-footer.length*5.4)+" 30 Tm ("+footer+") Tj ET");pages.push(lines.join("\n"));lines=[];y=start;};
 const ensure=(height,table=false)=>{if(y-height<bottom){end();header();if(table)tableHead();}};
 const tableHead=()=>{line("ITEM / DESCRIPTION",10,true);line("Qty / unit price / tax rate / line gross",10,true);rule();};
 header(true);ensure(56);tableHead();
 doc.lines.forEach((item,i)=>{
  const desc=wrap(String(i+1)+". "+item.description,max);
  const detail=wrap("Qty "+item.quantity+" | Rate "+item.price+" | Tax "+item.taxRate+"% | Gross "+snapshot.gross[i],max);
  for(const v of [...desc,...detail]){ensure(16,true);line(v);}
  y-=5;
 });
 ensure(120);rule();
 for(const [label,v] of [["Subtotal",snapshot.subtotal],["Document discount",doc.discount],["Shipping",doc.shipping],["Shipping tax rate",doc.shippingRate+"%"],[doc.inclusive?"Tax included":"Tax",snapshot.tax],["TOTAL",doc.currency+" "+snapshot.total]]){
  const text=label+": "+safe(v);for(const x of wrap(text,max)){ensure(16);line(x,10,label==="TOTAL");}
 }
 if(doc.notes){ensure(40);y-=10;line("Notes / terms",10,true);for(const v of wrap(doc.notes,max)){ensure(16);line(v);}}
 end();
 const objs=[null,"<< /Type /Catalog /Pages 2 0 R >>",null,"<< /Type /Font /Subtype /Type1 /BaseFont /Courier /Encoding /WinAnsiEncoding >>","<< /Type /Font /Subtype /Type1 /BaseFont /Courier-Bold /Encoding /WinAnsiEncoding >>"];
 const refs=[];
 for(const stream of pages){const pageId=objs.length,contentId=pageId+1;refs.push(pageId+" 0 R");objs.push("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 "+W+" "+H+"] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents "+contentId+" 0 R >>","<< /Length "+stream.length+" >>\nstream\n"+stream+"\nendstream");}
 objs[2]="<< /Type /Pages /Count "+pages.length+" /Kids ["+refs.join(" ")+"] >>";
 let out="%PDF-1.4\n",offsets=[0];
 for(let i=1;i<objs.length;i++){offsets.push(out.length);out+=i+" 0 obj\n"+objs[i]+"\nendobj\n";}
 const xref=out.length;out+="xref\n0 "+objs.length+"\n0000000000 65535 f \n";for(let i=1;i<objs.length;i++)out+=String(offsets[i]).padStart(10,"0")+" 00000 n \n";
 out+="trailer\n<< /Size "+objs.length+" /Root 1 0 R >>\nstartxref\n"+xref+"\n%%EOF\n";
 return Uint8Array.from(out,ch=>ch.charCodeAt(0));
}
export {makePdf};

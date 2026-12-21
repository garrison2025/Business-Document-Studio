import {label, label as labelText,localDetails} from "../core/document-language.mjs";
import {detailRows} from "../core/document-details.mjs";
import {documentStyle} from "../core/invoice-styles.mjs";
import {safePdfText,escapePdfText,installPdfFonts} from "./pdf-fonts.mjs";
function makePdf(doc,snapshot,{paper="letter",logoPixels=null}={}){
 if(!["letter","a4"].includes(paper))throw Error("Unsupported paper size.");
 if(doc.example)throw Error("Example data cannot be exported.");
 if(!["invoice","estimate","quote"].includes(doc.kind)||!Array.isArray(doc.lines)||!doc.lines.length||doc.lines.length>1000||!Array.isArray(snapshot.gross)||snapshot.gross.length!==doc.lines.length)throw Error("Invalid document snapshot.");
 const dims=paper==="letter"?[612,792]:[595,842],W=dims[0],H=dims[1],M=46, pages=[];
 if(doc.logo&&(!logoPixels||!Number.isInteger(logoPixels.width)||!Number.isInteger(logoPixels.height)||logoPixels.width<1||logoPixels.width>320||logoPixels.height<1||logoPixels.height>160||logoPixels.rgba.length!==logoPixels.width*logoPixels.height*4))throw Error("Logo pixels unavailable.");
 const image=doc.logo?logoPixels:null;
 const selected=doc.kind==="invoice"?documentStyle(doc.kind,doc.style):null;
 const design=selected?.id!=="classic"?selected:null;
 const rgb=hex=>hex.match(/../g).map(ch=>(parseInt(ch,16)/255).toFixed(3)).join(" ");

 const safe=safePdfText,esc=escapePdfText;
 const wrap=(v,n)=>safe(v).split("\n").flatMap(line=>{const chunks=[];while(line.length>n){let at=line.lastIndexOf(" ",n);if(at<1)at=n;chunks.push(line.slice(0,at));line=line.slice(at+(line[at]===" "?1:0));}chunks.push(line);return chunks;});
 const max=Math.floor((W-M*2)/6), start=H-M, bottom=58;
 let lines=[],y=start;
 const line=(v,size=10,bold=false,x=M)=>{if(v.length*size*.6>W-M-x+.01)throw Error("PDF text width exceeded.");lines.push("BT /"+(bold?"F2":"F1")+" "+size+" Tf 1 0 0 1 "+x+" "+y+" Tm ("+esc(v)+") Tj ET");y-=size+6;};
 const rule=()=>{const stroke=design?rgb(design.line)+" RG "+Math.max(0.4,design.border/8)+" w ":"0.82 0.86 0.89 RG 0.7 w ";lines.push(stroke+M+" "+y+" m "+(W-M)+" "+y+" l S");y-=12;};
 // Continuation headers must have bounded height, even when the document number is long.
 const header=(first=false)=>{
  const title=label(doc,doc.kind.toUpperCase())+(first?"":" - "+label(doc,"CONTINUED"));
  if(design){
   const w=title.length*10.8,x=design.align==="right"?W-M-w:design.align==="center"?(W-w)/2:M;
   lines.push(rgb(design.ink)+" rg");line(title,18,true,x);lines.push("0 g");
  }else line(title,18,true);
  if(first){
   if(image){const scale=Math.min(1,108/image.width,54/image.height),w=(image.width*scale).toFixed(2),h=(image.height*scale).toFixed(2);lines.push("q "+w+" 0 0 "+h+" "+M+" "+(y-Number(h))+" cm /Logo Do Q");y-=Number(h)+10;}
   const metadata=[label(doc,"Document")+": "+doc.number,label(doc,"From")+": "+doc.business,label(doc,"To")+": "+doc.customer,...localDetails(doc,detailRows(doc)).map(([label,value])=>label+": "+value),
    label(doc,"Issue date")+": "+doc.issueDate+"   "+label(doc,doc.kind==="invoice"?"Due":"Valid until")+": "+doc.dueDate,label(doc,"Currency")+": "+doc.currency];
   for(const value of metadata)for(const l of wrap(value,max)){ensure(16);line(l);}
   ensure(20);y-=8;
  }else{
   const reference=safe(label(doc,"Document")+": "+doc.number);
   if(reference.length<=max&&!reference.includes("\n"))line(reference);
   else line(label(doc,"Document number: see first page"));
  }
  rule();
 };
 const end=()=>{const footer=label(doc,"Page")+" "+(pages.length+1);lines.push("BT /F1 9 Tf 1 0 0 1 "+(W-M-footer.length*5.4)+" 30 Tm ("+footer+") Tj ET");pages.push(lines.join("\n"));lines=[];y=start;};
 const ensure=(height,table=false,continuedItem=0)=>{if(y-height<bottom){end();header();if(table)tableHead(continuedItem);}};
 const tableHead=(continuedItem=0)=>{if(design&&design.fill!=="FFFFFF")lines.push("q "+rgb(design.fill)+" rg "+M+" "+(y-21)+" "+(W-M*2)+" 33 re f Q");line(label(doc,"ITEM / DESCRIPTION")+(continuedItem?" | "+label(doc,"ITEM")+" "+continuedItem+" "+label(doc,"CONTINUED"):""),10,true);line(label(doc,"Qty / unit price / tax rate / line gross"),10,true);rule();};
 header(true);ensure(56);tableHead();
 doc.lines.forEach((item,i)=>{
  const desc=wrap(String(i+1)+". "+item.description,max);
  const hasDiscount=item.lineDiscount!==undefined||item.discountPercent!==undefined;if(hasDiscount&&typeof snapshot.line_discounts?.[i]!=="string")throw Error("Missing line discount calculation snapshot");
  const detail=wrap(label(doc,"Qty")+" "+item.quantity+" | "+label(doc,"Rate")+" "+item.price+" | "+label(doc,"Tax")+" "+item.taxRate+"% | "+label(doc,"Gross")+" "+snapshot.gross[i]+(hasDiscount?" | "+label(doc,"Line discount")+" "+(item.discountPercent!==undefined?item.discountPercent+"%":doc.currency+" "+item.lineDiscount)+" = "+snapshot.line_discounts[i]:""),max);
  for(const [j,v] of [...desc,...detail].entries()){ensure(16,true,doc.kind==="quote"&&j>0?i+1:0);line(v);}
  y-=5;
 });
 ensure(120);rule();
 for(const [label,v] of [["Subtotal",snapshot.subtotal],...(snapshot.line_discount_total!==undefined?[["Line discounts",snapshot.line_discount_total]]:[]),["Document discount",snapshot.document_discount??doc.discount],["Shipping",doc.shipping],["Shipping tax rate",doc.shippingRate+"%"],[doc.inclusive?"Tax included":"Tax",snapshot.tax],["TOTAL",doc.currency+" "+snapshot.total]]){
  const text=labelText(doc,label)+": "+safe(v);for(const x of wrap(text,max)){ensure(16);if(design&&label==="TOTAL")lines.push(rgb(design.ink)+" rg");line(x,10,label==="TOTAL");if(design&&label==="TOTAL")lines.push("0 g");}
 }
 if(doc.notes){ensure(40);y-=10;line(label(doc,"Notes / terms"),10,true);for(const v of wrap(doc.notes,max)){ensure(16);line(v);}}
 end();
 const objs=[null,"<< /Type /Catalog /Pages 2 0 R >>",null,"<< /Type /Font /Subtype /Type1 /BaseFont /Courier /Encoding /WinAnsiEncoding >>","<< /Type /Font /Subtype /Type1 /BaseFont /Courier-Bold /Encoding /WinAnsiEncoding >>"];
 if(image){
  const table=Array.from({length:256},(_,i)=>i.toString(16).padStart(2,"0")),rgb=[],alpha=[];
  for(let i=0;i<image.rgba.length;i+=4){rgb.push(table[image.rgba[i]],table[image.rgba[i+1]],table[image.rgba[i+2]]);alpha.push(table[image.rgba[i+3]]);}
  const stream=(colors,data,mask="")=>{const hex=data.join("")+">";return "<< /Type /XObject /Subtype /Image /Width "+image.width+" /Height "+image.height+" /ColorSpace /Device"+colors+" /BitsPerComponent 8 /Filter /ASCIIHexDecode /Length "+hex.length+mask+" >>\nstream\n"+hex+"\nendstream"};
  objs.push(stream("RGB",rgb," /SMask 6 0 R"),stream("Gray",alpha));
 }
 const refs=[];
 for(const stream of pages){const pageId=objs.length,contentId=pageId+1;refs.push(pageId+" 0 R");objs.push("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 "+W+" "+H+"] /Resources << /Font << /F1 3 0 R /F2 4 0 R >>"+(image?" /XObject << /Logo 5 0 R >>":"")+" >> /Contents "+contentId+" 0 R >>","<< /Length "+stream.length+" >>\nstream\n"+stream+"\nendstream");}
 objs[2]="<< /Type /Pages /Count "+pages.length+" /Kids ["+refs.join(" ")+"] >>";
 installPdfFonts(objs);
 let out="%PDF-1.4\n%\xE2\xE3\xCF\xD3\n",offsets=[0];
 for(let i=1;i<objs.length;i++){offsets.push(out.length);out+=i+" 0 obj\n"+objs[i]+"\nendobj\n";}
 const xref=out.length;out+="xref\n0 "+objs.length+"\n0000000000 65535 f \n";for(let i=1;i<objs.length;i++)out+=String(offsets[i]).padStart(10,"0")+" 00000 n \n";
 out+="trailer\n<< /Size "+objs.length+" /Root 1 0 R >>\nstartxref\n"+xref+"\n%%EOF\n";
 return Uint8Array.from(out,ch=>ch.charCodeAt(0));
}
export {makePdf};

// Blank invoice form, shared by static downloads and private template library.
// No JavaScript, submissions, external actions, or user data.
function makeBlankInvoicePdf({paper="letter",interactive=true}={}){
 if(!["letter","a4"].includes(paper)||typeof interactive!=="boolean")throw Error("Invalid blank PDF options");
 const [W,H]=paper==="letter"?[612,792]:[595,842],M=36,C=W-2*M;
 const ops=[],widgets=[],round=v=>Math.round(v*100)/100;
 const esc=v=>v.replace(/\\/g,"\\\\").replace(/\(/g,"\\(").replace(/\)/g,"\\)");
 const txt=(v,x,top,size=10,bold=false)=>ops.push("0.12 0.17 0.23 rg BT /"+(bold?"F2":"F1")+" "+size+" Tf 1 0 0 1 "+round(x)+" "+round(H-top)+" Tm ("+esc(v)+") Tj ET");
 const rect=(x,t,w,h)=>ops.push("0.66 0.71 0.76 RG 0.65 w "+[x,H-t-h,w,h].map(round).join(" ")+" re S");
 const field=(name,label,x,t,w,h,max,multi=false)=>{
  rect(x,t,w,h);
  if(interactive)widgets.push({name,label,rect:[x,H-t-h,x+w,H-t].map(round),w:round(w),h:round(h),max,multi});
 };
 const lab=(name,label,x,t,w,h,max,multi=false)=>{txt(label,x,t-5,9,true);field(name,label,x,t,w,h,max,multi)};
 txt("INVOICE",M,54,25,true);txt(interactive?"FILLABLE TEMPLATE":"PRINTABLE TEMPLATE",W-M-133,51,9,true);
 txt("Complete all relevant fields and verify totals before issuing.",M,75,10);
 const half=(C-12)/2;
 lab("business","From / business details",M,98,half,48,90,true);
 lab("customer","Bill to / customer details",M+half+12,98,half,48,90,true);
 const gap=8,quarter=(C-3*gap)/4;
 [["number","Invoice number",24],["issued","Issue date",16],["due","Due date",16],["currency","Currency",8]].forEach(([n,l,m],i)=>lab(n,l,M+i*(quarter+gap),169,quarter,24,m));
 const widths=[C*.41,C*.105,C*.17,C*.115,C*.20].map(round);
 const columns=[["description","Description",60,true],["quantity","Qty",8,false],["price","Unit price",12,false],["tax_rate","Tax %",8,false],["amount","Amount",14,false]];
 let x=M;columns.forEach(([,l],i)=>{txt(l,x+3,215,9,true);x+=widths[i]});
 for(let i=0;i<5;i++){let x=M;columns.forEach(([n,l,m,multi],j)=>{field("item_"+(i+1)+"_"+n,l+" (line "+(i+1)+")",x,224+36*i,widths[j],36,m,multi);x+=widths[j]})}
 const valW=144,tx=W-M-valW;
 [["subtotal","Subtotal"],["discount","Discount"],["shipping","Shipping"],["tax","Tax"],["total","TOTAL"]].forEach(([n,l],i)=>{
  const top=420+29*i;txt(l,tx-101,top+15,10,n==="total");field(n,l,tx,top,valW,25,16);
 });
 lab("notes","Notes / payment terms",M,584,C,77,210,true);
 txt("Amounts and taxes are manual entries; no automatic calculations.",M,688,9);
 txt(interactive?"Save a local copy after filling. Check the print preview.":"Fill by hand or use the separate fillable version.",M,702,9);
 txt("Document Studio | Blank invoice",M,H-26,9);
 const objs=[null,null,null,"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>","<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>",null,null];
 const refs=[];
 for(const w of widgets){
  const id=objs.length,ap=id+1;refs.push(id+" 0 R");
  // Empty normal appearance is explicit. The reader generates updated appearance on edits.
  // Print annotation flag, readable tooltip, bounded text field, no actions.
  objs.push("<< /Type /Annot /Subtype /Widget /FT /Tx /T ("+esc(w.name)+") /TU ("+esc(w.label)+") /Rect ["+w.rect.join(" ")+"] /P 5 0 R /F 4 /Ff "+(w.multi?4096:0)+" /MaxLen "+w.max+" /V () /DV () /DA (/F1 "+(w.multi?9:0)+" Tf 0 g) /Q 0 /MK << /BG [1 1 1] /BC [0.66 0.71 0.76] >> /BS << /W 0.65 /S /S >> /AP << /N "+ap+" 0 R >> >>");
  const stream="q\nQ";objs.push("<< /Type /XObject /Subtype /Form /FormType 1 /BBox [0 0 "+w.w+" "+w.h+"] /Resources << /Font << /F1 3 0 R >> >> /Length "+stream.length+" >>\nstream\n"+stream+"\nendstream");
 }
 const formId=objs.length;
 if(interactive)objs.push("<< /Fields ["+refs.join(" ")+"] /DR << /Font << /F1 3 0 R >> >> /DA (/F1 9 Tf 0 g) /NeedAppearances false >>");
 objs[1]="<< /Type /Catalog /Pages 2 0 R"+(interactive?" /AcroForm "+formId+" 0 R":"")+" >>";
 objs[2]="<< /Type /Pages /Count 1 /Kids [5 0 R] >>";
 objs[5]="<< /Type /Page /Parent 2 0 R /MediaBox [0 0 "+W+" "+H+"] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents 6 0 R"+(interactive?" /Annots ["+refs.join(" ")+"]":"")+" >>";
 const content=ops.join("\n");objs[6]="<< /Length "+content.length+" >>\nstream\n"+content+"\nendstream";
 installPdfFonts(objs);
 let out="%PDF-1.4\n%\xE2\xE3\xCF\xD3\n",offsets=[0];
 for(let i=1;i<objs.length;i++){offsets.push(out.length);out+=i+" 0 obj\n"+objs[i]+"\nendobj\n"}
 const xref=out.length;out+="xref\n0 "+objs.length+"\n0000000000 65535 f \n";for(let i=1;i<objs.length;i++)out+=String(offsets[i]).padStart(10,"0")+" 00000 n \n";
 out+="trailer\n<< /Size "+objs.length+" /Root 1 0 R >>\nstartxref\n"+xref+"\n%%EOF\n";
 return Uint8Array.from(out,c=>c.charCodeAt(0));
}
export {makeBlankInvoicePdf};

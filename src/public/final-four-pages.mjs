import {mkdir,readFile,writeFile,copyFile} from "node:fs/promises";
import {join} from "node:path";
import {invoiceLanding,invoiceFiles} from "./invoice-es-landing.mjs";
import {receiptLanding} from "./receipt-es-landing.mjs";
import {catalogContent,catalogLanding,catalogFiles} from "./catalog-es.mjs";
import {bolLanding} from "./bol-landing.mjs";
import {blankBolDocument,blankBolXlsx,bolPdf,bolDocx,bolXlsx,publicBolExample} from "../preview/bol-export.mjs";
import {makeStructuredBlankPdf} from "../preview/structured-pdf.mjs";
import {structuredDocx} from "../preview/structured-export.mjs";
import {reportPages,reportCopy,reportLanding,reportEditor} from "./report-pages.mjs";
export const finalFour=[
 ["P81","/es/generador-de-facturas/","/invoice-generator/","Generador de facturas gratis","invoice-es.html"],
 ["P82","/es/plantillas-de-facturas/","/invoice-templates/","Plantillas de facturas en español",""],
 ["P83","/es/generador-de-recibos/","/receipt-generator/","Generador de recibos de pago","receipt-es.html"],
 ["P84","/bill-of-lading-generator/","/delivery-note/","Bill of Lading Generator","bol.html"],...reportPages
];
const desc=["Prepare una factura para su negocio en Estados Unidos. Revise los impuestos y descargue el documento en el idioma que elija.","Elija una plantilla de factura en español para su sector y abra el archivo en PDF, Word o Excel.","Documente un pago confirmado sin duplicar su registro. Guarde o imprima un recibo en español.","Prepare a road freight handover, check cargo counts and weights, and download your own bill of lading.",...reportCopy];
const shell=(lang,title,description,body)=>'<!doctype html><html lang="'+lang+'"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>'+title+' | Business Document Studio</title><meta name="description" content="'+description+'"><meta property="og:title" content="'+title+' | Business Document Studio"><meta property="og:description" content="'+description+'"><link rel="stylesheet" href="/site.css"></head><body><a href="#main-content" class="skip-link">'+(lang==="en"?"Skip to main content":"Saltar al contenido")+'</a><header class="brandbar"><a class="brand" href="/">Business Document Studio</a></header><main class="container" id="main-content" tabindex="-1">'+body+'</main></body></html>';
export async function buildFinalFour({root,priv,origin}){
 for(const [i,[id,p,en,name,editor]] of finalFour.entries()){
  const spanish=p.startsWith("/es/"),out=join(root,p),work=join(priv,p);
  await mkdir(out,{recursive:true});await mkdir(work,{recursive:true});
  const entry='<a class="primary" rel="noreferrer" href="'+origin+p+'">'+(spanish?'Abrir el editor':'Open private tool')+'</a>';
  const crumb=`<nav class="crumb" aria-label="${spanish?'Ruta de navegación':'Breadcrumb'}"><ol itemscope itemtype="https://schema.org/BreadcrumbList">
   <li itemprop="itemListElement" itemscope itemtype="https://schema.org/ListItem"><a itemprop="item" href="/"><span itemprop="name">${spanish?'Herramientas':'All tools'}</span></a><meta itemprop="position" content="1"></li>
   <li itemprop="itemListElement" itemscope itemtype="https://schema.org/ListItem" aria-current="page"><span itemprop="name">${name}</span><meta itemprop="position" content="2"></li>
  </ol></nav>`;
  let content,assets={};
  if(id==="P81"){content=invoiceLanding(crumb,entry);assets=invoiceFiles()}
  if(id==="P82"){content=catalogLanding(crumb,entry);assets=catalogFiles()}
  if(id==="P83"){content=receiptLanding(crumb,entry)}
  if(id==="P84"){const b=blankBolDocument(),d=publicBolExample();content=bolLanding({breadcrumb:crumb,privateLink:entry,related:'<p><a href="/delivery-note/">Delivery note</a> · <a href="/invoice/commercial-invoice/">Commercial invoice</a></p>'});assets={"blank-letter.pdf":makeStructuredBlankPdf(b,{compactFields:true,compactFieldGap:2,caption:"BLANK PRINTABLE TEMPLATE - ROAD FREIGHT",footer:b.notice}),"blank-template.docx":structuredDocx(b),"blank-template.xlsx":blankBolXlsx(),"example-letter.pdf":bolPdf(d),"example-template.docx":bolDocx(d),"example-template.xlsx":bolXlsx(d)};await copyFile("src/public/bol-example.png",join(out,"example-preview.png"))}
  if(i>=4)({content,assets}=reportLanding(i-4,crumb,entry));
  await writeFile(join(out,"index.html"),shell(spanish?"es-US":"en",name,desc[i],content));
  let html=i>=4?reportEditor(i-4):editor?await readFile("src/preview/"+editor,"utf8"):shell("es-US","Elegir una plantilla",desc[i],'<h1>Elegir una plantilla</h1><a href="/es/generador-de-facturas/">Crear una factura en el editor</a>'+catalogContent()).replace('href="/site.css"','href="/catalog-es.css"');
  if(i<4)html=html.replace("</header>",'<nav aria-label="'+(spanish?'Navegación':'Workspace tools')+'"><a href="/index.html">'+(spanish?'Espacio de trabajo':'Workspace')+'</a></nav></header>');
  await writeFile(join(work,"index.html"),html);
  for(const [n,v] of Object.entries(assets)){await writeFile(join(out,n),v);if(id==="P82")await writeFile(join(work,n),v)}
 }
 for(const n of ["bill-of-lading","bol-drafts","document-language","invoice-es","receipt-es"])await copyFile("src/core/"+n+".mjs",join(priv,"core",n+".mjs"));
 for(const n of ["reports.mjs","reports.css","es-exports.mjs","bol.mjs","bol.css","bol-export.mjs","bol-store.mjs","invoice-es.mjs","invoice-es.css","receipt-es.mjs","receipt-es.css"])await writeFile(join(priv,n),(await readFile("src/preview/"+n,"utf8")).replaceAll("../core/","./core/"));
 await copyFile("src/public/site.css",join(priv,"catalog-es.css"));
}
export async function linkFinalFour(stage){
 const fix=async(p,fn)=>{const f=join(stage,p,"index.html"),s=await readFile(f,"utf8");await writeFile(f,fn(s))};
 const alternates=(en,es)=>'<link rel="alternate" hreflang="en-US" href="'+en+'"><link rel="alternate" hreflang="es-US" href="'+es+'">';
 for(const [id,p,en,name] of finalFour){
  if(id==="P85"||id==="P86"){await fix(p,s=>s.replace("</head>",'<link rel="canonical" href="'+p+'"></head>'));continue}
  await fix(p,s=>s.replace('</head>','<link rel="canonical" href="'+p+'">'+(id==="P84"?'':alternates(en,p))+'</head>'));
  await fix(en,s=>{const a='<p class="related-tool"><a href="'+p+'"'+(id==="P84"?'':' lang="es-US"')+'>'+name+'</a></p>';const out=s.replace('</body>',a+'</body>');return id==="P84"?out:out.replace('</head>','<link rel="canonical" href="'+en+'">'+alternates(en,p)+'</head>')});
 }
 const filter="es-catalog-filter.mjs";await copyFile("src/public/"+filter,join(stage,filter));await writeFile(join(stage,"es-catalog-filter.css"),".es-catalog [hidden]{display:none!important}\n");
 for(const p of [finalFour[1][1],"/workspace"+finalFour[1][1]])await fix(p,s=>s.replace("</head>",'<link rel="stylesheet" href="/es-catalog-filter.css"><script type="module" src="/'+filter+'"></script></head>'));
}

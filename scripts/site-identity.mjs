// Apply to the final static pages after composing the public and workspace shells.
// Never rewrite browser storage keys, exported backup identifiers or recovery code.
export const origin="https://invoicebuilderkit.com";
export const email="contact@invoicebuilderkit.com";
export const previous="https://business-document-studio.pages.dev";
export function identify(html,path){
 if(path.startsWith("/workspace/stable-recovery-bridge/"))return html;
 let page=html.replaceAll("Business<br>Document Studio","Invoice<br>Builder Kit")
  .replaceAll("Business Document Studio","Invoice Builder Kit")
  .replaceAll("Document Studio","Invoice Builder Kit")
  .replaceAll("<span>BDS.</span>",'<span><img src="/ibk.svg" width="40" height="40" alt="">IBK.</span>')
  .replace(/(<span class="mark"[^>]*>)D<\/span><div>Invoice Builder Kit/g,"$1I</span><div>Invoice Builder Kit");
 if(page.includes("</head>")){
  page=page.replace("</head>",'<link rel="stylesheet" href="/ibk.css"><link rel="icon" href="/favicon.ico" sizes="16x16 32x32 48x48"><link rel="icon" type="image/svg+xml" sizes="any" href="/ibk.svg"><link rel="apple-touch-icon" href="/apple-touch-icon.png"></head>');
 }
 if(path==="/"){
  const title="Free Invoicing Tools &amp; Templates";
  page=page.replace(/<title>.*?<\/title>/,"<title>"+title+" | Invoice Builder Kit</title>")
   .replace(/<meta property="og:title" content="[^"]*">/,'<meta property="og:title" content="'+title+'">');
 }
 if(path==="/contact/"){
  const link='<a href="mailto:'+email+'">'+email+'</a>';
  page=page.replace("<h2>Before reporting",'<h2>Email Invoice Builder Kit</h2><p><!--email_off-->'+link+'<!--/email_off--></p><p>Send questions or feedback in a new email. Please use fictional examples and leave out private documents and payment details.</p><h2>Before reporting');
 }
 if(path==="/help/"){
  page=page.replace("<h2>How do I protect",'<h2>Moving from the preview site</h2><p>Records stay in the browser profile and on the domain where you created them. Open the <a href="'+previous+'/workspace/" rel="noopener noreferrer">original preview workspace</a> in that same browser. Export a library backup there, verify the saved JSON against the original workspace, then open <a href="'+origin+'/workspace/">Invoice Builder Kit</a> and use Import library backup. Check the restored records before clearing anything. Keep separate exports for any drafts or settings outside the library backup.</p><h2>How do I protect');
 }
 if(!path.startsWith("/workspace/")&&path!=="/404.html"){
  const url=origin+path;
  page=page.replace(/<link rel="canonical"[^>]*>/g,"")
   .replace(/(<link rel="alternate" hreflang="[^"]+" href=")\//g,"$1"+origin+"/")
   .replace("</head>",'<link rel="canonical" href="'+url+'"><meta property="og:url" content="'+url+'"><meta property="og:image" content="'+origin+'/ibk.png"><meta property="og:image:alt" content="Invoice Builder Kit"><meta name="twitter:card" content="summary"></head>');
 }
 return page;
}

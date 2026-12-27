// Shared Stationer mark and navigation. Inner tools retain their entire
// working page, names, local inputs, outputs and old routes.
export function stationerMasthead(home=false,links=""){
 return '<header class="stationery-header'+(home?'':' stationery-shell')+'">'+
 '<a class="stationery-brand" href="/" aria-label="Business Document Studio home"><span>BDS.</span><strong>Business<br>Document Studio</strong></a>'+
 '<nav aria-label="Main navigation"><a href="'+(home?'':'/')+'#tool-directory">Document makers</a><a href="/invoice-templates/">Templates</a><a href="/workspace/#my-documents">My documents</a><a class="stationery-button" href="/workspace/">Create document</a></nav>'+
 (links?'<details class="stationer-tools-menu"><summary>More tools</summary><nav aria-label="Document tool links">'+links+'</nav></details>':'')+
 '</header>';
}
export function stationerInnerPage(html,mode,route="/"){
 const tool=route.replace(/^\/workspace\//,"/");
 const industry=/^\/(invoice|estimate|quote)\/[-a-z0-9]+\/$/.test(tool);
 const freight=tool==="/bill-of-lading-generator/";
 const core=["/invoice-generator/","/estimate-generator/","/quote-generator/"].includes(tool);
 const documents=industry?"/workspace"+tool+"#indSaved":freight?"/workspace"+tool+"#savedDrafts":
  core&&mode==="editor"?route+"#my-documents":"/workspace/#my-documents";
 function navigation(links=""){
  let nav=stationerMasthead(false,links).replace("/workspace/#my-documents",documents);
  if(mode==="tool"&&tool!=="/"&&html.includes('href="/workspace'+tool+'"')){
   const label=tool==="/receipt-generator/"?"Create receipt":tool==="/estimate-generator/"?"Create estimate":
    tool==="/quote-generator/"?"Create quote":tool==="/invoice-generator/"?"Create invoice":"Open tool";
   nav=nav.replace('/workspace/">Create document','/workspace'+tool+'">'+label);
  }
  return nav;
 }
 const after=html.replace(/<html(?=[\s>])/,'<html data-stationer="'+mode+'"');
 if(mode==="tool"&&after.includes('class="container brandbar"')){
  const old=after.match(/<header><div class="container brandbar">[\s\S]*?<\/header>/)?.[0];
  const links=old?.match(/<nav[^>]*class="main-nav"[^>]*>([\s\S]*?)<\/nav>/)?.[1];
  if(!links)throw Error("Missing authoritative public navigation markup");
  return after.replace(old,navigation(links));
 }
 const es=after.includes('lang="es-US"');
 const inner=after.replace('<header class="brandbar"><a class="brand" href="/">Business Document Studio</a></header>',"").replace(/<a (?=[^>]*class="skip-link")(?=[^>]*href="#main-content")[^>]*>[^<]*<\/a>/g,"");
 const skip=inner.includes('id="main-content"')?'<a class="skip-link" href="#main-content">'+(es?'Saltar al contenido':'Skip to main content')+'</a>':'';
 const header=es?stationerMasthead()
  .replace("Business Document Studio home","Inicio de Business Document Studio")
  .replace("Main navigation","Navegación principal")
  .replace('/#tool-directory">Document makers','/es/generador-de-recibos/">Recibos')
  .replace('/invoice-templates/">Templates','/es/plantillas-de-facturas/">Plantillas')
  .replace('/workspace/#my-documents','/workspace/es/generador-de-facturas/#records')
  .replace("My documents","Mis documentos")
  .replace('/workspace/">Create document',tool==="/es/generador-de-recibos/"?'/workspace/es/generador-de-recibos/">Crear recibo':'/workspace/es/generador-de-facturas/">Crear factura'):navigation();
 const library='<section id="my-documents" aria-label="My documents"><div id="quickResult"><strong>Quick draft</strong>'+
  '<p id="quickSummary" role="status">Checking this browser…</p><button type="button" id="quickOpen" disabled>Restore quick draft</button>'+
  '<p class="tiny">Save draft keeps one shared copy. Use Save in document library below to keep multiple documents.</p></div>'+
  '<nav aria-label="Other saved documents"><a href="/workspace/invoice/construction/#indSaved">Industry documents</a>'+
  '<a href="/workspace/bill-of-lading-generator/#savedDrafts">Freight drafts</a>'+
  '<a href="/workspace/es/generador-de-facturas/#records" lang="es">Facturas en español</a></nav>'+
  '<label>Find a saved document<input id="documentSearch" type="search" placeholder="Number, customer or status" autocomplete="off"></label>'+
  '<label>Library<select id="indexGroup"><option value="">All libraries</option><option value="Quick">Quick draft</option><option>Standard</option><option>Industry</option><option>Español</option><option>Freight</option></select></label>'+
  '<label>Document status<select id="indexStatus"><option value="">All statuses</option><option value="draft">Draft</option><option value="issued">Issued</option><option value="accepted">Accepted</option><option value="declined">Declined</option><option value="expired">Expired</option><option value="void">Void</option></select></label>'+
  '<button id="clearFilters" type="button" hidden>Clear filters</button> <button id="refreshIndex" type="button">Refresh list</button><p class="tiny" id="libraryChange" role="status"></p><p class="tiny" id="matchCount" role="status"></p><div id="savedResults"></div><button type="button" id="showMore" hidden>Show more</button>'+
  '<p class="tiny">Recent saves on this browser appear first. Older files have no timestamp. For other editors, confirm the selection with Open.</p></section>';
 return inner.replace('<summary>Local document library</summary>',m=>m+library).replace(/<body[^>]*>/,body=>body+skip+header);
}

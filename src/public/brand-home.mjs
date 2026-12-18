import {stationerMasthead} from "./stationer-shell.mjs";
// BDS Modern Stationer: selected concept translated into static markup.
// Existing workspace routes and full directory remain authoritative.
const documents=[
 ['Invoice','invoice','invoice-generator'],
 ['Estimate','estimate','estimate-generator'],
 ['Quote','quote','quote-generator'],
 ['Receipt','receipt','receipt-generator'],
 ['Purchase order','purchase-order','purchase-order'],
 ['Credit note','credit-note','credit-note'],
];
const route=slug=>'/workspace/'+slug+'/';
export function brandHome(directoryMarkup=""){
 const options=documents.map(([name,,slug])=>'<option value="'+route(slug)+'">'+name+'</option>').join('');
 const cards=documents.map(([name,asset,slug])=>'<a class="stationery-document" href="'+route(slug)+'"><img src="/a7s-ui/brand/'+asset+'.webp" alt="" width="205" height="189" loading="lazy" decoding="async"><span>'+name+'</span><span class="stationery-arrow" aria-hidden="true">→</span></a>').join('');
 return `<div class="stationery-home">
 ${stationerMasthead(true)}
 <main id="main-content">
 <section class="stationery-hero" aria-labelledby="stationery-title">
 <div class="stationery-copy">
 <p class="stationery-kicker">Free business document makers</p>
 <h1 id="stationery-title">Make business<br>look good<span>.</span></h1>
 <p class="stationery-intro">Create professional invoices, estimates,<br class="stationery-break"> quotes and receipts in your browser.</p>
 <div class="stationery-launch"><select id="stationery-kind" aria-label="Document type">${options}</select><a class="stationery-button" id="stationery-create" href="/workspace/invoice-generator/">Create invoice <span aria-hidden="true">→</span></a><a class="stationery-browse" href="/invoice-templates/">Browse templates</a></div>
 </div>
 <picture class="stationery-hero-art"><source media="(max-width: 720px)" sizes="100vw" srcset="/a7s-ui/brand/hero-documents-480.webp 480w, /a7s-ui/brand/hero-documents-840.webp 840w, /a7s-ui/brand/hero-documents-1200.webp 1200w, /a7s-ui/brand/hero-documents.webp 1440w"><img class="stationery-hero-image" src="/a7s-ui/brand/hero-documents.webp" alt="Examples of professional business invoices, estimates, purchase orders and receipts" width="1440" height="1012" fetchpriority="high" decoding="async"></picture>
 </section>
 <section class="stationery-collection" aria-labelledby="stationery-collection-title">
 <div class="stationery-collection-heading"><h2 id="stationery-collection-title">Choose a document</h2><a href="#tool-directory">All document makers <span aria-hidden="true">→</span></a></div>
 <div class="stationery-shelf">${cards}</div>
 </section>
 ${directoryMarkup?`<section id="tool-directory" class="stationery-directory" aria-labelledby="stationery-directory-title"><h2 id="stationery-directory-title">All document makers</h2><div class="directory-search" hidden><label for="directory-query">Find a document maker</label><div><input id="directory-query" type="search" placeholder="Search by document, industry or format" autocomplete="off" maxlength="120"><button type="button" id="directory-clear">Clear</button></div><p id="directory-results" role="status" aria-live="polite"></p></div>${directoryMarkup}</section>`:""}
 <div class="stationery-workspace"><a href="/workspace/tracker.html">Invoice tracker</a><a href="/workspace/invoice-templates/">Choose an invoice template</a><a href="/workspace/">Open workspace</a><span>No sign-in. No uploads. Your data stays in this browser.</span></div>
 </main>
 </div><script type="module" src="/a7s-ui/brand/home.mjs"></script>`;
}

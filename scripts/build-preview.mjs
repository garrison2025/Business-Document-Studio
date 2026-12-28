import {makeInvoiceStyleCss} from "../src/core/invoice-styles.mjs";
import {templates,templateRows} from "../src/core/templates.mjs";
import {mkdir,copyFile,readFile,writeFile} from "node:fs/promises";
await mkdir("dist/private-preview/core",{recursive:true});
for(const name of ["collections.mjs","returning.mjs","report-pdf.mjs","index.html","studio.css","studio.mjs","saved-index.mjs","quote-review.mjs","workspace-menu.mjs","paired-backup-ui.mjs","company-brand-ui.mjs","r51-generation.mjs","r51-workspace-ui.mjs","logo-editor.mjs","exports.mjs","document-zip.mjs","pdf.mjs","pdf-fonts.mjs","pdf-font-data.mjs","PDF-FONT-LICENSE.txt","tracker.html","tracker.css","tracker.mjs","tracker-register.mjs","tracker-store.mjs","workspace-migration.mjs","document-store.mjs","library-store.mjs","operations.html","operations.css","operations.mjs","operation-store.mjs","settlements.html","settlements.css","settlements.mjs","industry.html","industry.css","industry.mjs","landscaping-formula.mjs","calculator.mjs","calculator.css","structured-export.mjs","templates.mjs","templates.css","_headers"])await copyFile("src/preview/"+name,"dist/private-preview/"+name);
for(const name of ["receivables.mjs","freight-workspace-backup.mjs","bol-drafts.mjs","document-language.mjs","calculations.mjs","ledger.mjs","tracker.mjs","tracker-csv.mjs","backup.mjs","document-backup.mjs","r51-recovery.mjs","r51-storage-compat.mjs","documents.mjs","document-details.mjs","correction-draft.mjs","sealed-note-archive.mjs","paired-restore.mjs","company-brand-profiles.mjs","document-logo.mjs","quote-lifecycle.mjs","work-workflow.mjs","library.mjs","operations.mjs","operation-workflow.mjs","settlements.mjs","industry-config.mjs","industry.mjs","industry-workflow.mjs","advance-payment.mjs","industry-presets.mjs","calculators.mjs","templates.mjs","invoice-styles.mjs"])await copyFile("src/core/"+name,"dist/private-preview/core/"+name);
await writeFile("dist/private-preview/exports.mjs",(await readFile("src/preview/exports.mjs","utf8")).replaceAll("../core/","./core/"));
await writeFile("dist/private-preview/es-exports.mjs",(await readFile("src/preview/es-exports.mjs","utf8")).replaceAll("../core/","./core/"));
await writeFile("dist/private-preview/pdf.mjs",(await readFile("src/preview/pdf.mjs","utf8")).replaceAll("../core/","./core/"));
await writeFile("dist/private-preview/invoice-styles.css",makeInvoiceStyleCss());
await writeFile("dist/private-preview/tracker-register.mjs",(await readFile("src/preview/tracker-register.mjs","utf8")).replace("../core/tracker-csv.mjs","./core/tracker-csv.mjs"));
console.log("Development-only preview built. Do not publish as production.");

for(const slug of ["invoice-calculator","invoice-due-date-calculator","markup-calculator"]){await mkdir("dist/private-preview/"+slug,{recursive:true});await copyFile("src/preview/calculators/"+slug+".html","dist/private-preview/"+slug+"/index.html")}

for(const slug of ["","pdf","word","excel","google-docs","google-sheets"]){const dir="dist/private-preview/invoice-templates"+(slug?"/"+slug:"");await mkdir(dir,{recursive:true});await copyFile("src/preview/templates/"+(slug||"index")+".html",dir+"/index.html")}

// Every private tool shares the same static, keyboard-operable navigation.
// Absolute same-origin paths preserve navigation from nested generated routes.
const privateNav='<details class="workspace-menu"><summary>Tools</summary><nav aria-label="Workspace tools"><a href="/index.html">Quick Create</a><a href="/industry.html">Industry documents</a><a href="/settlements.html">Receipts &amp; credit notes</a><a href="/operations.html">Orders &amp; deliveries</a><a href="/tracker.html">Invoice tracker</a><a href="/invoice-templates/">Templates</a><a href="/invoice-calculator/">Calculators</a></nav></details>';
const htmlPaths=["index.html","industry.html","operations.html","settlements.html","tracker.html",...["invoice-calculator","invoice-due-date-calculator","markup-calculator"].map(x=>x+"/index.html"),...["","pdf","word","excel","google-docs","google-sheets"].map(x=>"invoice-templates/"+(x?x+"/":"")+"index.html")];
for(const path of htmlPaths){const file="dist/private-preview/"+path;let h=await readFile(file,"utf8");if(path==="index.html")h=h.replace("</head>",'<link rel="stylesheet" href="./invoice-styles.css"></head>');if(!h.includes("</header>"))throw Error("Missing workspace header "+path);h=h.replace("</header>",privateNav+"</header>").replace("</head>",'<script type="module" src="/workspace-menu.mjs"></script></head>').replace("<body","<body").replace("<main>","<main id=\"main-content\" tabindex=\"-1\">").replace(/(<body[^>]*>)/,'$1<a class="skip-link" href="#main-content">Skip to main content</a>');await writeFile(file,h);}

 // Render the initial gallery and fictional preview at build time, before JS arrives.
 const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
 const d=templateRows("classic",true),t=templates[0];
 const cards=templates.map(t=>'<button type="button" class="template-card" data-template="'+esc(t.id)+'" aria-pressed="'+(t.id==="classic")+'"><div class="mini-paper '+esc(t.id)+'" aria-hidden="true"><strong>INVOICE</strong><i></i><i></i><b></b><i></i><i></i></div><span>'+esc(t.name)+'</span></button>').join("");
 const paper='<h2>INVOICE</h2>'+d.rows.slice(1).map(r=>'<p>'+esc(r.join(": "))+'</p>').join("")+'<table><thead><tr>'+d.items[0].map(v=>'<th>'+esc(v)+'</th>').join("")+'</tr></thead><tbody>'+d.items.slice(1).map(r=>'<tr>'+r.map(v=>'<td>'+esc(v||" ")+'</td>').join("")+'</tr>').join("")+'</tbody></table><dl>'+d.totals.map(([k,v])=>'<div><dt>'+esc(k)+'</dt><dd>'+esc(v)+'</dd></div>').join("")+'</dl><p>Notes / terms:</p><p class="fictional">'+esc(d.notice)+'</p>';
 const names={docx:"Download blank Word",xlsx:"Download blank Excel",pdf:"Download printable PDF",fillable:"Download fillable PDF",print:"Print blank design"};
 for(const slug of ["","pdf","word","excel","google-docs","google-sheets"]){
 const file="dist/private-preview/invoice-templates"+(slug?"/"+slug:"")+"/index.html";let h=await readFile(file,"utf8");
 const choices=!slug?["docx","xlsx","pdf","fillable","print"]:["word","google-docs"].includes(slug)?["docx"]:["excel","google-sheets"].includes(slug)?["xlsx"]:["pdf","fillable","print"];
 for(const [from,to] of [['id="templateGrid" class="template-grid"></div>','id="templateGrid" class="template-grid">'+cards+'</div>'],['id="templateName"></h2>','id="templateName">'+esc(t.name)+'</h2>'],['id="templateDescription" class="muted"></p>','id="templateDescription" class="muted">'+esc(t.description)+'</p>'],['id="templatePaper" class="template-paper"></article>','id="templatePaper" class="template-paper classic">'+paper+'</article>'],['id="templateActions" class="template-actions"></div>','id="templateActions" class="template-actions">'+choices.map(ext=>'<button type="button" id="download-'+ext+'">'+names[ext]+'</button>').join("")+'</div>']]){
 if(!h.includes(from))throw Error("Missing template anchor "+file+" "+from);h=h.replace(from,to);
 }await writeFile(file,h);
 }

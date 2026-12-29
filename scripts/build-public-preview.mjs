import industryGroups from "../ui-a7s/src/bds/industry-groups.json" with {type:"json"};
import {buildFinalFour,finalFour} from "../src/public/final-four-pages.mjs";
import {featuredTemplates} from "../src/public/template-catalog-html.mjs";
import {intentContent,specialistExample} from "../src/config/intent-content.mjs";
import {industryIntros} from "../src/config/industry-intros.mjs";
import {relatedPages} from "../src/config/planned-links.mjs";
import {makeExampleInvoicePdf} from "../src/preview/example-invoice-pdf.mjs";
import {focusedIndustryPaths,focusedIndustryContent} from "../src/config/focused-industry-content.mjs";
import {coreDocumentPaths} from "../src/config/core-document-content.mjs";
import {receiptPaths} from "../src/config/receipt-content.mjs";
import {makeTrackerXlsx} from "../src/preview/tracker-xlsx.mjs";
import {pdfPaths,xlsxPaths} from "../src/config/format-demand.mjs";
import {makeStructuredBlankPdf} from "../src/preview/structured-pdf.mjs";
import {structuredXlsx} from "../src/preview/structured-export.mjs";
import {taskContent,taskExample} from "../src/config/task-content.mjs";
import {templates,templateRows,blankInvoice,blankSnapshot} from "../src/core/templates.mjs";
import {makeFormulaXlsx} from "../src/preview/exports.mjs";
import {readFile,writeFile,mkdir,copyFile,rm} from "node:fs/promises";
import {resolve,join} from "node:path";
import {profiles,industryRoutes} from "../src/core/industry-config.mjs";
import {priorityContent,priorityDocument} from "../src/config/priority-content.mjs";
import {scopedIndustryGuidance} from "../src/config/industry-content.mjs";
import {structuredDocx} from "../src/preview/structured-export.mjs";
import {makeBlankInvoicePdf} from "../src/preview/pdf.mjs";
import {corePages,industryGuidance} from "../src/config/page-content.mjs";
const routes=JSON.parse(await readFile("src/config/routes.json","utf8")).filter(r=>r.renderer!=="specialized");
const root="dist/public-preview",priv="dist/private-preview";
const privateURL=new URL(process.env.BDS_PRIVATE_PREVIEW_ORIGIN||"http://localhost:4174");
if(privateURL.username||privateURL.password||privateURL.pathname!=="/"||privateURL.search||privateURL.hash||!["http:","https:"].includes(privateURL.protocol)||privateURL.protocol==="http:"&&!["localhost","127.0.0.1"].includes(privateURL.hostname))throw Error("Invalid separate private preview origin");
const origin=privateURL.origin;
const esc=v=>String(v??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;");
const group=r=>r.path.startsWith("/invoice-templates")?"Templates":r.path.startsWith("/invoice/")?"Industry invoices":r.path.startsWith("/estimate/")?"Industry estimates":r.path.startsWith("/quote/")?"Industry quotes":r.path.includes("calculator")?"Calculators":"Business documents";
const groups=["Business documents","Industry invoices","Industry estimates","Industry quotes","Templates","Calculators","En español"];
const directoryDescriptions={
 "/estimate/painting/":"Build a painting estimate from net wall area. Price all planned coats, separate preparation costs and list exclusions. Download a blank Word template.",
 "/estimate/auto-repair/":"Prepare an auto repair estimate with a diagnostic fee, proposed parts and labor, and a separate approval step for work that depends on inspection."
};
function describe(r){const x=industryRoutes.find(i=>i.path===r.path);if(x){const p=profiles[x.industry];const kind=x.kind;return {name:p.name+" "+kind,source:"industry.html",preset:r.path,description:industryIntros[r.id]??directoryDescriptions[r.path]??(focusedIndustryContent[r.path]?.description||intentContent[r.path]?.description||"Create "+kind+" documents for "+p.name.toLowerCase()+" work with "+p.fields.slice(0,2).map(a=>a[1].toLowerCase()).join(" and ")+". Itemize "+p.charges.slice(0,2).map(a=>a[1].toLowerCase()).join(" and ")+"."),guide:scopedIndustryGuidance[r.path]??industryGuidance[x.industry],fields:p.fields.map(a=>a[1]),charges:p.charges.map(a=>a[1]+" ("+a[2]+")"),notice:kind==="invoice"?"Draft invoice; no payment is recorded.":kind==="estimate"?"Estimate only; state assumptions and exclusions.":"Proposed quotation; customer acceptance is not recorded."};}const a=corePages[r.path];if(!a)throw Error("Missing page content "+r.path);return {name:a[0],source:a[1],preset:a[2],description:a[3],guide:a[4],fields:[],charges:[],notice:"Development preview; verify the document before use."};}
const pages=routes.map(r=>({...r,...describe(r),group:group(r)}));
if(pages.length!==80||new Set(pages.map(x=>x.path)).size!==80)throw Error("Invalid frozen route count");
// The specialized pages build their own workspaces. Only the public directory
// combines them with the original document families.
const specializedCards={
 P81:["Detalle servicios y productos, calcule el total y descargue la factura en PDF, Word o Excel.","Spanish invoice generator"],
 P82:["Compare ejemplos de limpieza y diseño y elija una plantilla editable para su trabajo.","Spanish invoice templates"],
 P83:["Registre un pago total o parcial y entregue un comprobante por el importe recibido.","Spanish payment receipt"],
 P85:["Reconcile invoices, payments and credits for one customer. Download a blank workbook or a completed example.","customer statement generator"],
 P86:["See which customers have unpaid invoices across five aging ranges and calculate overdue days.","invoice aging calculator"],
 P84:["Prepare a road freight bill of lading (BOL). Check package counts and weight totals before handover.","shipping freight"]
};
const directoryPages=[...pages,...finalFour.map(([id,path,,name])=>{
 const [description,aliases]=specializedCards[id];
 const spanish=path.startsWith("/es/");
 return {id,name,path,description,aliases,spanish,group:spanish?"En español":"Business documents"};
})];
const groupId=g=>g==="En español"?"espanol":g.toLowerCase().replaceAll(" ","-");
const groupLabel=g=>g==="En español"?'<bdi lang="es-US">En español</bdi>':g;
const navLinks='<a href="/">All tools</a><a href="/invoice-generator/">Invoices</a><a href="/estimate-generator/">Estimates</a><a href="/quote-generator/">Quotes</a><a href="/receipt-generator/">Receipts</a><a href="/invoice-templates/">Templates</a><a href="/invoice-tracker/">Tracker</a>';
const nav='<nav aria-label="Main navigation" class="main-nav">'+navLinks+'</nav><details class="mobile-nav"><summary>Tools</summary><nav aria-label="Mobile navigation">'+navLinks+'</nav></details>';
const directoryNav='<nav class="directory-nav" aria-label="Tool categories">'+groups.map(g=>'<a href="#'+groupId(g)+'">'+groupLabel(g)+' <span>'+directoryPages.filter(x=>x.group===g).length+'</span></a>').join("")+'</nav>';
const popular=[["/invoice-generator/","Create an invoice","Itemize services and calculate totals."],["/rent-receipt/","Record rent received","Printable and editable receipts."],["/estimate-generator/","Prepare an estimate","Set out proposed work and costs."],["/quote-generator/","Create a quotation","State proposed scope and terms."]];
const shell=(title,desc,body)=>'<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex,nofollow"><meta name="referrer" content="no-referrer"><title>'+esc(title)+' | Document Studio</title><meta name="description" content="'+esc(desc)+'"><meta property="og:type" content="website"><meta property="og:site_name" content="Document Studio"><meta property="og:title" content="'+esc(title)+'"><meta property="og:description" content="'+esc(desc)+'"><link rel="stylesheet" href="/site.css"></head><body><a class="skip-link" href="#main-content">Skip to main content</a><header><div class="container brandbar"><a class="brand" href="/">Document Studio</a>'+nav+'</div></header><main class="container" id="main-content" tabindex="-1">'+body+'</main><footer><div class="container">Development preview · No advertising · No indexing · Private editor on a separate origin</div></footer></body></html>';
// Visible breadcrumbs are the source of the structured markup; no executable script.
const breadcrumb=p=>'<nav class="crumb" aria-label="Breadcrumb"><ol itemscope itemtype="https://schema.org/BreadcrumbList"><li itemprop="itemListElement" itemscope itemtype="https://schema.org/ListItem"><a itemprop="item" href="/"><span itemprop="name">All tools</span></a><meta itemprop="position" content="1"></li><li itemprop="itemListElement" itemscope itemtype="https://schema.org/ListItem"><a itemprop="item" href="/#'+esc(groupId(p.group))+'"><span itemprop="name">'+esc(p.group)+'</span></a><meta itemprop="position" content="2"></li><li itemprop="itemListElement" itemscope itemtype="https://schema.org/ListItem" aria-current="page"><span itemprop="name">'+esc(p.name)+'</span><meta itemprop="position" content="3"></li></ol></nav>';
const tile=p=>'<a class="tool" href="'+esc(p.path)+'"'+(p.spanish?' lang="es-US"':'')+(p.aliases?' data-search="'+esc(p.aliases)+'"':'')+'><strong>'+esc(p.name)+'</strong><span>'+esc(p.description)+'</span></a>';
const related=p=>relatedPages(p,directoryPages);
await rm(root,{recursive:true,force:true});await mkdir(root,{recursive:true});
await copyFile("src/public/site.css",root+"/site.css");
await writeFile(root+"/_headers","/*\n  Content-Security-Policy: default-src 'none'; style-src 'self'; img-src 'self' data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'\n  X-Robots-Tag: noindex, nofollow\n  Referrer-Policy: no-referrer\n  X-Content-Type-Options: nosniff\n");
await writeFile(root+"/robots.txt","User-agent: *\nDisallow: /\n");
await writeFile(root+"/404.html",shell("Page not found","This document tool or template was not found.",'<section class="hero"><h1>Page not found</h1><p>This tool or file is unavailable. Return to the directory to choose an existing document tool.</p><a class="primary" href="/">Browse all tools</a></section>'));
await writeFile(priv+"/404.html",'<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex,nofollow"><meta name="referrer" content="no-referrer"><title>Workspace page not found | Document Studio</title><link rel="stylesheet" href="/studio.css"></head><body><main><section class="panel"><h1>Workspace page not found</h1><p>This tool path is unavailable. No document data is loaded on this page.</p><a href="/index.html">Return to Quick Create</a></section></main></body></html>');
await writeFile(priv+"/robots.txt","User-agent: *\nDisallow: /\n");

for(const p of pages){
 const out=root+p.path;await mkdir(out,{recursive:true});
 const title=p.name.charAt(0).toUpperCase()+p.name.slice(1);
 const fields=p.fields.length?'<section><h2>Industry details</h2><ul>'+p.fields.map(v=>'<li>'+esc(v)+'</li>').join("")+'</ul></section>':'';
 const charges=p.charges.length?'<section><h2>Available charge types</h2><ul>'+p.charges.map(v=>'<li>'+esc(v)+'</li>').join("")+'</ul></section>':'';
 const extra=priorityContent[p.path],task=taskContent[p.path],primaryCarpet=p.path==="/estimate/cleaning/";
 let extraHTML="",catalogHTML="";
 if(extra){
  const data=primaryCarpet?specialistExample(p.path):priorityDocument(p.path,true),blank=priorityDocument(p.path,false);
  await writeFile(out+"/blank-template.docx",structuredDocx(blank));
  const detailRows=data.rows.slice(1).map(r=>'<div><dt>'+esc(r[0])+'</dt><dd>'+esc(r[1])+'</dd></div>').join("");
  const table=data.items.length?'<table><thead><tr>'+data.items[0].map(v=>'<th scope="col">'+esc(v)+'</th>').join("")+'</tr></thead><tbody>'+data.items.slice(1).map(row=>'<tr>'+row.map(v=>'<td>'+esc(v)+'</td>').join("")+'</tr>').join("")+'</tbody></table>':"";
  const exampleBox=primaryCarpet?'<div class="sample specialist-example" id="carpet-cleaning-example">':'<div class="sample">';
  const directoryCase='<div class="sample"><p class="eyebrow">FICTIONAL EXAMPLE</p><h2>Which file would a repair shop use?</h2><p>A technician takes a blank <a href="/invoice-templates/pdf/">PDF</a> to a job without a laptop. Back at the desk, the shop can calculate parts and labor in the <a href="/invoice-templates/excel/">Excel workbook</a>. For a long repair description with an agreed price, pick an <a href="/invoice-templates/word/">editable Word layout</a>.</p></div>';
  const worked=p.path==="/invoice-templates/"?directoryCase:exampleBox+'<p class="eyebrow">FICTIONAL EXAMPLE</p><h2>'+esc(primaryCarpet?intentContent[p.path].exampleTitle:data.rows[0][1])+'</h2><dl>'+detailRows+'</dl>'+table+'<dl>'+data.totals.map(r=>'<div><dt>'+esc(r[0])+'</dt><dd>'+esc(r[1])+'</dd></div>').join("")+'</dl><p class="small">'+esc(data.notice)+'</p></div>';
  extraHTML='<section class="priority">'+worked+'<div class="sample"><h2>Download a blank Word template</h2><p>'+(p.path==="/invoice/roofing/"?"Use this blank Word file to invoice a roofing job. Check the roof address, measured area and waste allowance against the signed work order. In the bookshop example, using the shingle quantity for labor would add 100 extra square feet at $1.75 each. Check the Word total for that $175 error.":p.path==="/quote/roofing/"?"Use this blank Word file to propose a roofing job. Put the valid-until date and terms beside the workshop offer. The $4,680 covers shingles, installation and one debris load. If the owner wants new gutters, show a separate option so the two offers are easy to compare.":"DOCX · Manual totals · No sign-up")+'</p><a class="primary" download href="'+esc(p.path+'blank-template.docx')+'">Download blank Word</a><h2 class="section-space">'+esc(extra.heading||"How to complete the document")+'</h2><ol>'+extra.steps.map(v=>'<li>'+esc(v)+'</li>').join("")+'</ol>'+(extra.source?'<p class="small">Further reading · <a href="'+esc(extra.source)+'" rel="noreferrer">'+esc(extra.label)+'</a></p>':'')+'</div></section><section class="questions">'+(extra.faq.length===1?'':'<h2>Common questions</h2>')+extra.faq.map(([q,a])=>'<details><summary>'+esc(q)+'</summary><p>'+esc(a)+'</p></details>').join("")+(extra.links?'<p>'+extra.links.map(([name,path])=>'<a href="'+esc(path)+'">'+esc(name)+'</a>').join(" · ")+'</p>':"")+'</section>';
 }
 if(pdfPaths.includes(p.path)){
  const blank=priorityDocument(p.path,false);
  const generalOffer=p.path==="/estimate-generator/"||p.path==="/quote-generator/";
  const compactTowing=p.path==="/invoice/towing/";
  for(const paper of ["letter","a4"]){
   const coreLetter=paper==="letter"&&(generalOffer||p.path==="/invoice-generator/");
   await writeFile(out+"/blank-"+paper+".pdf",makeStructuredBlankPdf(blank,{paper,compactFields:p.group.startsWith("Industry ")||coreLetter||compactTowing,towingForm:compactTowing,compactFieldGap:coreLetter||compactTowing?15:7}));
  }
  const fieldsCopy=generalOffer?"Printable with fields for validity, scope, terms and blank item rows.":"Printable, industry-specific fields and blank item rows.";
  extraHTML+='<section class="group"><h2>Download a blank '+esc(p.name)+' PDF template</h2><p>'+fieldsCopy+' Amounts are manual; this is not a fillable form. Use the editor to calculate and print a completed document.</p><div class="tools">'+["letter","a4"].map(paper=>'<a class="tool" download href="'+esc(p.path+"blank-"+paper+".pdf")+'"><strong>Download blank '+(paper==="letter"?"US Letter":"A4")+' PDF</strong><span>Print and complete by hand</span></a>').join("")+'</div></section>';
 }
 if(xlsxPaths.includes(p.path)){
  await writeFile(out+"/blank-template.xlsx",structuredXlsx(priorityDocument(p.path,false)));
  extraHTML+='<section class="group"><h2>Download a blank '+esc(p.name)+' Excel template</h2><p>Editable XLSX with task-specific fields and item rows. This is a manual worksheet, not an automatic calculation workbook. Use the private editor for precise totals.</p><a class="primary" download href="'+esc(p.path+"blank-template.xlsx")+'">Download blank Excel template</a></section>';
 }
 if(p.path==="/invoice-templates/"){
  const formats=[["PDF","/invoice-templates/pdf/","/invoice-templates/pdf/printable-letter.pdf","Print blank PDF","Blank printable US Letter; separate fillable A4 and Letter options."],["Word","/invoice-templates/word/","/invoice-templates/word/invoice-classic.docx","Download Classic DOCX","Twelve original editable layouts; manual amounts."],["Excel","/invoice-templates/excel/","/invoice-templates/excel/invoice-template.xlsx","Download formula XLSX","Five USD item rows; formula limits apply."],["Google Docs","/invoice-templates/google-docs/","/invoice-templates/google-docs/blank-template.docx","Download importable DOCX","Import into Docs yourself; not a native shared Google document."],["Google Sheets","/invoice-templates/google-sheets/","/invoice-templates/google-sheets/invoice-template.xlsx","Download importable XLSX","Import and verify formulas; not a native shared Sheet."]];
  const formatsHTML='<section class="group directory-formats" id="by-format"><h2>Browse invoice templates by file format</h2><div class="tools">'+formats.map(([name,path,file,label,desc])=>'<article class="tool"><h3><a href="'+path+'">'+name+'</a></h3><p>'+desc+'</p><a class="secondary" download href="'+file+'">'+label+'</a><a href="'+path+'">View all '+name+' options</a></article>').join("")+'</div></section>';
  const industries=pages.filter(x=>x.group==="Industry invoices");
  const serviceGroups=industryGroups.map(({label,slugs})=>[label,slugs]);
  const seen=serviceGroups.flatMap(x=>x[1]);if(seen.length!==industries.length||new Set(seen).size!==industries.length||!industries.every(x=>seen.includes(x.path.split("/")[2])))throw Error("Incomplete industry directory");
  const industryHTML='<section class="group" id="by-industry"><h2>Browse invoice templates by industry</h2><p>Choose the industry for its own blank Word file, original example, fields and local generator. Download the blank file without entering personal details.</p><div class="industry-directory">'+serviceGroups.map(([name,slugs])=>'<details><summary>'+esc(name)+' <span>'+slugs.length+'</span></summary><div class="directory-list">'+slugs.map(slug=>{const x=industries.find(v=>v.path==="/invoice/"+slug+"/");return '<div><a href="'+esc(x.path)+'">'+esc(x.name)+'</a><a download href="'+esc(x.path+"blank-template.docx")+'">Blank DOCX</a></div>'}).join("")+'</div></details>').join("")+'</div></section>';
  catalogHTML=featuredTemplates(new Set(pages.map(page=>page.path)),origin);
  extraHTML='<nav class="directory-jump" aria-label="Template categories"><a class="secondary" href="#by-format">By file format</a><a class="secondary" href="#by-industry">By industry</a><a class="secondary" href="/invoice-templates/word/">12 Word designs</a></nav>'+formatsHTML+industryHTML+extraHTML;
 }
 if(p.path==="/invoice-templates/pdf/"){
  for(const paper of ["letter","a4"])for(const interactive of [true,false])await writeFile(out+"/"+(interactive?"fillable":"printable")+"-"+paper+".pdf",makeBlankInvoicePdf({paper,interactive}));
  extraHTML+='<section class="group" id="blank-pdf-invoices"><h2>Free blank PDF invoice downloads</h2><p>Choose a standard paper size. Fillable PDFs have 37 editable text fields, including business and customer details, five line items, totals and payment terms. Enter totals manually; no account, upload or automatic calculation is required.</p><div class="tools">'+["letter","a4"].flatMap(paper=>[true,false].map(interactive=>'<a class="tool" download href="'+esc(p.path+(interactive?"fillable":"printable")+"-"+paper+".pdf")+'"><strong>Download '+(interactive?"fillable":"printable")+' '+(paper==="letter"?"US Letter":"A4")+' PDF</strong><span>Blank invoice · '+(interactive?"Type in a compatible PDF reader":"Print and fill by hand")+'</span></a>')).join("")+'</div><p class="small">Save your completed copy locally and verify amounts and print preview. This is a standard shared layout.</p></section>';
 }
 if(p.path==="/invoice-templates/pdf/"){
  for(const paper of ["letter","a4"])await writeFile(out+"/example-"+paper+".pdf",makeExampleInvoicePdf(paper).bytes);
  extraHTML+='<section class="group" id="pdf-examples"><h2>Sample invoice PDF — fictional example</h2><p>See a completed invoice with itemized service and material charges, allocated discount and tax. The example is marked fictional and is not an issued invoice. Use a blank file for real business details.</p><div class="tools">'+["letter","a4"].map(paper=>'<a class="tool" download href="'+esc(p.path+"example-"+paper+".pdf")+'"><strong>Download sample '+(paper==="letter"?"US Letter":"A4")+' PDF</strong><span>Fictional example only · USD '+esc(makeExampleInvoicePdf(paper).snapshot.total)+'</span></a>').join("")+'</div></section>';
 }
 if(p.path==="/invoice-generator/")extraHTML+='<section class="group"><h2>Recurring invoices and pre-send checks</h2><p>For repeat work, save an invoice in the local document library. Choose weekly, monthly or quarterly under Recurring invoices. Open the editor when the next draft is due, then check the dates and assign a new number. Nothing is sent in the background.</p><p>Reuse charges to bring back saved rates in the same currency. Review the invoice checklist for missing customer details, duplicate numbers, unusual dates, zero totals, payment instructions and sample text.</p></section>';
 if(task){
  if(p.path==="/invoice-tracker/"){
   extraHTML+='<section class="group"><h2>Client payment tracker</h2><p>Search for a customer, select the billing month and check the currency. Compare net receipts with open balances before recording another payment. For example, a $500 invoice with $200 received and $50 refunded has $350 left to pay.</p><div class="report-links"><a href="/statement-of-account-template/">Prepare a statement of account</a><a href="/accounts-receivable-aging-report/">Review overdue balances by age</a></div><h3>Review customer balances before sending a reminder</h3><p>In the private tracker, open Customers &amp; statements and choose one customer, business and currency. Set a date range to download a customer statement in PDF or Excel. A payment received in March against a February invoice reduces the March opening balance through the payment row.</p><p>The accounts receivable aging report groups open balances by days past due. Select a group, open a ledger and review the payment reminder email before copying it. No email is sent automatically. Filter by issue month to download invoice PDFs and receipts together. Entries without an original document include a summary.</p><h3>Generate a batch from a spreadsheet</h3><p>For new single-charge invoices, open the bulk invoice generator in the tracker. Upload a CSV or the Invoice Register workbook, map the seven columns and preview the rows. Use a shared description and download up to 100 individual PDFs in a ZIP. Importing already-issued records is a separate action.</p></section>';
   await writeFile(out+"/invoice-tracker-template.xlsx",makeTrackerXlsx());
   extraHTML+='<section class="group"><h2>Free Excel invoice tracker template</h2><p>Download an editable USD workbook for up to 100 invoices, with automatic outstanding, overpayment and due-date status calculations. Enter actual net credits, partial payments and refunds; formulas flag invalid inputs. Import into Google Sheets and verify recalculation. This separate manual tracker does not synchronize with the private ledger.</p><a class="primary" download href="/invoice-tracker/invoice-tracker-template.xlsx">Download invoice tracker XLSX</a></section>';
  }
  if(p.path==="/invoice-templates/word/"){
   for(const t of templates)await writeFile(out+"/invoice-"+t.id+".docx",structuredDocx(templateRows(t.id,false),t));
   extraHTML+='<section class="group"><h2>Download twelve editable Word designs</h2><div class="tools">'+templates.map(t=>'<a class="tool" download href="'+esc(p.path+"invoice-"+t.id+".docx")+'"><strong>Download '+esc(t.name)+' Word</strong><span>'+esc(t.description)+'</span></a>').join("")+'</div></section>';
  }
  if(["/invoice-templates/excel/","/invoice-templates/google-sheets/"].includes(p.path)){
   await writeFile(out+"/invoice-template.xlsx",makeFormulaXlsx(blankInvoice(),blankSnapshot()));
   if(p.path==="/invoice-templates/google-sheets/")extraHTML+='<section class="group"><h2>Blank workbook specifications</h2><p>Five item rows, USD, fixed formula layout. No account required. Verify formulas and print layout in your spreadsheet application.</p><a href="#formula-workbook-download">Back to the formula workbook download</a></section>';
   else extraHTML+='<section class="group"><h2>Download a blank calculation workbook</h2><p>This Excel invoice template uses .xlsx. Legacy .xls files are unavailable. Five item rows, USD, fixed formula layout. No account required. Verify formulas and print layout in your spreadsheet application.</p><a class="primary" download href="'+esc(p.path+"invoice-template.xlsx")+'">Download blank XLSX</a></section>';
  }
  extraHTML+='<section class="priority"><div class="sample"><p class="eyebrow">ILLUSTRATIVE EXAMPLE / FORMAT DETAILS</p><h2>'+esc(task.title)+'</h2><dl>'+taskExample(p.path).map(([k,v])=>'<div><dt>'+esc(k)+'</dt><dd>'+esc(v)+'</dd></div>').join("")+'</dl><p class="small">Illustrative information only; no real transaction is created.</p></div><div class="sample"><h2>How to use it</h2><ol>'+task.steps.map(v=>'<li>'+esc(v)+'</li>').join("")+'</ol></div></section><section class="questions"><h2>Common questions</h2>'+task.faq.map(([q,a])=>'<details><summary>'+esc(q)+'</summary><p>'+esc(a)+'</p></details>').join("")+'<p>'+task.links.map(([n,url])=>'<a href="'+esc(url)+'">'+esc(n)+'</a>').join(" · ")+'</p></section>';
 }
 if(primaryCarpet){
  const {companion}=intentContent[p.path];
  const plannedTotal=priorityDocument(p.path,true).totals.find(([name])=>name==="Total")?.[1];
  if(!plannedTotal)throw Error("Missing room and window estimate total");
  extraHTML+='<section class="group" id="receipt-example"><p class="eyebrow">FICTIONAL ESTIMATE EXAMPLE</p><h2>'+esc(companion.title)+'</h2><p>'+esc(companion.scope)+'</p><p><strong>Proposed subtotal: '+esc(plannedTotal)+'</strong></p><p>'+esc(companion.boundary)+'</p><a href="/invoice/cleaning/#receipt-example">See this scenario after the visit</a></section>';
 }
 const exampleLink={
  "/invoice/rental/":{id:"monthly-rent-example",primary:"Monthly rent example",other:"Equipment rental example"},
  "/estimate/cleaning/":{id:"carpet-cleaning-example",primary:"Carpet cleaning example",other:"Room and window estimate example"}
 }[p.path];
 if(intentContent[p.path]&&!primaryCarpet){const d=specialistExample(p.path);const feature='<section class="group specialist-example"'+(exampleLink?' id="'+exampleLink.id+'"':"")+'><h2>'+esc(intentContent[p.path].exampleTitle)+'</h2><p>Fictional example, not a real transaction or recommended rates.</p><div class="sample"><dl>'+d.rows.slice(1).map(([k,v])=>'<div><dt>'+esc(k)+'</dt><dd>'+esc(v)+'</dd></div>').join("")+'</dl><table><thead><tr>'+d.items[0].map(v=>'<th scope="col">'+esc(v)+'</th>').join("")+'</tr></thead><tbody>'+d.items.slice(1).map(row=>'<tr>'+row.map(v=>'<td>'+esc(v)+'</td>').join("")+'</tr>').join("")+'</tbody></table><dl>'+d.totals.map(([k,v])=>'<div><dt>'+esc(k)+'</dt><dd>'+esc(v)+'</dd></div>').join("")+'</dl><p class="small">'+esc(d.notice)+'</p></div></section>';
   extraHTML=p.path==="/invoice/rental/"?feature+extraHTML:extraHTML+feature;
 }

 const fastEntry=!!extra,hasPdf=pdfPaths.includes(p.path),hasExcel=xlsxPaths.includes(p.path);
 const exampleLinks=exampleLink
  ?'<a class="secondary" href="#'+exampleLink.id+'">'+esc(exampleLink.primary)+'</a><a class="secondary" href="#receipt-example">'+esc(exampleLink.other)+'</a>'
  :'<a class="secondary" href="#receipt-example">View example</a>';
 const wordShortcut=({P10:"Download rent receipt (Word)",P14:"Download DOCX for Google Docs",P75:"Download commercial invoice (Word)"})[p.id];
 const receiptActions=fastEntry?'<div class="receipt-actions"><a class="secondary" href="#blank-word">Blank Word template</a>'+(hasPdf?'<a class="secondary" href="#blank-pdf">Printable PDF templates</a>':"")+(hasExcel?'<a class="secondary" href="#blank-excel">Excel template</a>':"")+exampleLinks+'</div>':"";
 if(fastEntry&&!primaryCarpet)extraHTML=extraHTML.replace('<section class="priority">','<section class="priority" id="receipt-example">');
 if(fastEntry)extraHTML=extraHTML.replace('<h2>Download a blank Word template</h2>','<h2 id="blank-word">Download a blank Word template</h2>').replace('<h2>Download a blank '+esc(p.name)+' PDF template</h2>','<h2 id="blank-pdf">Download a blank '+esc(p.name)+' PDF template</h2>').replace('download href="'+esc(p.path+"blank-template.xlsx")+'"','id="blank-excel" download href="'+esc(p.path+"blank-template.xlsx")+'"');
 const privateLink='<a class="'+(["/invoice-templates/","/invoice-templates/pdf/","/invoice-templates/google-sheets/"].includes(p.path)?"secondary":"primary")+'" rel="noreferrer" href="'+esc(origin+p.path)+'">Open private tool</a>';
 const heroActions=p.path==="/invoice-templates/"
  ?'<div class="receipt-actions"><a class="primary" href="#by-format">Browse templates by format</a><a class="secondary" href="#by-industry">Browse templates by industry</a>'+privateLink+'</div>'
  :p.path==="/invoice-templates/pdf/"
  ?'<div class="receipt-actions"><a class="primary" download href="/invoice-templates/pdf/example-letter.pdf">Download sample PDF (US Letter)</a><a class="secondary" href="#pdf-examples">See both sample sizes</a><a class="secondary" href="#blank-pdf-invoices">Blank and fillable PDFs</a>'+privateLink+'</div>'
   :p.path==="/invoice-templates/google-sheets/"
  ?'<div class="receipt-actions"><a class="primary" id="formula-workbook-download" download href="/invoice-templates/google-sheets/invoice-template.xlsx">Download formula XLSX</a>'+privateLink+'</div>'
  :wordShortcut?'<div class="receipt-actions"><a class="primary" download href="'+esc(p.path+'blank-template.docx')+'">'+wordShortcut+'</a>'+privateLink.replace('class="primary"','class="secondary"')+receiptActions.replace('<div class="receipt-actions">','').replace('Blank Word template',p.id==="P14"?"Import instructions":"Word template guide")
 :privateLink+receiptActions;
 const pageDescription=({
  P43:"Prepare a monthly rent invoice for a tenant. Identify the unit, lease and month, then enter the rent for one billing period. Equipment hire has a separate worked example below.",
  P45:"Make a towing invoice online or print a blank PDF for the truck. Record the vehicle, pickup, destination, hook-up fee, mileage and storage days. An editable Word form is also available."
 })[p.id]??extra?.pageDescription??intentContent[p.path]?.pageDescription??p.description;
 const heading=p.id==="P75"?"Commercial Invoice Template for Word & Online Generator":extra?.title||task?.title||title;
 const body=breadcrumb(p)+'<section class="hero'+(catalogHTML?' bds-catalog-intro':'')+'"><p class="eyebrow">'+esc(p.group.toUpperCase())+'</p><h1>'+esc(heading)+'</h1><p>'+esc(pageDescription)+'</p>'+(p.id==="P25"?'<p><a href="/invoice/construction/">Calculate a progress payment with retainage</a></p>':'')+heroActions+'<p class="small">Development preview. Opens the isolated workspace. No document data is passed in the link.</p></section>'+catalogHTML+'<div class="details"><section><h2>How to use this tool</h2><p>'+esc(p.guide)+'</p><p>'+esc(p.notice)+'</p></section>'+fields+charges+'</div>'+extraHTML+'<section class="group"><h2>Related tools</h2><div class="tools">'+related(p).map(tile).join("")+'</div></section>';
 await writeFile(out+"/index.html",shell(heading,pageDescription,body));
 if(p.source){
  const dir=priv+p.path;await mkdir(dir,{recursive:true});let h=await readFile(priv+"/"+p.source,"utf8");
  const prefix="../".repeat(p.path.split("/").filter(Boolean).length);
  h=h.replace(/(href|src)="\.\//g,'$1="'+prefix);
  if(p.preset!==null)h=h.replace(/<body(?=[\s>])/,'<body data-preset="'+esc(p.preset)+'"');
  await writeFile(dir+"/index.html",h);
 }
}
await buildFinalFour({root,priv,origin});

// Index actual download links after all page families have rendered. Keep
// format aliases on directory cards only, never on related-page links.
const formatTerms={docx:"Word DOCX",xlsx:"Excel XLSX",pdf:"PDF"};
const directoryCards=await Promise.all(directoryPages.map(async page=>{
 const html=await readFile(root+page.path+"index.html","utf8");
 const terms=new Set();
 for(const [tag] of html.matchAll(/<a\b[^>]*>/gi)){
  if(!/\sdownload(?:\s|=|>)/i.test(tag))continue;
  const ext=tag.match(/\shref="[^"]*\.(docx|xlsx|pdf)"/i)?.[1]?.toLowerCase();
  if(ext)terms.add(formatTerms[ext]);
 }
 return {...page,aliases:[page.aliases,...terms].filter(Boolean).join(" ")};
}));
await writeFile(root+"/index.html",shell("Free Invoice, Estimate & Receipt Makers","Create invoices, estimates, quotes and receipts in your browser. Browse editable business templates and calculators without signing up.",'<section class="hero home-hero"><p class="eyebrow">BUSINESS DOCUMENT TOOLS</p><h1>Free business document tools</h1><p>Create invoices, receipts, estimates and quotations. Download blank templates or edit business details locally in the private workspace.</p><div class="home-actions"><a class="primary" href="/invoice-generator/">Create an invoice</a><a class="secondary" href="/invoice-templates/">Browse templates</a></div><p class="trust-line">'+directoryPages.length+' tools · Local editing · No account required</p></section><section class="group"><h2>Start with a common task</h2><div class="quick-grid">'+popular.map(([path,title,desc])=>'<a class="quick-card" href="'+path+'"><strong>'+title+'</strong><span>'+desc+'</span></a>').join("")+'</div></section><section class="group category-index"><h2>Browse by category</h2>'+directoryNav+'</section>'+groups.map(g=>'<section class="group directory-group" id="'+groupId(g)+'"><div class="group-head"><h2>'+groupLabel(g)+'</h2><span>'+directoryCards.filter(x=>x.group===g).length+(g==='En español'?' herramientas':' tools')+'</span></div><div class="tools">'+directoryCards.filter(x=>x.group===g).map(tile).join("")+'</div></section>').join("")));
// V15 §§24.2/24.4: the three US-Spanish targets have no per-query metrics; keep all four outside the historical keyword totals.
const finalFourIntent={P81:"generador de facturas gratis",P82:"plantillas de facturas",P83:"generador de recibos de pago",P84:"bill of lading generator",P85:"statement of account template",P86:"accounts receivable aging report"};
await writeFile("dist/page-routing-audit.json",JSON.stringify([...pages,...finalFour.map(([id,path])=>({id,path,primaryIntent:finalFourIntent[id],indexPlan:"hold"}))].map(p=>({id:p.id,path:p.path,primaryIntent:p.primaryIntent,indexPlan:p.indexPlan,privateTool:true,publicPreview:true,indexable:false,priorityContent:!!priorityContent[p.path],taskContent:!!taskContent[p.path]})),null,2));
console.log("Built "+(pages.length+finalFour.length)+" separate public and private preview routes. All non-indexable.");

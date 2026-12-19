import {mkdir,readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {compileIndustry,industryRows} from "../core/industry.mjs";
import {bookkeeperRoute,bookkeeperProfile,sampleBookkeeperInvoice} from "../core/bookkeeper-invoice.mjs";
import {structuredDocx,structuredXlsx} from "../preview/structured-export.mjs";
import {makeStructuredBlankPdf} from "../preview/structured-pdf.mjs";

export const bookkeeperPreviewMetadata=Object.freeze({
 id:"P73",researchId:"P73-MONTHLY-CLOSE-20261219",path:bookkeeperRoute.path,primaryIntent:"bookkeeping invoice template",indexable:false
});
const title="Bookkeeping Invoice Template";
const description="Invoice a bookkeeping client for the monthly close and approved work outside that scope. Separate fixed fees, catch-up work and hourly charges.";
const parts=bookkeeperRoute.path.split("/").filter(Boolean);
export function bookkeeperBlank(){
 return {
  rows:[["Document","Bookkeeping invoice"],...["Invoice number","Service provider","Client","Issue date","Due date","Currency",
   ...bookkeeperProfile.fields.map(field=>field[1]),"Scope / included work"].map(label=>[label,""])],
  items:[["Item / charge","Qty","Unit","Unit price","Tax %","Gross"],["","","","","",""],["","","","","",""],["","","","","",""]],
  totals:[["Subtotal",""],["Discount",""],["Tax",""],["Total",""]],
  xlsxWrapDescriptions:bookkeeperProfile.xlsxWrapDescriptions,notes:"",notice:"Blank service billing document. Manual amounts. Does not examine books, file taxes or perform an audit."
 };
}
function exampleSection(data,draft,esc){
 const path=bookkeeperRoute.path,total=data.totals.find(([label])=>label==="Total")?.[1]||"";
 return '<section class="group" id="monthly-close-example"><h2>A $250 close and a $120 exception</h2><p>Fictional example: you finished November for Marigold Workshop. Its monthly package covered reconciliation and a close checklist. The client separately approved clearing a backlog of uncategorized September transactions. The September label identifies the records worked on; it does not move the invoice or its issue date back to September.</p>'+
 '<div class="sample"><p><strong>Service period:</strong> '+esc(draft.fields.start)+" to "+esc(draft.fields.end)+'</p><table><caption>Example billing for a monthly close and extra work</caption><thead><tr><th scope="col">Work</th><th scope="col">Billing basis</th><th scope="col">Amount before tax</th></tr></thead><tbody>'+
 '<tr><th scope="row">'+esc(draft.lines[0].description)+'</th><td>Agreed fixed fee</td><td>'+esc("USD "+draft.lines[0].gross)+'</td></tr>'+
 '<tr><th scope="row">'+esc(draft.lines[1].description)+'</th><td>'+esc(draft.lines[1].quantity+" hours × USD "+draft.lines[1].price)+'</td><td>'+esc("USD "+draft.lines[1].gross)+'</td></tr></tbody>'+
 '<tfoot><tr><th scope="row" colspan="2">Example total before tax</th><td>'+esc(total)+'</td></tr></tfoot></table></div>'+
 '<p>If clearing that backlog had already been included in the November fee, it would belong in the package description, not on a second payable line. The figures are fictional. They do not recommend a price, tax treatment or payment term.</p><p><a download href="'+esc(path+"example-monthly-close.docx")+'">Download fictional Word example</a> · <a download href="'+esc(path+"example-monthly-close.xlsx")+'">Download fictional Excel example (snapshot)</a></p></section>';
}
function article(origin,example,draft,esc){
 const path=bookkeeperRoute.path,workspace=esc(origin.replace(/\/$/,"")+path),asset=name=>esc(path+name);
 return '<nav aria-label="Breadcrumb"><a href="/">Document tools</a> / <span>'+esc(title)+'</span></nav>'+
 '<section class="hero"><p class="eyebrow">MONTH-END CLIENT BILLING</p><h1>'+esc(title)+'</h1><p>One sentence should explain the bill: what the monthly package covers, and what the client approved separately. Use the service dates, a fixed fee, and actual extra hours. No account is needed to download the files.</p><a class="primary" aria-label="Open bookkeeping invoice generator" rel="noreferrer" href="'+workspace+'">Open private tool</a> <a class="secondary" href="#monthly-close-example">See the worked example</a></section>'+
 exampleSection(example,draft,esc)+
 '<section class="group"><h2>Draw the line around the monthly close</h2><p>Start with the service window shown in the engagement. List the deliverable the client recognizes, such as reconciliations and the close checklist. Use the agreed package amount on one line rather than adding each included bank or card reconciliation as a separate charge. The <cite>U.S. Bureau of Labor Statistics, Bookkeeping, Accounting, and Auditing Clerks</cite> provides context on recording financial information and reconciling differences; it does not establish an invoice price or scope.</p>'+
 '<h3>Set apart backlog work without exposing the books</h3><p>Use a catch-up project line if a single fee was agreed in advance, or approved extra hours if the engagement calls for hourly work. Name the affected period and a short approval or work reference; do not enter both for the same work. Keep source records in your own accounting system. The <cite>Internal Revenue Service, What Kind of Records Should I Keep?</cite> gives examples of supporting invoices and receipts; this tool creates a bill for services, not the supporting ledger.</p>'+
 '<p>Give the client enough detail to approve the extra work without including passwords, account numbers, payroll data, customer transactions, or extracts from the books. This generator does not import bank feeds, reconcile records, run payroll, file taxes, perform an audit, or transfer funds.</p></section>'+
 '<section class="group" id="blank-bookkeeping-files"><h2>Choose the blank file that suits your client</h2><p>Word is an editable document; Excel is a manual billing sheet and the PDF is a printable blank. Choose the private generator to calculate totals from the entered fees and hours, and make an actual filled document.</p>'+
 '<p><a download href="'+asset("blank-template.docx")+'">Blank Word DOCX</a> · <a download href="'+asset("blank-template.xlsx")+'">Blank Excel XLSX (manual)</a> · <a download href="'+asset("blank-letter.pdf")+'">Blank US Letter PDF</a> · <a download href="'+asset("blank-a4.pdf")+'">Blank A4 PDF</a></p></section>'+
 '<section class="group"><h2>Bookkeeping package or a different type of invoice?</h2><p>The <a href="/invoice/consulting/">consulting invoice</a> is for advisory work or project milestones; the <a href="/invoice/hourly/">hourly invoice</a> is for time-based billing across trades. Use this bookkeeping template when a fixed monthly closing period and separately approved clean-up hours have to be visible on the same client bill.</p></section>';
}
export async function buildBookkeeperPages({publicRoot,privateRoot,origin,shell,esc}){
 const publicDir=join(publicRoot,...parts),privateDir=join(privateRoot,...parts);
 await Promise.all([mkdir(publicDir,{recursive:true}),mkdir(privateDir,{recursive:true})]);
 const draft=compileIndustry(sampleBookkeeperInvoice()),data=industryRows(draft),blank=bookkeeperBlank();
 const html=shell(title,description,article(origin,data,draft,esc));
 if(!/<meta\b[^>]+name="robots"[^>]+content="[^"]*\bnoindex\b/i.test(html))throw Error("P73 must remain noindex.");
 const workspace=await readFile(join(privateRoot,"industry.html"),"utf8");
 if(!/<body(?:\s|>)/.test(workspace)||!/<meta\b[^>]+name="robots"[^>]+noindex/i.test(workspace))throw Error("Missing validated industry workspace.");
 const prefix="../".repeat(parts.length),privateHtml=workspace.replace(/(href|src)="\.\//g,'$1="'+prefix).replace(/<body(?=[\s>])/,'<body data-preset="'+esc(bookkeeperRoute.path)+'"');
 await Promise.all([
  writeFile(join(publicDir,"index.html"),html),writeFile(join(privateDir,"index.html"),privateHtml),
  writeFile(join(publicDir,"blank-template.docx"),structuredDocx(blank)),
  writeFile(join(publicDir,"blank-template.xlsx"),structuredXlsx(blank)),
  writeFile(join(publicDir,"blank-letter.pdf"),makeStructuredBlankPdf(blank,{paper:"letter",compactFields:true})),
  writeFile(join(publicDir,"blank-a4.pdf"),makeStructuredBlankPdf(blank,{paper:"a4",compactFields:true})),
  writeFile(join(publicDir,"example-monthly-close.docx"),structuredDocx(data)),
  writeFile(join(publicDir,"example-monthly-close.xlsx"),structuredXlsx(data))
 ]);
}

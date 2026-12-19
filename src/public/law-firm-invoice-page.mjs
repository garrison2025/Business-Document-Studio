import {mkdir,readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {compileIndustry,industryRows} from "../core/industry.mjs";
import {lawFirmExample,lawFirmRoute} from "../core/law-firm-invoice.mjs";
import {structuredDocx,structuredXlsx} from "../preview/structured-export.mjs";
import {makeStructuredBlankPdf} from "../preview/structured-pdf.mjs";

const title="Law Firm Invoice Template";
const description="Create an invoice for completed legal services. Itemize billable time and firm-paid expenses under a matter code. Download Word, Excel or printable PDF.";
const path=lawFirmRoute.path;
export function lawFirmBlank(){
 return {
  rows:[["Document","Law firm invoice"],...["Invoice number","Firm","Bill to","Issue date","Due date","Currency","Matter code","Service period start","Service period end","Billing approval reference"].map(label=>[label,""])],
  items:[["Item / charge","Qty","Unit","Unit price","Tax %","Gross"],...Array.from({length:3},()=>Array(6).fill(""))],
  totals:[["Subtotal",""],["Discount",""],["Tax",""],["Total",""]],notes:"",
  notice:"Blank worksheet. Use only for completed services or billable firm-paid expenses; no payment or trust balance is recorded."
 };
}
function article(origin,draft,esc){
 const local=esc(origin.replace(/\/$/,"")+path),file=f=>esc(path+f);
 const gross=draft.totals.find(([label])=>label==="Total")[1];
 const [time,expense]=draft.items.slice(1);
 return '<nav aria-label="Breadcrumb"><a href="/">Document tools</a> / <span>Law firm invoicing</span></nav>'+
 '<section class="hero"><p class="eyebrow">BILL COMPLETED LEGAL WORK</p><h1>'+title+'</h1><p>'+description+'</p><a class="primary" rel="noreferrer" href="'+local+'">Open private tool</a> <a class="secondary" href="#blank-law-firm-files">Get a blank form</a><p class="small">No sign-in. Nothing is sent. Only enter descriptions approved for client billing.</p></section>'+
 '<section class="group" id="law-firm-reconciliation"><h2>Reconcile one matter before issuing the invoice</h2><p>Start with the short matter code that the recipient already recognizes; use that same code on the time review, the receipt list and the bill. Separate the period of completed work from the issue and due dates. An invoice number identifies this bill, not the entire matter.</p>'+
 '<div class="sample"><table><caption>Fictional review of MAT-014, before tax</caption><thead><tr><th scope="col">Approved entry</th><th scope="col">How billed</th><th scope="col">Amount</th></tr></thead><tbody>'+
 '<tr><th scope="row">T-07 · completed review</th><td>'+esc(time[1])+' hours × '+esc(time[3])+'</td><td>USD '+esc(time[5])+'</td></tr>'+
 '<tr><th scope="row">EX-09 · records copy paid by firm</th><td>One reimbursable expense</td><td>USD '+esc(expense[5])+'</td></tr>'+
 '</tbody><tfoot><tr><th scope="row" colspan="2">Invoice total</th><td>'+esc(gross)+'</td></tr></tfoot></table></div>'+
 '<p>The 2.5 hours are already approved for billing. The $30 represents a separate expense the firm already paid, not time, a payment from the client or cash held for the client. The rate and expense are invented for this example.</p></section>'+
 '<section class="group"><h2>What to include, and what to leave out</h2><ol><li><strong>Work:</strong> Record approved hours and rate, or enter an earned flat fee as its own line. Describe the completed service in brief client-facing language. The editor does not round recorded time or determine what is billable.</li><li><strong>Costs:</strong> Use one line for each billable expense the firm paid. Enter a short receipt reference, not a file attachment. Check it has not already been reimbursed or included in a flat fee.</li><li><strong>Privacy:</strong> Keep privileged narratives, strategy, case files, client bank details and credentials out of the invoice. Browser-local saving is not a protected case-management system; review what is visible before saving, sharing or printing.</li></ol></section>'+
 '<section class="group"><h2>An invoice is not a trust statement or a receipt</h2><p>For a payment already received against an issued invoice, use the <a href="/invoice-tracker/">Receivables Tracker</a> separately. Check that the reference is not already in the ledger before recording the confirmed amount. The invoice builder does not collect payments, automatically credit advances, transfer funds or reconcile trust balances.</p><p>For a retainer, unearned fees, mixed operating/trust money or questions about required accounting, do not use this template to determine treatment. This page helps prepare the invoice, not interpret legal or professional obligations.</p><p>Use an <a href="/invoice/hourly/">hourly invoice</a> if the job is regular hourly work without the matter-and-expense review. Use a <a href="/invoice/consulting/">consulting invoice</a> for a general advisory engagement whose charges are organized by project and deliverable.</p></section>'+
 '<section class="group" id="blank-law-firm-files"><h2>Use a blank form or check the fictional example</h2><p>Word is editable; Excel is a manual worksheet, not linked to the tracker. The paper files are blank print forms. Use the private editor for live totals and a completed PDF.</p><ul>'+
 [['blank-template.docx','Blank Word form'],['blank-template.xlsx','Blank Excel worksheet'],['blank-letter.pdf','Blank PDF · US Letter'],['blank-a4.pdf','Blank PDF · A4'],['example-matter-invoice.docx','Fictional $430 Word example'],['example-matter-invoice.xlsx','Fictional $430 Excel example']].map(([f,label])=>'<li><a download href="'+file(f)+'">'+label+'</a></li>').join("")+
 '</ul></section>';
}
export async function buildLawFirmPages({publicRoot,privateRoot,origin,shell,esc}){
 const segments=path.split("/").filter(Boolean),pub=join(publicRoot,...segments),priv=join(privateRoot,...segments);
 await Promise.all([mkdir(pub,{recursive:true}),mkdir(priv,{recursive:true})]);
 const data=industryRows(compileIndustry(lawFirmExample())),blank=lawFirmBlank(),
   html=shell(title,description,article(origin,data,esc)),source=await readFile(join(privateRoot,"industry.html"),"utf8");
 if(!/<meta name="robots" content="noindex,nofollow">/.test(html)||!/<meta name="robots" content="noindex,nofollow">/.test(source))throw Error("P74 must remain noindex.");
 const workspace=source.replace(/(href|src)="\.\//g,'$1="'+("../".repeat(segments.length))).replace(/<body(?=[\s>])/,'<body data-preset="'+esc(path)+'"');
 if(workspace===source)throw Error("Law firm editor preset missing.");
 await Promise.all([
  writeFile(join(pub,"index.html"),html),writeFile(join(priv,"index.html"),workspace),
  writeFile(join(pub,"blank-template.docx"),structuredDocx(blank)),
  writeFile(join(pub,"blank-template.xlsx"),structuredXlsx(blank)),
  writeFile(join(pub,"blank-letter.pdf"),makeStructuredBlankPdf(blank,{paper:"letter",compactFields:true})),
  writeFile(join(pub,"blank-a4.pdf"),makeStructuredBlankPdf(blank,{paper:"a4",compactFields:true})),
  writeFile(join(pub,"example-matter-invoice.docx"),structuredDocx(data)),
  writeFile(join(pub,"example-matter-invoice.xlsx"),structuredXlsx(data))
 ]);
}

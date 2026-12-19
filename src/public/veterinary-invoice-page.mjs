import {mkdir,readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {compileIndustry,industryRows} from "../core/industry.mjs";
import {veterinaryInvoiceExample,veterinaryInvoiceRoute,veterinaryHeaders} from "../core/veterinary-invoice.mjs";
import {structuredDocx,structuredXlsx} from "../preview/structured-export.mjs";
import {makeStructuredBlankPdf} from "../preview/structured-pdf.mjs";

const title="Veterinary Invoice Template";
const description="Make an itemized clinic invoice for one pet checkout. Keep completed services, retail products and confirmed payments distinct. Download Word, Excel or printable PDF.";
const path=veterinaryInvoiceRoute.path;
export function veterinaryInvoiceBlank(){
 return {
  rows:[["Document","Veterinary invoice"],...["Invoice number","Clinic","Customer account","Issue date","Due date","Currency","Pet code","Visit or checkout date","Clinic visit reference"].map(l=>[l,""])],
  items:[[...veterinaryHeaders],...Array.from({length:3},()=>Array(veterinaryHeaders.length).fill(""))],
  totals:[["Subtotal",""],["Discount",""],["Tax",""],["Total",""]],notes:"",
  notice:"Blank clinic billing form. Not a medical record, receipt for a payment or insurance claim."
 };
}
function article(origin,d,esc){
 const open=esc(origin.replace(/\/$/,"")+path),file=f=>esc(path+f), total=esc(d.totals.find(([label])=>label==="Total")[1]);
 const [fee,stock]=d.items.slice(1);
 return '<nav aria-label="Breadcrumb"><a href="/">Document tools</a> / <span>Veterinary invoice</span></nav>'+
 '<section class="hero"><p class="eyebrow">VETERINARY FRONT DESK</p><h1>'+title+'</h1><p>'+description+'</p><a class="primary" rel="noreferrer" href="'+open+'">Open private tool</a> <a class="secondary" href="#vet-file-stock">Use a blank file</a><p class="small">Use a billing alias and short approved descriptions, not a medical chart.</p></section>'+
 '<section class="group" id="vet-checkout-example"><h2>What goes on the checkout copy?</h2><p>The service list says one completed visit for PET-016. The checkout basket has two grooming brushes. Copy both from the clinic’s actual records, but do not make the brushes part of the visit fee. Write the visit date, not just the invoice date, so the front desk can find the sale later.</p>'+
 '<div class="sample"><table><caption>Fictional clinic checkout for PET-016</caption><thead><tr><th scope="col">Recorded charge</th><th scope="col">Basis</th><th scope="col">Line amount</th></tr></thead><tbody>'+
 '<tr><th scope="row">Completed visit service</th><td>'+esc(fee[2])+' × USD '+esc(fee[3])+'</td><td>USD '+esc(fee[5])+'</td></tr>'+
 '<tr><th scope="row">Grooming brushes supplied</th><td>'+esc(stock[2])+' × USD '+esc(stock[3])+'</td><td>USD '+esc(stock[5])+'</td></tr>'+
 '</tbody><tfoot><tr><th scope="row" colspan="2">Invoice total before tax</th><td>'+total+'</td></tr></tfoot></table></div>'+
 '<p>These are invented values, not typical or recommended charges. No treatment details, diagnosis or payment are shown in the sample.</p></section>'+
 '<section class="group"><h2>Three checks before handing it to the customer</h2><ol>'+
 '<li><strong>Match the visit.</strong> Use the stable short pet code and completed visit or checkout date that the desk recognizes. If separate pets need separate invoices, prepare one checkout copy per pet code rather than combining unrelated lines.</li>'+
 '<li><strong>Match the charges.</strong> Use a service line for work already performed and a product line for items actually supplied. Verify the description and count against the checkout record. The editor does not suggest treatment or decide which items are billable.</li>'+
 '<li><strong>Match the money separately.</strong> A bill lists the charges. For money already received against an issued invoice, check the reference in the <a href="/invoice-tracker/">Receivables Tracker</a> before confirming a payment. Do not change the original service or product amounts to make a receipt balance. This page does not collect or move funds.</li></ol></section>'+
 '<section class="group"><h2>Choose a document for the job, not the insurance decision</h2><p>Use this clinic invoice to show charges grouped by pet and checkout date. Use a <a href="/sales-receipt/">sales receipt</a> to document a retail payment; use the <a href="/invoice-generator/">general invoice</a> when no clinic visit or pet code is involved.</p><p>If the customer needs insurance paperwork, have them check the plan’s own process. An itemized invoice can be a supporting document, but it is not the insurer’s form or proof of coverage. This tool does not collect policy details or clinical notes, obtain preapproval, determine benefits or send claims.</p></section>'+
 '<section class="group" id="vet-file-stock"><h2>Keep the file appropriate to the front desk</h2><p><a download href="'+file("blank-template.docx")+'">Editable blank Word</a> · <a download href="'+file("blank-template.xlsx")+'">Manual Excel worksheet</a> · <a download href="'+file("blank-letter.pdf")+'">Printable blank PDF, US Letter</a> · <a download href="'+file("blank-a4.pdf")+'">Printable blank PDF, A4</a></p><p><a download href="'+file("example-vet-invoice.docx")+'">Fictional example, Word</a> · <a download href="'+file("example-vet-invoice.xlsx")+'">Fictional example, Excel</a>. No account needed. Store or share completed billing files only as your clinic authorizes.</p></section>';
}
export async function buildVeterinaryInvoicePages({publicRoot,privateRoot,origin,shell,esc}){
 const parts=path.split("/").filter(Boolean),pub=join(publicRoot,...parts),priv=join(privateRoot,...parts);
 await Promise.all([mkdir(pub,{recursive:true}),mkdir(priv,{recursive:true})]);
 const data=industryRows(compileIndustry(veterinaryInvoiceExample())),blank=veterinaryInvoiceBlank(),
   html=shell(title,description,article(origin,data,esc)),source=await readFile(join(privateRoot,"industry.html"),"utf8");
 if(!/<meta name="robots" content="noindex,nofollow">/.test(html)||!/<meta name="robots" content="noindex,nofollow">/.test(source))throw Error("P76 must remain noindex.");
 const workspace=source.replace(/(href|src)="\.\//g,'$1="'+("../".repeat(parts.length))).replace(/<body(?=[\s>])/,'<body data-preset="'+esc(path)+'"');
 if(workspace===source)throw Error("Veterinary invoice editor preset missing.");
 await Promise.all([
  writeFile(join(pub,"index.html"),html),writeFile(join(priv,"index.html"),workspace),
  writeFile(join(pub,"blank-template.docx"),structuredDocx(blank)),
  writeFile(join(pub,"blank-template.xlsx"),structuredXlsx(blank)),
  writeFile(join(pub,"blank-letter.pdf"),makeStructuredBlankPdf(blank,{paper:"letter",compactFields:true})),
  writeFile(join(pub,"blank-a4.pdf"),makeStructuredBlankPdf(blank,{paper:"a4",compactFields:true})),
  writeFile(join(pub,"example-vet-invoice.docx"),structuredDocx(data)),
  writeFile(join(pub,"example-vet-invoice.xlsx"),structuredXlsx(data))
 ]);
}

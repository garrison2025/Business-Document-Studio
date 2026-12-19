import {mkdir,readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {compileIndustry,industryRows} from "../core/industry.mjs";
import {propertyManagementProfile,propertyManagementRoute,samplePropertyManagementInvoice} from "../core/property-management-invoice.mjs";
import {structuredDocx,structuredXlsx} from "../preview/structured-export.mjs";
import {makeStructuredBlankPdf} from "../preview/structured-pdf.mjs";

const title="Property Management Invoice Template";
const description="Bill an owner for a property and period. Separate management services, approved maintenance and expense reimbursements. Get blank Word, Excel and printable PDFs.";
const section=propertyManagementRoute.path.split("/").filter(Boolean);
const headings=["Item / charge","Qty","Unit","Unit price","Tax %","Gross"];
export function propertyManagementBlank(){
 return {
  rows:[["Document","Property management invoice"],...["Invoice number","Property manager","Bill to (owner)","Issue date","Due date","Currency",
   ...propertyManagementProfile.fields.map(x=>x[1]),"Scope / terms"].map(x=>[x,""])],
  items:[headings.slice(),["","","","","",""],["","","","","",""],["","","","","",""]],
  totals:[["Subtotal",""],["Discount",""],["Tax",""],["Total",""]],
  notes:"",notice:"Blank owner billing template. Complete amounts manually. Do not use as a rent receipt or client-money ledger."
 };
}
function exampleBody(data,sample,esc){
 const fields=data.rows.filter(([label])=>["Property ID or alias","Billing period start","Billing period end","Agreement or approval reference (optional)"].includes(label));
 const amt=data.totals.find(([key])=>key==="Total")?.[1]||"";
 const labels=["Management fee","Maintenance service","Expense reimbursement"];
 return '<section class="group" id="owner-billing-example"><h2>Example: one property, three separate charges</h2><p>Fictional case: the same owner needs to review a November manager invoice for property PM-017. The lockset expense was not included in the entry-light work order. These amounts illustrate the workflow; they are not recommended rates.</p><dl>'+
 fields.map(([label,v])=>'<div><dt>'+esc(label)+'</dt><dd>'+esc(v)+'</dd></div>').join("")+
 '</dl><div class="sample"><table><caption>Example owner invoice, before tax</caption><thead><tr><th scope="col">Type</th><th scope="col">Charge and reference</th><th scope="col">Amount</th></tr></thead><tbody>'+
 data.items.slice(1).map((item,i)=>'<tr><th scope="row">'+esc(labels[i])+'</th><td>'+esc(sample.lines[i].description)+'</td><td>'+esc("USD "+item[5])+'</td></tr>').join("")+
 '</tbody><tfoot><tr><th scope="row" colspan="2">Example total before tax</th><td>'+esc(amt)+'</td></tr></tfoot></table></div><p>No payment is implied. The separate maintenance work order and reimbursement receipt can be reconciled without referring to tenant records.</p><p><a download href="'+esc(propertyManagementRoute.path+"example-owner-invoice.docx")+'">Download fictional Word example</a> · <a download href="'+esc(propertyManagementRoute.path+"example-owner-invoice.xlsx")+'">Download fictional Excel example</a></p></section>';
}
function article(origin,example,sample,esc){
 const path=propertyManagementRoute.path, link=name=>esc(path+name),workspace=esc(origin.replace(/\/$/,"")+path);
 return '<nav aria-label="Breadcrumb"><a href="/">Document tools</a> / <span>'+esc(title)+'</span></nav>'+
 '<section class="hero"><p class="eyebrow">OWNER BILLING</p><h1>'+esc(title)+'</h1><p>'+esc(description)+'</p><a class="primary" rel="noreferrer" href="'+workspace+'">Open private tool</a> <a class="secondary" href="#blank-files">Download a blank template</a><p class="small">No sign-in needed for these files. The editor stores drafts only on the device when saved.</p></section>'+
 '<section class="group"><h2>What belongs on this owner invoice?</h2><p>Use it when a property owner needs to see what is owing to the property manager for a specific period. Identify the property by the owner-facing ID used in your work orders or agreement. Enter the service period separately from the invoice and due dates. A shared owner account does not make charges from two properties interchangeable; create one invoice per property if it makes approval clearer.</p>'+
 '<dl><div><dt>Management fee</dt><dd>Enter the agreed charge for the covered period. If the agreement uses a percentage, determine the agreed basis outside this tool and enter the confirmed fee; the template does not pull rent or calculate a commission.</dd></div><div><dt>Maintenance service</dt><dd>List a separately billable repair or service, with the approved work-order reference in the description. Leave out work already included in the management fee.</dd></div><div><dt>Vendor pass-through or reimbursement</dt><dd>Identify the underlying vendor invoice or receipt. Use a pass-through line for a separately billable vendor cost; use reimbursement if the manager advanced the cost. Do not put the same cost on both lines. Keep source receipts in your own records; an invoice alone is not proof of payment.</dd></div></dl>'+
 '<p class="small">The <cite>IRS recordkeeping overview</cite> identifies invoices, receipts and paid bills as examples of supporting documents; it does not set rates or determine whether a particular fee is billable.</p></section>'+
 exampleBody(example,sample,esc)+
 '<section class="group"><h2>Before sending it to the owner</h2><ol><li>Match the property ID and service period to the agreement. Keep the due date as a separate instruction.</li><li>Match each maintenance or expense reference to one authorized source. If one receipt is split, reconcile the separate lines back to the documented amount.</li><li>Check your total against what has already been billed. Do not include tenant names, access codes, bank details or other information not needed by the owner to approve the bill.</li></ol>'+
 '<p>This invoice is not a tenant rent bill, security-deposit receipt, owner proceeds statement, reserve ledger, or escrow or trust accounting tool. It cannot collect, hold, transfer or allocate funds and does not advise on tax, lease law or compliance. The <cite>California Department of Real Estate trust-fund reference</cite> illustrates why client-money records are a separate task; rules vary, and this page does not apply them.</p></section>'+
 '<section class="group" id="blank-files"><h2>Download and fill a blank owner invoice</h2><p>Use Word for an editable document, Excel for a manual worksheet, or a printable PDF for pen-and-paper completion. Blank files have no example amounts. Use the private browser editor when you want live arithmetic and an assembled document.</p><p><a download href="'+link("blank-template.docx")+'">Blank Word DOCX</a> · <a download href="'+link("blank-template.xlsx")+'">Blank Excel XLSX (manual)</a> · <a download href="'+link("blank-letter.pdf")+'">Blank US Letter PDF</a> · <a download href="'+link("blank-a4.pdf")+'">Blank A4 PDF</a></p></section>'+
 '<section class="group"><h2>Which related document should I use?</h2><p>Use the <a href="/invoice/contractor/">contractor invoice</a> when the party billing is the contractor and the focus is their project, crew, labor, materials or installments. Use the <a href="/quote/construction/">construction quote</a> for a proposed future scope, alternatives and validity, not a bill for the month. This property management invoice is an owner-facing bill grouped by property and service period, with separate references for fees and approved expenses.</p></section>';
}
export async function buildPropertyManagementPages({publicRoot,privateRoot,origin,shell,esc}){
 const publicDir=join(publicRoot,...section),privateDir=join(privateRoot,...section);
 await Promise.all([mkdir(publicDir,{recursive:true}),mkdir(privateDir,{recursive:true})]);
 const sample=samplePropertyManagementInvoice(),draft=compileIndustry(sample),example=industryRows(draft),blank=propertyManagementBlank();
 const html=shell(title,description,article(origin,example,sample,esc));
 if(!/<meta\b[^>]+name="robots"[^>]+content="[^"]*\bnoindex\b/i.test(html))throw Error("P72 must remain noindex.");
 const privateSrc=await readFile(join(privateRoot,"industry.html"),"utf8");
 if(!/<body(?:\s|>)/.test(privateSrc)||!/<meta\b[^>]+name="robots"[^>]+noindex/i.test(privateSrc))throw Error("Missing validated industry workspace.");
 const prefix="../".repeat(section.length);
 const privateHtml=privateSrc.replace(/(href|src)="\.\//g,'$1="'+prefix).replace(/<body(?=[\s>])/,'<body data-preset="'+esc(propertyManagementRoute.path)+'"');
 await Promise.all([
  writeFile(join(publicDir,"index.html"),html),writeFile(join(privateDir,"index.html"),privateHtml),
  writeFile(join(publicDir,"blank-template.docx"),structuredDocx(blank)),
  writeFile(join(publicDir,"blank-template.xlsx"),structuredXlsx(blank)),
  writeFile(join(publicDir,"blank-letter.pdf"),makeStructuredBlankPdf(blank,{paper:"letter",compactFields:true})),
  writeFile(join(publicDir,"blank-a4.pdf"),makeStructuredBlankPdf(blank,{paper:"a4",compactFields:true})),
  writeFile(join(publicDir,"example-owner-invoice.docx"),structuredDocx(example)),
  writeFile(join(publicDir,"example-owner-invoice.xlsx"),structuredXlsx(example))
 ]);
}

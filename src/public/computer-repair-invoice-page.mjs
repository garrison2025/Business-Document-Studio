import {mkdir,readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {compileIndustry,industryRows} from "../core/industry.mjs";
import {computerRepairRoute,computerRepairProfile,sampleComputerRepairInvoice} from "../core/computer-repair-invoice.mjs";
import {structuredDocx,structuredXlsx} from "../preview/structured-export.mjs";
import {makeStructuredBlankPdf} from "../preview/structured-pdf.mjs";

export const computerRepairPreviewMetadata=Object.freeze({
 id:"P77",researchId:"P77-BENCH-RETURN-20261219",path:computerRepairRoute.path,primaryIntent:"computer repair invoice template",indexable:false
});
const title="Computer Repair Invoice Template";
const description="Bill completed computer repair with a device alias, itemized diagnostics, parts and labor, and only the warranty wording agreed for that job.";
const parts=computerRepairRoute.path.split("/").filter(Boolean);
export function computerRepairBlank(){
 return {
  rows:[["Document","Computer repair invoice"],...["Invoice number","Repair business","Customer or organization","Issue date","Due date","Currency",...computerRepairProfile.fields.filter(([key])=>key!=="warrantyConfirmed").map(([,label])=>label)].map(label=>[label,""])],
  items:[["Item / charge","Qty","Unit","Unit price","Tax %","Gross"],["","","","","",""],["","","","","",""],["","","","","",""]],
  totals:[["Subtotal",""],["Discount",""],["Tax",""],["Total",""]],
  notes:"",notice:"Blank bill. Enter only agreed warranty wording, if any. No warranty or payment is created. Do not record a password, recovery key, account secret or full serial number."
 };
}
function article(origin,draft,rows,esc){
 const path=computerRepairRoute.path,privateLink=esc(origin.replace(/\/$/,"")+path),asset=f=>esc(path+f),total=esc(rows.totals.at(-1)[1]);
 const examples=rows.items.slice(1).map(r=>'<tr><th scope="row">'+esc(r[0])+'</th><td>'+esc(r[1]+" × USD "+r[3])+'</td><td>'+esc("USD "+r[5])+"</td></tr>").join("");
 return '<nav aria-label="Breadcrumb"><a href="/">Document tools</a> / <span>'+title+'</span></nav>'+
 '<section class="hero"><p class="eyebrow">REPAIR SHOP HANDOFF</p><h1>'+title+'</h1><p>'+description+'</p><a class="primary" aria-label="Open computer repair invoice generator" rel="noreferrer" href="'+privateLink+'">Open private tool</a> <a class="secondary" href="#blank-computer-repair-files">Find a blank form</a></section>'+
 '<section class="group" id="repair-pickup-example"><h2>What the customer sees at pickup</h2><p>The notebook would charge only intermittently. The shop documented the symptom, got approval for the replacement harness and checked charging again before return. At the counter, the customer asks whether the $40 bench fee was part of the quote or an extra charge. This fictional job uses a separate $40 fee because that is how the example job was approved.</p>'+
 '<div class="sample"><p><strong>Device alias:</strong> '+esc(draft.fields.deviceAlias)+' · <strong>Repair order:</strong> '+esc(draft.fields.repairRef)+'</p><table><caption>Fictional charging repair, before tax</caption><thead><tr><th scope="col">Completed work or supplied part</th><th scope="col">Billing basis</th><th scope="col">Amount</th></tr></thead><tbody>'+examples+'</tbody><tfoot><tr><th scope="row" colspan="2">Example total before tax</th><td>'+total+'</td></tr></tfoot></table></div>'+
 '<p><strong>What was done:</strong> '+esc(draft.fields.repairSummary)+'</p><p><strong>Fictional agreed wording:</strong> '+esc(draft.fields.warrantyNote)+'</p><p><a download href="'+asset("example-completed-repair.docx")+'">Download fictional Word example</a> · <a download href="'+asset("example-completed-repair.xlsx")+'">Download fictional Excel example</a></p></section>'+
 '<section class="group"><h2>Settle the diagnostic line before you send the bill</h2><p>Compare the invoice with the approved estimate or work order. If the agreed diagnostic fee is credited, show the credit once or show only the final agreed amount; do not add the same fee on top of a price that already includes it. PC Expert Services gives an example of a shop that credits the fee when repair proceeds. Your own terms may differ. The example amounts above are not a rate guide.</p>'+
 '<h3>Use a bench alias, not an access credential</h3><p>A shop ticket such as NOTEBOOK-B07 is enough to link the invoice to intake. Record the work performed and the observed return check, not a laptop password, recovery code, full serial number or client file name. Apple’s Mac service guidance discusses protecting information before service; access arrangements belong in a separate secure process, not on this invoice.</p>'+
 '<h3>Say only what was confirmed</h3><p>If you include warranty wording, record the wording actually agreed for the part or labor, its time period and who handles a return question. The optional confirmation is the operator checking the text, not a customer signature or proof of coverage. Leaving it blank adds no wording and does not affect anyone’s rights. The FTC’s consumer guidance on written warranties and repair records is useful context; this invoice neither creates coverage nor determines it.</p></section>'+
 '<section class="group" id="blank-computer-repair-files"><h2>Download a repair invoice for your records</h2><p>The Word file is editable. The Excel snapshot is a manual form; the blank PDFs are printable. Use the browser-local generator to calculate the amount from the approved entries and export a filled bill.</p><p><a download href="'+asset("blank-template.docx")+'">Blank Word DOCX</a> · <a download href="'+asset("blank-template.xlsx")+'">Blank Excel XLSX (manual)</a> · <a download href="'+asset("blank-letter.pdf")+'">Blank US Letter PDF</a> · <a download href="'+asset("blank-a4.pdf")+'">Blank A4 PDF</a></p></section>'+
 '<section class="group"><h2>Before approval: send a different document</h2><p>A <a href="/estimate-generator/">repair estimate</a> proposes work and price before approval. An <a href="/invoice/hourly/">hourly invoice</a> lists time across trades. This repair invoice is for completed work where the bench fee, part, labor and return record all need to be visible together.</p></section>';
}
export async function buildComputerRepairPages({publicRoot,privateRoot,origin,shell,esc}){
 const publicDir=join(publicRoot,...parts),privateDir=join(privateRoot,...parts);
 await Promise.all([mkdir(publicDir,{recursive:true}),mkdir(privateDir,{recursive:true})]);
 const draft=compileIndustry(sampleComputerRepairInvoice()),rows=industryRows(draft),blank=computerRepairBlank();
 const html=shell(title,description,article(origin,draft,rows,esc));
 if(!/<meta\b[^>]+name="robots"[^>]+content="[^"]*\bnoindex\b/i.test(html))throw Error("P77 must remain noindex.");
 const workspace=await readFile(join(privateRoot,"industry.html"),"utf8");
 if(!/<body(?:\s|>)/.test(workspace)||!/<meta\b[^>]+name="robots"[^>]+noindex/i.test(workspace))throw Error("Missing industry workspace.");
 const prefix="../".repeat(parts.length),privateHtml=workspace.replace(/(href|src)="\.\//g,'$1="'+prefix).replace(/<body(?=[\s>])/,'<body data-preset="'+esc(computerRepairRoute.path)+'"');
 await Promise.all([
  writeFile(join(publicDir,"index.html"),html),writeFile(join(privateDir,"index.html"),privateHtml),
  writeFile(join(publicDir,"blank-template.docx"),structuredDocx(blank)),writeFile(join(publicDir,"blank-template.xlsx"),structuredXlsx(blank)),
  writeFile(join(publicDir,"blank-letter.pdf"),makeStructuredBlankPdf(blank,{paper:"letter",compactFields:true})),
  writeFile(join(publicDir,"blank-a4.pdf"),makeStructuredBlankPdf(blank,{paper:"a4",compactFields:true})),
  writeFile(join(publicDir,"example-completed-repair.docx"),structuredDocx(rows)),writeFile(join(publicDir,"example-completed-repair.xlsx"),structuredXlsx(rows))
 ]);
}

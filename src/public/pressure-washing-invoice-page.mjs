import {mkdir,readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {compileIndustry,industryRows} from "../core/industry.mjs";
import {pressureWashingInvoiceRoute,pressureWashingInvoiceProfile,samplePressureWashingInvoice} from "../core/pressure-washing-invoice.mjs";
import {structuredDocx,structuredXlsx} from "../preview/structured-export.mjs";
import {makeStructuredBlankPdf} from "../preview/structured-pdf.mjs";

export const pressureWashingInvoicePreviewMetadata=Object.freeze({
 id:"P79",researchId:"P79-AREA-CLOSEOUT-20261219",path:pressureWashingInvoiceRoute.path,primaryIntent:"pressure washing invoice template",indexable:false
});
const title="Pressure Washing Invoice Template";
const description="Bill the area actually cleaned by the square foot, and show agreed equipment or cleaning-supplies fees separately.";
const parts=pressureWashingInvoiceRoute.path.split("/").filter(Boolean);
export function pressureWashingBlank(){
 return {
  rows:[["Document","Pressure washing invoice"],...["Invoice number","Service business","Customer or property manager","Issue date","Due date","Currency",...pressureWashingInvoiceProfile.fields.map(([,label])=>label)].map(label=>[label,""])],
  items:[["Item / charge","Qty","Unit","Unit price","Tax %","Gross"],["","","","","",""],["","","","","",""],["","","","","",""]],
  totals:[["Subtotal",""],["Discount",""],["Tax",""],["Total",""]],
  notes:"",notice:"Blank bill for completed work, not an estimate or receipt. Use the agreed rates and only completed billable areas."
 };
}
function article(origin,draft,data,esc){
 const path=pressureWashingInvoiceRoute.path,entry=esc(origin.replace(/\/$/,"")+path),asset=f=>esc(path+f);
 const sample=data.items.slice(1).map(r=>'<tr><th scope="row">'+esc(r[0])+'</th><td>'+esc(r[1]+" "+r[2]+" × USD "+r[3])+'</td><td>'+esc("USD "+r[5])+"</td></tr>").join("");
 return '<nav aria-label="Breadcrumb"><a href="/">Document tools</a> / <span>'+title+'</span></nav>'+
 '<section class="hero"><p class="eyebrow">COMPLETED EXTERIOR SERVICE</p><h1>'+title+'</h1><p>'+description+'</p><a class="primary" aria-label="Open pressure washing invoice generator" rel="noreferrer" href="'+entry+'">Open private tool</a> <a class="secondary" href="#blank-pressure-wash-files">Download a blank form</a></section>'+
 '<section class="group" id="wash-closeout-example"><h2>The invoice says 500 square feet. The estimate said 640.</h2><p>The original plan included the front concrete bay and the side walkway. On the service date, the walkway was unavailable and the property manager agreed to leave it out. The crew completed the 500-square-foot bay; the remaining 140 square feet was neither serviced nor billed. The previously agreed setup fee still applies in this fictional example.</p>'+
 '<div class="sample"><p><strong>Completed area:</strong> '+esc(draft.fields.completedArea)+' sq ft · <strong>Surface:</strong> '+esc(draft.fields.surface)+'</p><p><strong>Area not billed:</strong> '+esc(draft.fields.excludedZone)+' · <strong>Estimate reference:</strong> '+esc(draft.fields.approvalRef)+'</p><table><caption>Fictional final bill, before tax</caption><thead><tr><th scope="col">Completed work and fees</th><th scope="col">Billing basis</th><th scope="col">Amount</th></tr></thead><tbody>'+sample+'</tbody><tfoot><tr><th scope="row" colspan="2">Example total before tax</th><td>'+esc(data.totals.at(-1)[1])+'</td></tr></tfoot></table></div>'+
 '<p><a download href="'+asset("example-completed-wash.docx")+'">Download fictional Word example</a> · <a download href="'+asset("example-completed-wash.xlsx")+'">Download fictional Excel example</a></p></section>'+
 '<section class="group"><h2>Reconcile the work you actually finished</h2><p>Start with the completed zone and the date the work was done. A sidewalk, driveway or patio can share a work-order reference without being one undifferentiated area. If you split a completed zone into multiple priced lines, those lines must still add up to the recorded billable area. Do not count an overlapping patch or an extra pass over the same surface as a second area.</p>'+
 '<p>CSG Window Cleaning describes measuring the cleanable surface rather than using overall lot size; CD Window Cleaning describes both square-foot work and projects priced by the job. This tool covers the square-foot workflow shown, not a quote for a specific property or a suggested rate.</p>'+
 '<h3>One area charge, separate agreed fees</h3><p>On a per-square-foot bill, equipment setup and cleaning supplies may already be included. Add them as separate job charges only if agreed separately. Keep the estimate as the scope reference. The FTC’s home-improvement guide distinguishes expected scope and price before work; Jobber’s pressure-washing receipt flow separately records completed payment. This draft records neither payment nor acceptance of additional work.</p></section>'+
 '<section class="group" id="blank-pressure-wash-files"><h2>Choose an editable or printable blank</h2><p>Use editable Word or the manual Excel worksheet for a blank form, or print the A4/Letter PDF. The browser-local generator uses your actual area and line amounts to calculate a filled bill and check the area total.</p><p><a download href="'+asset("blank-template.docx")+'">Blank Word DOCX</a> · <a download href="'+asset("blank-template.xlsx")+'">Blank Excel XLSX (manual)</a> · <a download href="'+asset("blank-letter.pdf")+'">Blank US Letter PDF</a> · <a download href="'+asset("blank-a4.pdf")+'">Blank A4 PDF</a></p></section>'+
 '<section class="group"><h2>Still planning the job?</h2><p>Use the <a href="/estimate/pressure-washing/">pressure washing estimate</a> to propose square footage, exclusions and pricing before service. Once completed, issue only the final invoice for the recorded area and approved fees; do not treat the estimate as another charge.</p></section>';
}
export async function buildPressureWashingInvoicePages({publicRoot,privateRoot,origin,shell,esc}){
 const publicDir=join(publicRoot,...parts),privateDir=join(privateRoot,...parts);
 await Promise.all([mkdir(publicDir,{recursive:true}),mkdir(privateDir,{recursive:true})]);
 const draft=compileIndustry(samplePressureWashingInvoice()),data=industryRows(draft),blank=pressureWashingBlank();
 const html=shell(title,description,article(origin,draft,data,esc));
 if(!/<meta\b[^>]+name="robots"[^>]+content="[^"]*\bnoindex\b/i.test(html))throw Error("P79 must remain noindex.");
 const workspace=await readFile(join(privateRoot,"industry.html"),"utf8");
 if(!/<body(?:\s|>)/.test(workspace)||!/<meta\b[^>]+name="robots"[^>]+noindex/i.test(workspace))throw Error("Missing industry workspace.");
 const prefix="../".repeat(parts.length),privateHtml=workspace.replace(/(href|src)="\.\//g,'$1="'+prefix).replace(/<body(?=[\s>])/,'<body data-preset="'+esc(pressureWashingInvoiceRoute.path)+'"');
 await Promise.all([
  writeFile(join(publicDir,"index.html"),html),writeFile(join(privateDir,"index.html"),privateHtml),
  writeFile(join(publicDir,"blank-template.docx"),structuredDocx(blank)),writeFile(join(publicDir,"blank-template.xlsx"),structuredXlsx(blank)),
  writeFile(join(publicDir,"blank-letter.pdf"),makeStructuredBlankPdf(blank,{paper:"letter",compactFields:true})),
  writeFile(join(publicDir,"blank-a4.pdf"),makeStructuredBlankPdf(blank,{paper:"a4",compactFields:true})),
  writeFile(join(publicDir,"example-completed-wash.docx"),structuredDocx(data)),writeFile(join(publicDir,"example-completed-wash.xlsx"),structuredXlsx(data))
 ]);
}

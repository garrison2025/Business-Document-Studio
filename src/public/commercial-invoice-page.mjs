import {mkdir,readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {compileIndustry,industryRows} from "../core/industry.mjs";
import {commercialInvoiceExample,commercialInvoiceHeaders,commercialInvoiceRoute} from "../core/commercial-invoice.mjs";
import {structuredDocx,structuredXlsx} from "../preview/structured-export.mjs";
import {makeStructuredBlankPdf} from "../preview/structured-pdf.mjs";

const title="Commercial Invoice Template (Word & PDF)";
const description="Prepare a commercial invoice for goods being sold. Enter the known shipment details, item origin and HS code, and bill freight separately. Download an editable Word template.";
const path=commercialInvoiceRoute.path;
export function commercialInvoiceBlank(){
 return {
  rows:[["Document","Commercial invoice"],...["Invoice number","Seller or exporter","Buyer or importer","Issue date","Due date","Currency","Shipment or order reference","Ship-to location","Agreed Incoterms text","Number of packages","Total net weight (kg)","Total gross weight (kg)"].map(label=>[label,""])],
  items:[[...commercialInvoiceHeaders],...Array.from({length:3},()=>Array(commercialInvoiceHeaders.length).fill(""))],
  totals:[["Subtotal",""],["Discount",""],["Tax",""],["Total",""]],notes:"",
  notice:"Blank commercial invoice template only. It does not certify origin, calculate duties or file a declaration."
 };
}
function article(origin,d,esc){
 const href=esc(origin.replace(/\/$/,"")+path),file=f=>esc(path+f), value=k=>esc(Object.fromEntries(d.rows)[k]??"");
 const [goods,freight]=d.items.slice(1),amount=esc(d.totals.find(([k])=>k==="Total")[1]);
 return '<nav aria-label="Breadcrumb"><a href="/">Document tools</a> / <span>Commercial invoice</span></nav>'+
 '<section class="hero"><p class="eyebrow">EXPORT SALES DOCUMENT</p><h1>'+title+'</h1><p>'+description+'</p><a class="primary" rel="noreferrer" href="'+href+'">Open private tool</a> <a class="secondary" download href="'+file("blank-template.docx")+'">Download blank Word</a><p class="small">Use for a sale of goods. This tool does not file with customs or make a shipment compliant.</p></section>'+
 '<section class="group" id="invoice-versus-shipment"><h2>Match the sales invoice to the shipment paperwork</h2><dl><div><dt>Commercial invoice</dt><dd>Seller and buyer, goods actually sold and invoice value. Enter an agreed freight charge separately from the unit price when it is billed to the buyer.</dd></div><div><dt>Pro forma invoice</dt><dd>A preliminary quote before the deal or shipment. Do not use this final-invoice template to represent quoted values as an actual sale.</dd></div><div><dt>Packing list and transport document</dt><dd>A packing list details packages and weights; the buyer’s carrier instructions and transport documents serve a different purpose. Match shared references and measured figures rather than treating this invoice as either document.</dd></div></dl></section>'+
 '<section class="group"><h2>Keep the item and shipment fields separate</h2><ol><li><strong>On each goods row:</strong> write a recognizable goods description, quantity and agreed unit price. Enter the verified origin and HS or tariff code for that item if known; the editor does not guess them, and does not strip leading zeros from entered codes. Do not use a dispatch location as a substitute for verified origin.</li><li><strong>For the shipment:</strong> enter any agreed Incoterms text exactly, including named place and version if that is how the parties agreed it. Use the verified package count and the total net and gross weights measured in kilograms. A carton count is not the goods quantity.</li><li><strong>Reconcile charges:</strong> compare the exact goods values to the sales record. If a separate freight charge is billed, enter that amount once on a freight row, without goods-only origin or HS fields.</li></ol><p>Use your carrier or broker’s instructions to check what your destination requires. This invoice cannot classify goods, establish customs value, certify origin, calculate import duties or file documents.</p></section>'+
 '<section class="group" id="commercial-handoff"><h2>Fictional dispatch: two packages, ten units</h2><p>The shared package reference is '+value("Shipment or order reference (optional)")+'. The entered terms are '+value("Agreed Incoterms text")+'. The packing record shows 2 packages, 8.50 kg net and 10.00 kg gross. The goods row uses a dummy classification code for illustration only; it is not a tariff suggestion.</p>'+
 '<div class="sample"><table><caption>What the seller bills, before tax</caption><thead><tr><th scope="col">Line</th><th scope="col">Basis</th><th scope="col">Amount</th></tr></thead><tbody><tr><th scope="row">Packing trays</th><td>'+esc(goods[3])+' units × USD '+esc(goods[4])+'</td><td>USD '+esc(goods[5])+'</td></tr><tr><th scope="row">Freight</th><td>One separately agreed charge</td><td>USD '+esc(freight[5])+'</td></tr></tbody><tfoot><tr><th scope="row" colspan="2">Invoice total</th><td>'+amount+'</td></tr></tfoot></table></div>'+
 '<p><a download href="'+file("example-commercial-invoice.docx")+'">Fictional edited Word example</a> · <a download href="'+file("example-commercial-invoice.xlsx")+'">Fictional Excel snapshot</a></p></section>'+
 '<section class="group"><h2>Choose the file you can finish</h2><ul><li><a download href="'+file("blank-template.docx")+'">Editable Word DOCX</a> to fill in a document editor.</li><li><a download href="'+file("blank-template.xlsx")+'">Manual Excel XLSX</a> to fill in a sheet (not a tracker or duty calculator).</li><li><a download href="'+file("blank-letter.pdf")+'">US Letter PDF</a> or <a download href="'+file("blank-a4.pdf")+'">A4 PDF</a> for unfilled print forms.</li></ul>'+
 '<p>For an ordinary local sale or service without shipment fields, use the <a href="/invoice-generator/">standard invoice</a>. For a price offer that has not yet turned into a sale, use a <a href="/quote-generator/">quote</a>; a generic quote is not automatically a shipping pro forma.</p></section>';
}
export async function buildCommercialInvoicePages({publicRoot,privateRoot,origin,shell,esc}){
 const parts=path.split("/").filter(Boolean),pub=join(publicRoot,...parts),priv=join(privateRoot,...parts);
 await Promise.all([mkdir(pub,{recursive:true}),mkdir(priv,{recursive:true})]);
 const data=industryRows(compileIndustry(commercialInvoiceExample())),blank=commercialInvoiceBlank();
 const html=shell(title,description,article(origin,data,esc)),source=await readFile(join(privateRoot,"industry.html"),"utf8");
 if(!/<meta name="robots" content="noindex,nofollow">/.test(html)||!/<meta name="robots" content="noindex,nofollow">/.test(source))throw Error("P75 must remain noindex.");
 const workspace=source.replace(/(href|src)="\.\//g,'$1="'+("../".repeat(parts.length))).replace(/<body(?=[\s>])/,'<body data-preset="'+esc(path)+'"');
 if(workspace===source)throw Error("Commercial invoice editor preset missing.");
 await Promise.all([
  writeFile(join(pub,"index.html"),html),writeFile(join(priv,"index.html"),workspace),
  writeFile(join(pub,"blank-template.docx"),structuredDocx(blank)),writeFile(join(pub,"blank-template.xlsx"),structuredXlsx(blank)),
  writeFile(join(pub,"blank-letter.pdf"),makeStructuredBlankPdf(blank,{paper:"letter",compactFields:true})),
  writeFile(join(pub,"blank-a4.pdf"),makeStructuredBlankPdf(blank,{paper:"a4",compactFields:true})),
  writeFile(join(pub,"example-commercial-invoice.docx"),structuredDocx(data)),
  writeFile(join(pub,"example-commercial-invoice.xlsx"),structuredXlsx(data))
 ]);
}

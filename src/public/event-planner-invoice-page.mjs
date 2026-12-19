import {mkdir,readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {compileIndustry,industryRows} from "../core/industry.mjs";
import {newIndustry} from "../core/industry-workflow.mjs";
import {depositRows,recordDeposit} from "../core/advance-payment.mjs";
import {eventPlannerInvoiceExample,eventPlannerInvoiceRoute,eventPlannerInvoiceHeaders} from "../core/event-planner-invoice.mjs";
import {structuredDocx,structuredXlsx} from "../preview/structured-export.mjs";
import {makeStructuredBlankPdf} from "../preview/structured-pdf.mjs";

const path=eventPlannerInvoiceRoute.path,title="Event Planner Invoice Template";
const description="Bill one event milestone with planning fees and approved vendor costs kept separate. Show any confirmed deposit once and export the remaining balance.";
export function eventPlannerInvoiceBlank(){
 return {
  rows:[["Document","Event planning invoice"],...["Invoice number","Planner","Client","Issue date","Due date","Currency","Event name or code","Event date","Billing stage","Venue (optional)"].map(l=>[l,""])],
  items:[[...eventPlannerInvoiceHeaders],...Array.from({length:3},()=>Array(eventPlannerInvoiceHeaders.length).fill(""))],
  totals:[["Subtotal",""],["Tax",""],["Total",""],["Confirmed deposit",""],["Balance after deposit",""]],notes:"",
  notice:"Blank event invoice. Only write in a deposit already received. This form does not collect money or mark a vendor paid."
 };
}
export function eventPlannerExampleRows(){
 const example=eventPlannerInvoiceExample(),d=industryRows(compileIndustry(example));
 const r=recordDeposit(newIndustry(example,"sample-event-078"),0,{
   date:"2026-12-05",method:"Bank transfer",reference:"SAMPLE-DEP-078",amount:"150",confirmed:true
 },"sample-deposit-078","2026-12-06");
 const [
  [,amount],[,date],[,ref],,[,due]
 ]=depositRows(r,d.totals.find(([l])=>l==="Total")[1].split(" ")[1]);
 d.rows.push(["Hypothetical deposit date",date],["Hypothetical payment ref.",ref]);
 d.totals.push(["Example confirmed deposit",amount],["Balance after deposit",due]);
 d.notice="Fictional illustration only. No transaction or quote status has been recorded.";
 return d;
}
function article(origin,d,esc){
 const open=esc(origin.replace(/\/$/,"")+path),file=f=>esc(path+f), amount=k=>esc(d.totals.find(([l])=>l===k)[1]);
 const rows=d.items.slice(1).map(r=>'<tr><th scope="row">'+esc(r[0])+'</th><td>'+esc(r[1])+'</td><td>USD '+esc(r[5])+'</td></tr>').join("");
 return '<nav aria-label="Breadcrumb"><a href="/">Document tools</a> / <span>Event planner invoice</span></nav>'+
 '<section class="hero"><p class="eyebrow">EVENT BILLING</p><h1>'+title+'</h1><p>'+description+'</p><a class="primary" rel="noreferrer" href="'+open+'">Open private tool</a> <a class="secondary" href="#event-files">Get blank files</a><p class="small">For a planner’s bill to the client, not the florist’s or venue’s invoice.</p></section>'+
 '<section class="group" id="event-deposit-example"><h2>One milestone, one already-received deposit</h2><p>The client approved a $400 planning milestone. The planner also paid an agreed $100 equipment expense and has the supplier’s receipt. The client already sent $150 to the planner. Show both charges and apply the payment once: do not put it in the charge list as a negative line.</p>'+
 '<div class="sample"><table><caption>Fictional reconciliation for event EVT-078 on December 20</caption><thead><tr><th scope="col">Charge</th><th scope="col">Category</th><th scope="col">Amount</th></tr></thead><tbody>'+rows+
 '</tbody><tfoot><tr><th scope="row" colspan="2">Invoice total before tax</th><td>'+amount("Total")+'</td></tr><tr><th scope="row" colspan="2">Deposit already received</th><td>'+amount("Example confirmed deposit")+'</td></tr><tr><th scope="row" colspan="2">Balance after deposit</th><td>'+amount("Balance after deposit")+'</td></tr></tfoot></table></div><p>These are sample values, not a rate card or a recommended deposit. No money moved.</p></section>'+
 '<section class="group"><h2>Reconcile the client bill before you export</h2><dl><dt>Make the activity identifiable</dt><dd>Use the event name or booking code, its date and the stage you are billing. The event date can be later than the issue date.</dd><dt>Keep supplier costs out of planning fees</dt><dd>Use a supplier reimbursement line only for an approved cost you are billing the client. Reference the vendor receipt in the row, and leave out costs the client paid directly. Itemize agreed changes and on-site hours separately rather than hiding them in the package.</dd><dt>Use only money you actually received</dt><dd>Save the draft, have the payment date and reference to hand, and explicitly confirm the pre-issue deposit. Issue the invoice only when it has actually been issued; the resulting <a href="/invoice-tracker/">tracker</a> will keep the single linked entry. A promised deposit is not a receipt. Draft export alone does not create a tracker entry.</dd></dl></section>'+
 '<section class="group"><h2>Send the right document at the right time</h2><p>If the client is still deciding and you are offering terms, start with a <a href="/quote-generator/">quote</a>. If you are the caterer billing food and serving staff, use the <a href="/invoice/catering/">catering invoice</a>. Use the general <a href="/invoice-generator/">invoice maker</a> when the bill does not need an event milestone or reimbursable supplier charge. This editor does not send invoices, pay suppliers, verify receipt of funds, or change a separate quote.</p></section>'+
 '<section class="group" id="event-files"><h2>Open a blank invoice or inspect the example</h2><p><a download href="'+file("blank-template.docx")+'">Editable blank Word</a> · <a download href="'+file("blank-template.xlsx")+'">Blank manual Excel worksheet</a> · <a download href="'+file("blank-letter.pdf")+'">Printable blank US Letter</a> · <a download href="'+file("blank-a4.pdf")+'">Printable blank A4</a></p><p><a download href="'+file("example-event-invoice.docx")+'">Fictional example, Word</a> · <a download href="'+file("example-event-invoice.xlsx")+'">Fictional example, Excel</a>. For current ledger balances, open the tracker; these files are document snapshots.</p></section>';
}
export async function buildEventPlannerInvoicePages({publicRoot,privateRoot,origin,shell,esc}){
 const parts=path.split("/").filter(Boolean),pub=join(publicRoot,...parts),priv=join(privateRoot,...parts);
 await Promise.all([mkdir(pub,{recursive:true}),mkdir(priv,{recursive:true})]);
 const d=eventPlannerExampleRows(),blank=eventPlannerInvoiceBlank(),html=shell(title,description,article(origin,d,esc));
 const source=await readFile(join(privateRoot,"industry.html"),"utf8");
 if(!/<meta name="robots" content="noindex,nofollow">/.test(html)||!/<meta name="robots" content="noindex,nofollow">/.test(source))throw Error("P78 must remain noindex.");
 const workspace=source.replace(/(href|src)="\.\//g,'$1="'+("../".repeat(parts.length))).replace(/<body(?=[\s>])/,'<body data-preset="'+esc(path)+'"');
 if(workspace===source)throw Error("Event planner editor preset missing.");
 await Promise.all([
  writeFile(join(pub,"index.html"),html),writeFile(join(priv,"index.html"),workspace),
  writeFile(join(pub,"blank-template.docx"),structuredDocx(blank)),writeFile(join(pub,"blank-template.xlsx"),structuredXlsx(blank)),
  writeFile(join(pub,"blank-letter.pdf"),makeStructuredBlankPdf(blank,{paper:"letter",compactFields:true})),
  writeFile(join(pub,"blank-a4.pdf"),makeStructuredBlankPdf(blank,{paper:"a4",compactFields:true})),
  writeFile(join(pub,"example-event-invoice.docx"),structuredDocx(d)),writeFile(join(pub,"example-event-invoice.xlsx"),structuredXlsx(d))
 ]);
}

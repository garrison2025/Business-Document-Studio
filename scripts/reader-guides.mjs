import {industryHeadings} from "./industry-guides.mjs";

const topics={
 "/cash-receipt/":["Cash tendered and change returned","Record the payment at the counter"],
 "/credit-note/":["How much can you still credit?","Link the adjustment to the original invoice"],
 "/delivery-note/":["How many units remain to ship?","Document each delivery against the order"],
 "/estimate-generator/":["Which costs could still change?","Define the scope and pricing assumptions"],
 "/invoice-generator/":[null,"What do you need for invoice generation online?"],
 "/proforma-invoice/":["What does a proforma confirm?","Describe the proposed supply and terms"],
 "/purchase-order/":["What should the supplier confirm?","Specify quantities and the delivery address"],
 "/quote-generator/":["When is a price ready to quote?","Present the offer and its validity period"],
 "/receipt-generator/":[null,"Match the payment to the payer"],
 "/rent-receipt/":[null,"Identify the property and rental period"],
 "/sales-receipt/":["Does the payment cover the full sale?","Reconcile items with the amount collected"],
 "/invoice-templates/excel/":[null,"Enter charges without overwriting formulas"],
 "/invoice-templates/google-docs/":["An invoice template Google Docs can edit","Check the layout after uploading the DOCX"],
 "/invoice-templates/google-sheets/":["An invoice template Google Sheets can calculate","Verify the imported workbook"],
 "/invoice-templates/pdf/":["Printable or fillable PDF?","Complete the form and check the saved copy"],
 "/invoice-templates/word/":["Choosing a layout for a longer invoice","Replace the details and verify totals in Word"],
 "/invoice-calculator/":[null,"Apply discounts, tax and shipping in order"],
 "/invoice-due-date-calculator/":[null,"Count from the invoice date"],
 "/markup-calculator/":[null,"Using the mark-up calculator to set a price"],
 "/invoice-tracker/":[null,"Record installments, credits and refunds"]
};
const questions={
 "/cash-receipt/":"Cash receipt details and proof of payment",
 "/credit-note/":"Credit memos and outstanding balances",
 "/delivery-note/":"Shipment quantities and prices",
 "/estimate-generator/":"Preparing a cost estimate",
 "/invoice-generator/":"Service invoices and itemized charges",
 "/proforma-invoice/":"Proforma and final invoice differences",
 "/purchase-order/":"Buyer and supplier documents",
 "/quote-generator/":"Quotation terms and acceptance",
 "/receipt-generator/":"Payment records and receipt copies",
 "/rent-receipt/":"Details on a tenant’s receipt",
 "/sales-receipt/":"Proof of a completed sale",
 "/invoice-templates/excel/":"Excel calculations and workbook limits",
 "/invoice-templates/google-docs/":"DOCX editing and Google Drive copies",
 "/invoice-templates/google-sheets/":"Spreadsheet imports and formulas",
 "/invoice-templates/pdf/":"Typing, saving and printing PDF invoices",
 "/invoice-templates/word/":"Word layouts for different jobs",
 "/invoice/auto-repair/":"Mechanic invoices and repair records",
 "/invoice/cleaning/":"Cleaning schedules and service charges",
 "/invoice/construction/":"Progress invoices and retainage",
 "/invoice/contractor/":"Contractor billing and installments",
 "/invoice/electrical/":"Electrical work and material charges",
 "/invoice/rental/":"Rental periods and equipment fees",
 "/invoice/web-development/":"Developer invoices and project milestones",
 "/estimate/cleaning/":"Pricing a cleaning visit",
 "/invoice-calculator/":"Discount allocation and rounding",
 "/invoice-due-date-calculator/":"Net terms and calendar dates",
 "/markup-calculator/":"Why markup and margin differ",
 "/invoice-tracker/":"Partial payments and payment history"
};

// Worked checks are separate from the figures in each downloadable sample.
const checks={
 "/invoice-generator/":["Recurring invoices and pre-send checks","Using the recurring invoice generator","A monthly service first billed on January 31, 2027 falls on February 28 and then March 31. The schedule returns to the original billing day once a month has enough days."],
 "/invoice-templates/excel/":["Download a blank calculation workbook","Invoice templates Excel can recalculate","This download is an .xlsx workbook. If your accounting system requires the older .xls format, check which formats it accepts before importing. Changing the filename extension does not convert the file."],
 "/invoice-templates/google-sheets/":["Blank workbook specifications","Test the first row in Google Sheets","In a fresh copy, enter 3 in B8, 25 in C8 and 8 in D8. The tax column takes a number in percentage points. With no discount or shipping, E8 should show $75.00 and H8 should show $6.00. Check for a total of $81.00 on row 18 before replacing the test values."],
 "/invoice-templates/pdf/":["Free blank PDF invoice downloads","Choose a paper size and a PDF type","For a typed invoice, try one field in the fillable file, save a copy, close it and reopen it. If the field comes back empty, switch PDF readers before entering the rest. For handwriting, choose the printable version."],
 "/invoice-templates/word/":["Download twelve editable Word designs","Free download: invoice template (Word, 12 designs)","For a job with separate labor and materials, compare Contractor and Itemized. To check the page break, try your longest description in the last row and use print preview. Verify the totals manually after changing a quantity."],
 "/invoice/construction/":["Construction invoice sample and blank form","Sample invoice for construction work","Continuing the $6,000 draw above, a 5% holdback on this draw is $300. With no other adjustments the payment request is $5,700. Show the $300 separately so the customer can reconcile the request with the gross work."],
 "/invoice/freelance/":["Freelance invoice sample and blank form","Sample freelance invoice and editable form","Suppose a $450 project includes two revisions. The client requests a third and approves 1.5 hours at $60. List $450 for the deliverable and $90 for the extra round. The two included rounds add nothing to the $540 subtotal."],
 "/invoice/videography/":["Videography invoice sample and blank form","Videographer invoice template and worked example","A $900 shoot package includes four editing hours. If the client approves six hours in total, bill only the extra two at $75 each. Show $900 for the package and $150 for the additional edit, with the final cut named in the description."],
 "/statement-of-account-template/":["Statement of Account Template example","Customer statement generator or blank workbook?","Use the generator for a customer with several saved invoices. Select the business, customer, currency and dates before exporting. If your records are on paper, use the Excel template and carry the previous closing balance into the first row."],
 "/accounts-receivable-aging-report/":["How to read an accounts receivable aging report","How the invoice aging calculator groups balances","On March 31, an invoice due March 1 is 30 days overdue. It moves from the 1–30 group to 31–60 on April 1. If the original bill was $500 and the customer paid $200, only $300 changes groups. The payment does not restart the clock."]
};
const preflight={
 "/cash-receipt/":"If a customer hands you $100 for a $76 sale and takes $24 in change, the amount paid is $76. Check that figure against the cash retained.",
 "/credit-note/":"A $500 invoice already has a $75 credit. A further $40 adjustment brings credits to $115 and leaves $385 before payments. Enter only the new $40 on this note.",
 "/delivery-note/":"For an order of 30 units, suppose 12 went out last week and 10 leave today. List 10 on today’s note and keep 8 open for the next shipment.",
 "/estimate-generator/":"If access could add two hours at $65, show the $130 allowance separately and explain what would trigger it. A customer can then compare the base scope with the possible extra work.",
 "/proforma-invoice/":"For a proposed shipment of 12 units at $45 plus $30 freight, the proposed total is $570 before tax. If the buyer changes the quantity, update the proposal before requesting payment.",
 "/purchase-order/":"For six cases of 12, specify whether the supplier priced a case or a single unit. Six cases at $48 and 72 units at $4 both extend to $288.",
 "/quote-generator/":"If the buyer can choose either pickup or $80 delivery, identify the option included in the quoted total. Give the buyer a date to confirm that choice.",
 "/sales-receipt/":"If a $90 sale has only a $30 deposit, record the $30 on a payment receipt and leave $60 outstanding on the invoice.",
 "/invoice-templates/google-docs/":"To keep the Word file, edit the uploaded DOCX. To work in Google’s native format, convert it and keep the original as a backup. Upload a blank copy before adding client details.",
 "/invoice-templates/google-sheets/":"Upload a blank workbook before adding customer information. Keep the original XLSX so you can compare the two totals if the imported sheet gives an unexpected result.",
 "/invoice-templates/pdf/":"Choose US Letter for 8.5 × 11 inch paper or A4 for 210 × 297 mm. Match that choice in the print dialog to avoid cutting off the footer.",
 "/invoice-templates/word/":"For long descriptions, add a row to a copy first. Check that the last item, subtotal and payment notes stay together before you send it."
};
const examples={
 "/invoice/appliance-repair/":"If a $75 visit counts toward a $240 repair and the customer already paid it, record the $75 once as a payment. The balance is $165. Adding another $75 diagnostic line would overcharge the customer.",
 "/invoice/car-rental/":"A three-day rental with 100 miles included each day covers 300 miles. If the odometer difference is 342 miles, charge for 42 excess miles. At $0.30 per mile, that adds $12.60.",
 "/invoice/consulting/":"A $900 retainer covers ten hours. With 12.5 approved hours and an agreed $110 overage rate, add 2.5 hours at $110. The fee comes to $1,175 before expenses.",
 "/invoice/daycare/":"For a $240 week with two approved half-hour extensions at $18 per hour, enter one hour of extended care. The family owes $258 before payments.",
 "/invoice/dj/":"A four-hour booking ends at 10 p.m. If the host approves another 45 minutes at a prorated $120 per hour, list 0.75 hours for $90 and keep the original package price intact.",
 "/invoice/handyman/":"When the $85 call-out includes the first hour, a 90-minute visit leaves half an hour of extra labor. At $60 per hour the visit costs $115 before materials.",
 "/invoice/hourly/":"If a client approves six standard hours at $50 and two evening hours at $75, the two lines are $300 and $150. Enter six regular hours so the final two are counted once.",
 "/invoice/hvac/":"Two units at the same address can have different service histories. Put the unit identifier on the parts line so the customer can see which compressor received the replacement component.",
 "/invoice/musician/":"If the booking covers two sets for $500 and rehearsal is billed separately, a 90-minute rehearsal at $40 per hour adds $60. Show a $560 subtotal before travel.",
 "/invoice/pest-control/":"A plan covering one initial treatment and two follow-ups covers three visits. If the second visit was included, record its date in the notes and leave the plan price unchanged.",
 "/invoice/tree-service/":"For three removals at $300 each and grinding on only two stumps at $85 each, the subtotal is $1,070. Name the stump left in place so the customer can verify the count.",
 "/estimate/fence/":"A 100-foot run includes a four-foot gate. If the gate price covers the opening, allow 96 feet of fence at $25 plus a $350 gate. The estimate is $2,750 before removal.",
 "/estimate/pressure-washing/":"For a 900 sq ft driveway with a 60 sq ft oil stain, price the wash on 900 sq ft and pretreatment on 60. At $0.20 and $0.50 per sq ft respectively, the estimate is $210.",
 "/quote/photography/":"If a package includes 20 finished images, quote an additional five at $18 each as a $90 option. Show the price with and without that option so the client can choose.",
 "/invoice/staffing-agency/":"Two approved shifts of 7.5 hours at a client billing rate of $36 produce $540 in time charges. Add an agency fee only if the contract prices it separately.",
 "/invoice/bookkeeper/":"For a $320 monthly close and three hours of prior-quarter reconciliation at $70 per hour, label the older period on the $210 line. The client can then distinguish the $530 bill from the next monthly charge.",
 "/invoice/computer-repair/":"A $95 drive plus 1.5 hours of bench time at $80 totals $215. If the shop waives diagnostics after repair approval, omit that charge and note the waiver on the ticket.",
 "/invoice/event-planner/":"If the venue billed the client directly for $800, leave that out of reimbursements. A $500 planning fee and $65 you advanced for signage make the amount due $565."
};
const esc=s=>s.replaceAll("&","&amp;").replaceAll("<","&lt;");
export function readerGuide(page,path){
 // The interactive directory renders both its HTML and client tree in LibraryDirectory.tsx.
 if(path==="/invoice-templates/"||!/<main\b/.test(page))return page;
 const labels=industryHeadings[path]||topics[path]||[];
 const headings={
  "How to use this tool":labels[0],"How to complete the document":labels[1],
  "How to use it":labels[1],"Industry details":labels[2],
  "Available charge types":labels[3],"Common questions":questions[path]
 };
 if(path==="/invoice-templates/google-docs/")headings["Download a blank Word template"]="Download a DOCX for Google Docs";
 page=page.replace(/(<h2\b[^>]*>)([^<]+)<\/h2>/g,(full,tag,title)=>{
  const plain=headings[title];
  if(plain)return tag+esc(plain)+"</h2>";
  if(Object.hasOwn(headings,title))throw Error("Missing topic for "+path+" "+title);
  return full;
 });
 const check=checks[path];
 if(check){
  const [original,title,body]=check;
  const marker="<h2>"+original+"</h2>";
  if(!page.includes(marker))throw Error("Missing section "+path);
  page=page.replace(marker,()=>"<h2>"+esc(title)+"</h2><p>"+esc(body)+"</p>");
 }
 if(preflight[path]){
  const token="Verify the document before use.";
  if(!page.includes(token))throw Error("Missing verification note "+path);
  page=page.replace(token,()=>esc(preflight[path]));
 }
 if(examples[path]){
  const anchor="<h2>"+esc(labels[0])+"</h2>";
  if(!page.includes(anchor))throw Error("Missing job example "+path);
  page=page.replace(anchor,()=>anchor+"<p>"+esc(examples[path])+"</p>");
 }
 if(path==="/invoice-tracker/"){
  const marker="<h3>Generate a batch from a spreadsheet</h3>";
  if(!page.includes(marker))throw Error("Missing tracker guide");
  page=page.replace(marker,()=>'<h3>Using the payment reminder email generator</h3><p>Before the due date, confirm the reference and ask whether the customer needs another copy. For example, “Invoice 104 for $350 is due May 12. Would you like me to resend the invoice?”</p><h3>Overdue invoice reminder generator</h3><p>Check the remaining balance and mention payments already received. After a $150 payment on a $500 invoice, a first follow-up could read, “Thank you for the $150 payment on invoice 104. Could you confirm when the remaining $350 will arrive?” If a second request is needed, ask for a specific date. Review the ledger again before a final reminder.</p>'+marker);
 }
 return page;
}

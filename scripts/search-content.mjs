import {readerGuide} from "./reader-guides.mjs";
// Public search titles. Each tool retains its more detailed on-page heading.
const titles = {
 "/":"Free Invoicing Tools & Templates",
 "/invoice-generator/":"Free Invoice Generator – PDF & Excel",
 "/quote-generator/":"Free Business Quote Generator",
 "/estimate-generator/":"Free Estimate Generator & Work Form",
 "/receipt-generator/":"Free Payment Receipt Maker",
 "/purchase-order/":"Free Purchase Order Template",
 "/rent-receipt/":"Rent Receipt Template in Word & PDF",
 "/invoice-templates/":"Free Invoice Templates by Industry",
 "/invoice-templates/excel/":"Excel Invoice Template with Formulas",
 "/invoice-templates/google-sheets/":"Invoice Template for Google Sheets",
 "/invoice-templates/pdf/":"PDF Invoice Templates & Samples",
 "/invoice/auto-repair/":"Auto Repair Invoice for Parts & Labor",
 "/invoice/cleaning/":"Cleaning Service Invoice Template",
 "/invoice/construction/":"Construction Invoice & Progress Pay",
 "/invoice/contractor/":"Contractor Invoice for Labor & Parts",
 "/invoice/electrical/":"Electrician Invoice Template",
 "/invoice/rental/":"Rent Invoice Template & Generator",
 "/invoice/web-development/":"Web Development Invoice Template",
 "/estimate/cleaning/":"Carpet Cleaning Estimate Template",
 "/invoice-calculator/":"Invoice Calculator – Tax & Discounts",
 "/markup-calculator/":"Markup vs. Margin Calculator",
 "/invoice-tracker/":"Free Invoice Tracker & Excel Template",
 "/invoice/property-management/":"Property Management Invoice Template",
 "/invoice/commercial-invoice/":"Commercial Invoice Template",
 "/statement-of-account-template/":"Statement of Account Template",
 "/accounts-receivable-aging-report/":"Accounts Receivable Aging Report",
 "/cash-receipt/":"Cash Payment Receipt Template",
 "/credit-note/":"Credit Memo & Credit Note Generator",
 "/delivery-note/":"Delivery Note Template & Dispatch Log",
 "/proforma-invoice/":"Proforma Invoice Generator",
 "/invoice-templates/word/":"12 Free Word Invoice Templates",
 "/invoice/appliance-repair/":"Appliance Repair Invoice Template",
 "/invoice/car-rental/":"Car Rental Invoice Template",
 "/invoice/catering/":"Catering Invoice by Guest Count",
 "/invoice/consulting/":"Consulting Invoice for Billable Hours",
 "/invoice/freelance/":"Freelance Invoice Template",
 "/invoice/graphic-design/":"Graphic Design Invoice Template",
 "/invoice/handyman/":"Handyman Invoice for Jobs & Materials",
 "/invoice/landscaping/":"Landscaping Invoice Template",
 "/invoice/lawn-care/":"Lawn Care Invoice by Visit",
 "/invoice/moving-company/":"Moving Company Invoice Template",
 "/invoice/musician/":"Musician Invoice for Gigs & Sessions",
 "/invoice/painting/":"Painting Invoice Template",
 "/invoice/pest-control/":"Pest Control Service Invoice",
 "/invoice/photography/":"Photography Invoice Template",
 "/invoice/plumbing/":"Plumbing Invoice for Parts & Labor",
 "/invoice/tree-service/":"Tree Service Invoice Template",
 "/invoice/trucking/":"Trucking Invoice for Freight Charges",
 "/invoice/videography/":"Videography Invoice Template",
 "/estimate/auto-repair/":"Auto Repair Estimate Template",
 "/estimate/electrical/":"Electrical Work Estimate Template",
 "/estimate/lawn-care/":"Lawn Care Estimate by Service",
 "/estimate/painting/":"Painting Estimate Template",
 "/estimate/plumbing/":"Plumbing Repair Estimate Template",
 "/estimate/pressure-washing/":"Pressure Washing Estimate Template",
 "/estimate/roofing/":"Roofing Estimate Template",
 "/quote/construction/":"Construction Quote Template",
 "/quote/electrical/":"Electrical Quote for Labor & Parts",
 "/quote/graphic-design/":"Graphic Design Quote Template",
 "/quote/landscaping/":"Landscaping Quote Template",
 "/quote/photography/":"Photography Quote for Client Sessions",
 "/invoice-due-date-calculator/":"Net 30 & Invoice Due Date Calculator",
 "/invoice/staffing-agency/":"Staffing Agency Invoice Template",
 "/invoice/bookkeeper/":"Bookkeeping Invoice Template",
 "/invoice/law-firm/":"Law Firm Invoice for Billable Time",
 "/invoice/veterinarian/":"Veterinary Invoice Template",
 "/invoice/computer-repair/":"Computer Repair Invoice Template",
 "/invoice/event-planner/":"Event Planning Invoice Template",
 "/invoice/pressure-washing/":"Pressure Washing Invoice Template",
 "/invoice/interior-design/":"Interior Design Invoice Template"
};
const descriptions = {
 "/invoice/construction/":"Create a construction invoice for progress billing. Show prior draws, approved changes and retainage, or download a blank Word or PDF form.",
 "/invoice/contractor/":"Itemize contractor labor, materials and subcontracted work. Check deposit terms and prepare a Word or PDF invoice for the next project phase.",
 "/invoice/electrical/":"Prepare an electrician invoice with labor, equipment, circuit details and permit fees. Download a blank template or enter the work online.",
 "/invoice/rental/":"Invoice equipment rentals by asset and billable day. Check early returns and keep refundable deposits separate from rental charges.",
 "/invoice/towing/":"Build a towing invoice with pickup and destination, loaded miles, hook-up fees and storage days. Review an example or get a blank form.",
 "/invoice/web-development/":"Bill a website project by sprint, milestone or hour. Document acceptance, change requests and the first paid maintenance period.",
 "/estimate/cleaning/":"Estimate carpet cleaning by square foot. Compare room measurements and optional stain treatments before sharing a quote with the customer.",
 "/":"Create invoices, quotes, estimates and receipts without signing up. Download editable templates and track payments locally in your browser.",
 "/invoice-generator/":"Make an itemized invoice with discounts, tax and shipping. Export PDF, Word or Excel without an account, then track payments on this device.",
 "/invoice-templates/":"Compare invoice designs by trade and file format. Preview a completed example, choose a blank template or start an invoice in your browser.",
 "/invoice-tracker/":"Track partial payments, credits and refunds by customer and currency. Use the local invoice tracker or download the USD Excel template.",
 "/accounts-receivable-aging-report/":"Group unpaid invoices by days past due. Check the five aging buckets against a worked example, import an Excel register and export a PDF or spreadsheet."
};

// Handwritten notes refer to the actual examples and constraints on each page.
const notes = {
 "/invoice-generator/":[
  "How do I invoice for both time and materials?",
  'Use separate lines for hours and supplies so the customer can check each charge. In the example below, three hours at $60 plus $40 in materials come to $220 before tax. For Net 30, use the <a href="/invoice-due-date-calculator/">due date calculator</a> to check the payment deadline.',
  'After issuing the invoice, record it in the <a href="/invoice-tracker/">invoice tracker</a>. A saved draft alone does not show that you sent it.'
 ],
 "/invoice-calculator/":[
  "Why does a refund increase the outstanding balance?",
  'A refund reverses money received. In the example below, $40 paid minus $5 returned leaves $35 collected. Deduct that $35 and the $4 credit from the $104 invoice to get $65 outstanding.',
  'If the price also changed, document the reduction with a <a href="/credit-note/">credit note</a>. The calculator leaves your saved invoices unchanged.'
 ],
 "/invoice-tracker/":[
  "Which invoice records should I compare?",
  'Match the invoice number and customer to the payment reference before entering an installment. When a client sends one transfer for two invoices, allocate only the share applied to each invoice.',
  'A $600 transfer split into $250 and $350 should produce $600 in receipts across both records. Check one currency at a time and save a <a href="/help/">local backup</a> before switching devices.'
 ],
 "/receipt-generator/":[
  "What goes on a partial payment receipt?",
  'For a $900 bill with a first payment of $300, issue a receipt for $300. Include the payment date, method and original invoice number. The remaining $600 is still due.',
  'If the payment is already in the <a href="/invoice-tracker/">tracker</a>, use its linked receipt to avoid recording the deposit twice.'
 ],
 "/rent-receipt/":[
  "How should I record rent paid in installments?",
  'For $1,200 in monthly rent, a $700 payment leaves $500. On the next receipt, start with that $500 balance. If the tenant pays $500, the rent balance for that month is zero.',
  'Identify the property and rental period on both receipts. Keep the security deposit separate. To request rent before payment, use a <a href="/invoice/rental/">rent invoice</a>.'
 ],
 "/invoice-due-date-calculator/":[
  "When does Net 30 fall in a short month?",
  'For an invoice dated January 31, 2026, adding 30 calendar days gives March 2, 2026. February accounts for 28 days and the remaining two fall in March.',
  'This calculator makes no weekend or holiday adjustment. Check the agreed terms before using that date in an <a href="/accounts-receivable-aging-report/">aging report</a>.'
 ],
 "/markup-calculator/":[
  "What price gives a 25% margin on an $80 cost?",
  'Divide $80 by 0.75 to get $106.67 rounded to cents. Adding a 25% markup instead gives $100, where the $20 gross profit is only 20% of the selling price.',
  'Use the rounded selling price in your <a href="/quote-generator/">customer quote</a> and check the margin again if you offer a discount.'
 ],
 "/invoice-templates/excel/":[
  "How do I check the Excel formulas?",
  'In a spare copy, enter two units at $35 with zero tax, shipping and discount. The total should be $70. Change the quantity to three and confirm it becomes $105.',
  'The USD workbook has five item rows. Keep the formula cells intact and check the print area before sharing. For longer lists, use the <a href="/invoice-generator/">online invoice editor</a>.'
 ]
};
const fieldChecks={
 "/invoice/roofing/":["Where does the waste allowance belong?","On a 1,500 sq ft roof, a 10% material allowance buys 1,650 sq ft of coverage. If installation is priced on measured area, keep labor at 1,500 sq ft. Check whether the materials row already includes waste before adding extra bundles."],
 "/invoice/landscaping/":["Separate installation from seasonal visits","A planting job might include the first watering. List the plants and installation on this invoice, then identify the first separately billable maintenance visit by date. Use a <a href=\"/invoice/lawn-care/\">lawn care invoice</a> for the ongoing mowing schedule."],
 "/invoice/trucking/":["How much detention can I bill?","A driver checks in at 9 a.m. and leaves at 12:30 p.m. With two free hours and billing by the half hour, the charge is 1.5 hours. At $60 per hour that adds $90. Match both times to the load reference on the <a href=\"/bill-of-lading-generator/\">bill of lading</a> and list fuel separately."],
 "/invoice/cleaning/":["What changes when a visit is skipped?","For a weekly contract billed per completed visit, show the three dates actually serviced in a four-visit month. If the customer approved carpet cleaning once, enter its area once. Keep any agreed cancellation fee on its own line."],
 "/invoice/contractor/":["How do I show an installment already paid?","For a $3,000 job billed in full, a confirmed $900 deposit leaves $2,100 due. Reference the deposit receipt and apply the payment once. If the first $900 was invoiced separately, reconcile that invoice before you bill the next phase."],
 "/invoice/photography/":["Does the package include editing?","If a package covers 20 edited images and the client orders 26, bill only the six extra edits. At $15 each that adds $90. Describe any separate usage license by channel, territory and term so the client can distinguish it from the editing fee."],
 "/invoice/construction/":["Reconciling this draw with earlier billing","Suppose completed work totals $18,000 and prior gross billings total $12,000. This draw starts at $6,000 before retainage. Compare the earlier invoices with the draw schedule. A late payment on a previous draw belongs in the <a href=\"/invoice-tracker/\">tracker</a>."],
 "/invoice/rental/":["What happens when equipment returns early?","For two lifts rented at $90 per day, record each return separately. If one is billable for two days and the other for three, the five lift-days total $450. Keep the return tickets with the invoice."],
 "/invoice/web-development/":["Where does maintenance start?","Use the acceptance date to close the launch milestone. If the build includes 30 days of support, state the first paid maintenance period explicitly. Put approved changes outside that scope on separate rows with ticket references."],
 "/invoice/towing/":["Which miles belong on the towing invoice?","When the agreed rate covers only loaded miles, use the distance from pickup to drop-off. A six-mile approach followed by a 14-mile tow produces 14 billable miles. Show any agreed call-out fee separately."],
 "/invoice/electrical/":["Matching a permit fee to the work order","Pair each permit reference with its service address. If two circuit repairs share a single $75 permit, enter the fee once. Show the labor and materials for each repair independently."],
 "/estimate/cleaning/":["How much carpet is in scope?","Sketch the rooms before pricing. A 12 × 15 ft room and a 10 × 12 ft room total 300 sq ft. Mark any excluded closets, stairs and area rugs on the estimate so the crew can confirm the same scope on arrival."]
};

export function editCopy(page,path){
 const title=titles[path]?.replaceAll("&","&amp;");
 if(title)page=page.replace(/<title>[^<]*<\/title>/,"<title>"+title+" | Invoice Builder Kit</title>")
  .replace(/<meta property="og:title" content="[^"]*">/,'<meta property="og:title" content="'+title+'">');
 if(descriptions[path])page=page.replace(/(<meta (?:name="description"|property="og:description") content=")[^"]*"/g,(_,prefix)=>prefix+descriptions[path]+'"');
 if(fieldChecks[path]){
  const [heading,copy]=fieldChecks[path];
  const marker='<h2>How to use this tool</h2>';
  if(!page.includes(marker))throw Error("Missing field guide "+path);
  page=page.replace(marker,()=>'<h2>'+heading+'</h2><p>'+copy+'</p>');
 }
 if(notes[path]){
  const [heading,first,second]=notes[path];
  const block=/<div class="details"><section><h2>How to use this tool<\/h2>.*?<\/section>/;
  if(!block.test(page))throw Error("Missing guide "+path);
  page=page.replace(block,()=>'<div class="details"><section><h2>'+heading+'</h2><p>'+first+'</p><p>'+second+'</p></section>');
 }
 if(path==="/accounts-receivable-aging-report/")page=page.replace("Of $1,400 outstanding, $800 is overdue.","Of $1,400 outstanding, $800 is overdue. That is 57.1% of the open balance ($800 ÷ $1,400). The $350 and $450 belong in different buckets because their due dates differ.");
 if(path==="/statement-of-account-template/")page=page.replace("When should I send a customer statement?</h2>",'What if the opening balance is wrong?</h2><p>Compare the first line with the closing balance on the previous statement. If the entire $300 comes from one unpaid February invoice, adding that invoice again in March would overstate the $700 balance by $300.</p><h2>When should I send a customer statement?</h2>');
 return readerGuide(page,path);
}

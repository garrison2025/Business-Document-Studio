// Public search titles. Each tool retains its more detailed on-page heading.
const titles = {
 "/":"Free Invoicing Tools & Business Templates",
 "/invoice-generator/":"Free Invoice Generator | PDF, Word & Excel",
 "/quote-generator/":"Free Quote Generator for Business Quotes",
 "/estimate-generator/":"Free Estimate Generator & Work Estimate Form",
 "/receipt-generator/":"Free Receipt Maker for Customer Payments",
 "/purchase-order/":"Free Purchase Order Template & Generator",
 "/rent-receipt/":"Free Rent Receipt Template | Word & PDF",
 "/invoice-templates/":"Free Invoice Templates by Industry & Format",
 "/invoice-templates/excel/":"Excel Invoice Template with Formulas",
 "/invoice-templates/google-sheets/":"Invoice Template for Google Sheets (XLSX)",
 "/invoice-templates/pdf/":"PDF Invoice Templates | Blank Forms & Samples",
 "/invoice/auto-repair/":"Auto Repair Invoice Template for Mechanics",
 "/invoice/cleaning/":"Cleaning Service Invoice Template & Maker",
 "/invoice/construction/":"Construction Invoice & Progress Billing",
 "/invoice/contractor/":"Contractor Invoice Template for Labor & Parts",
 "/invoice/electrical/":"Electrical Invoice Template for Electricians",
 "/invoice/rental/":"Rent Invoice Template & Generator",
 "/invoice/web-development/":"Web Development Invoice Template",
 "/estimate/cleaning/":"Carpet Cleaning Estimate Template & Maker",
 "/invoice-calculator/":"Invoice Calculator | Tax, Discounts & Balance",
 "/markup-calculator/":"Markup vs. Margin Calculator",
 "/invoice-tracker/":"Free Invoice Tracker | Excel Template & Online",
 "/invoice/property-management/":"Property Management Invoice Template",
 "/invoice/commercial-invoice/":"Commercial Invoice Template & Generator",
 "/statement-of-account-template/":"Statement of Account Template | Excel & PDF",
 "/accounts-receivable-aging-report/":"Accounts Receivable Aging Report & Calculator"
};
const descriptions = {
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
export function editCopy(page,path){
 const title=titles[path]?.replaceAll("&","&amp;");
 if(title)page=page.replace(/<title>[^<]*<\/title>/,"<title>"+title+" | Invoice Builder Kit</title>")
  .replace(/<meta property="og:title" content="[^"]*">/,'<meta property="og:title" content="'+title+'">');
 if(descriptions[path])page=page.replace(/(<meta (?:name="description"|property="og:description") content=")[^"]*"/g,(_,prefix)=>prefix+descriptions[path]+'"');
 if(notes[path]){
  const [heading,first,second]=notes[path];
  const block=/<div class="details"><section><h2>How to use this tool<\/h2>.*?<\/section>/;
  if(!block.test(page))throw Error("Missing guide "+path);
  page=page.replace(block,()=>'<div class="details"><section><h2>'+heading+'</h2><p>'+first+'</p><p>'+second+'</p></section>');
 }
 if(path==="/accounts-receivable-aging-report/")page=page.replace("Of $1,400 outstanding, $800 is overdue.","Of $1,400 outstanding, $800 is overdue. That is 57.1% of the open balance ($800 ÷ $1,400). The $350 and $450 belong in different buckets because their due dates differ.");
 if(path==="/statement-of-account-template/")page=page.replace("When should I send a customer statement?</h2>",'What if the opening balance is wrong?</h2><p>Compare the first line with the closing balance on the previous statement. If the entire $300 comes from one unpaid February invoice, adding that invoice again in March would overstate the $700 balance by $300.</p><h2>When should I send a customer statement?</h2>');
 return page;
}

import {structuredXlsx} from "../preview/structured-export.mjs";
import {makeTrackerRegister} from "../preview/tracker-register.mjs";
import {reportPdf} from "../preview/report-pdf.mjs";
import {zip,xml} from "../preview/exports.mjs";

export const reportPages=[
 ["P85","/statement-of-account-template/","/invoice-tracker/","Statement of Account Template","statement"],
 ["P86","/accounts-receivable-aging-report/","/invoice-tracker/","Accounts Receivable Aging Report","aging"]
];
export const reportCopy=[
 "Download a statement of account template for Excel or prepare a customer statement with opening balance, invoices, payments and credits. Export PDF or Excel.",
 "Calculate days past due and split open invoices into five aging buckets. Import an Excel register, check unpaid customers and export the report."
];
function statementBook(){
 const text=(ref,v)=>'<c r="'+ref+'" t="inlineStr"><is><t>'+xml(v)+'</t></is></c>';
 const row=(n,body)=>'<row r="'+n+'">'+body+'</row>';
 const formula=(ref,v)=>'<c r="'+ref+'"><f>'+xml(v)+'</f><v>0</v></c>';
 let rows=row(1,text("A1","Statement of account"))+row(2,text("A2","Business")+text("C2","Customer"))+row(3,text("A3","Period")+text("C3","Currency"))+row(4,text("A4","Opening balance")+text("D4","Enter amount in E4"))+row(5,["Date","Reference","Charges / refunds","Payments / credits","Balance"].map((v,i)=>text("ABCDE"[i]+5,v)).join(""));
 for(let i=6;i<56;i++)rows+=row(i,formula("E"+i,"ROUND("+ (i===6?"E4":"E"+(i-1))+"+C"+i+"-D"+i+",3)"));
 rows+=row(56,text("A56","Closing balance")+formula("E56","E55"));
 const ns="http://schemas.openxmlformats.org/",sheet=ns+"spreadsheetml/2006/main",rel=ns+"officeDocument/2006/relationships";
 const links=(kind,path)=>'<Relationships xmlns="'+ns+'package/2006/relationships"><Relationship Id="rId1" Type="'+rel+'/'+kind+'" Target="'+path+'"/></Relationships>';
 return zip({
  "[Content_Types].xml":'<Types xmlns="'+ns+'package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
  "_rels/.rels":links("officeDocument","xl/workbook.xml"),
  "xl/workbook.xml":'<workbook xmlns="'+sheet+'" xmlns:r="'+rel+'"><sheets><sheet name="Statement" sheetId="1" r:id="rId1"/></sheets><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>',
  "xl/_rels/workbook.xml.rels":links("worksheet","worksheets/sheet1.xml"),
  "xl/worksheets/sheet1.xml":'<worksheet xmlns="'+sheet+'"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><cols><col min="1" max="5" width="24" customWidth="1"/></cols><sheetData>'+rows+'</sheetData><pageSetup fitToWidth="1" fitToHeight="1"/></worksheet>'
 });
}
export function reportLanding(i,crumb,entry){
 const [,path,,name]=reportPages[i],other=reportPages[1-i],isAge=i===1;
 const sample=isAge?{
 rows:[["Document","Accounts receivable aging report"],["As of","2026-03-31"],["Business","Elm Studio (example)"],["Outstanding","USD 1,400.00"]],
 items:[["Invoice","Customer","Due","Days late","Open USD"],["A-16","Birch Co","2026-04-10","0","600.00"],["A-15","Birch Co","2026-03-21","10","350.00"],["A-14","Oak Co","2026-02-14","45","450.00"]],
 notice:"Fictional example. A-14 has a 600.00 charge and a 150.00 payment."
 }:{
 rows:[["Document","Statement of account"],["Business","Elm Studio (example)"],["Customer","Birch Co"],["Period","March 2026"],["Opening balance","USD 300.00"],["Closing balance","USD 700.00"]],
 items:[["Date","Reference","Activity","Change","Balance"],["2026-03-04","A-18","Invoice","650.00","950.00"],["2026-03-20","A-18","Payment","-200.00","750.00"],["2026-03-24","A-18","Credit","-50.00","700.00"]],
 notice:"Fictional example. All amounts in USD."
 };
 const workbook=isAge?"invoice-register.xlsx":"statement-template.xlsx";
 const assets={[workbook]:isAge?makeTrackerRegister([]):statementBook(),"example.pdf":reportPdf(sample),"example.xlsx":structuredXlsx(sample)};
 const download=(file,label)=>'<a download href="'+path+file+'">'+label+'</a>';
 const intro=isAge?"Which invoices need a follow-up?":"What does one customer still owe?";
 const steps=isAge?'<h2>How to prepare an aging report in Excel and online</h2><p>Fill the Invoice Register sheet with one row per open invoice. Enter the remaining balance in Total, format both dates as text in YYYY-MM-DD form, enter issued for Status and 0 for BDS transaction count. Keep the header and sheet name. Import this values-only workbook in the calculator. For payment history, use the local tracker instead.</p><h2>How to read an accounts receivable aging report</h2><p>Count calendar days from the due date, including weekends. An invoice due today is current. The four overdue ranges are 1–30, 31–60, 61–90 and over 90 days. Review older balances first and check for missing payments before sending a reminder.</p>':'<h2>How to fill out the Excel template</h2><p>Use one customer and currency per copy. Add names in B2 and D2, the period in B3 and currency in D3. Enter the previous closing balance in E4. In rows 6–55 enter dates and references, then put positive charges and refunds in column C and payments and credits in column D. Column E carries the running balance through to E56.</p><h2>When should I send a customer statement?</h2><p>Send it at month end or when a customer asks how a payment was applied. Check that the opening balance matches the prior statement and list each payment once. A statement summarizes activity across invoices. To request payment for a new sale, create an <a href="/invoice-generator/">invoice</a>.</p>';
 const example=isAge?"On March 31, A-14 is 45 days late. A payment of $150 reduces the $600 charge to $450. Of $1,400 outstanding, $800 is overdue.":"A $300 opening balance plus $650 in new charges, less a $200 payment and a $50 credit, leaves $700 due.";
 const table=sample.items.map((r,n)=>'<tr>'+r.map(v=>n?'<td>'+v+'</td>':'<th scope="col">'+v+'</th>').join("")+'</tr>').join("");
 return {assets,content:crumb+'<section class="group"><p>'+intro+'</p><h1>'+name+'</h1><p>'+reportCopy[i]+'</p><div class="report-links">'+entry+' '+download(workbook,isAge?"Download Excel import template":"Download Excel template")+'</div></section><section class="group report-example"><h2>'+name+' example</h2><p>'+example+'</p><div class="report-scroll" tabindex="0"><table>'+table+'</table></div><div class="report-links">'+download("example.pdf","Sample PDF")+download("example.xlsx","Sample Excel file")+'</div></section><section class="group">'+steps+'<p>Work with saved invoices in the <a href="/invoice-tracker/">client payment tracker</a> or open the <a href="'+other[1]+'">'+other[3]+'</a>.</p></section>'};
}
export function reportEditor(i){
 const name=reportPages[i][3],age=i===1;
 return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>${name} | Local workspace</title><link rel="stylesheet" href="../reports.css"><script type="module" src="../reports.mjs"></script></head><body data-report="${age?"aging":"statement"}"><header class="report-nav"><a href="/invoice-tracker/">← Invoice tracker</a><a href="${reportPages[1-i][1]}">${age?"Customer statements":"Aging report"} →</a></header>
 <main id="main-content"><p class="kicker">RECEIVABLES / LOCAL WORKSPACE</p><h1>${age?"Invoice aging calculator":"Customer statement generator"}</h1>
 <p>Use saved invoices or enter figures for a one-time report. Changes here stay in this tab and never update the ledger.</p>
 <div class="layout"><section><h2>Report settings</h2>
 <label>Data source<select id="source"><option value="manual">Enter manually</option><option value="saved">Local invoice tracker</option>${age?'<option value="file">Excel register</option>':""}<option value="sample">Fictional example</option></select></label>
 <div id="manual"><label>Business<input id="business" maxlength="160"></label>${age?"":'<label>Customer<input id="customer" maxlength="160"></label><label>Opening balance<input id="opening" inputmode="decimal" value="0"></label>'}
 <label>Currency<select id="currency">${["USD","GBP","EUR","AUD","CAD","JPY","KWD"].map(c=>"<option>"+c+"</option>").join("")}</select></label></div>
 ${age?'<label id="upload" hidden>Invoice Register (.xlsx)<input type="file" id="file" accept=".xlsx"><small>Use outstanding amounts only. Format dates as text (YYYY-MM-DD). Status must be issued and transaction count 0.</small></label>':""}
 <label id="group" hidden>${age?"Business and currency":"Customer, business and currency"}<select id="account"></select></label>
 ${age?"":'<label>From<input type="date" id="start"></label>'}<label>${age?"As of":"Through"}<input type="date" id="end"></label>
 <p id="note"></p><div class="actions"><button id="pdf">Download PDF</button><button id="excel">Excel</button></div><p id="error" role="alert"></p></section>
 <div class="stack"><section id="inputPanel"><h2>${age?"Open invoices":"Account activity"}</h2><div id="lines"></div><button id="add">+ Add ${age?"invoice":"transaction"}</button></section>
 <section><p class="kicker" id="caption"></p><h2 id="amount" aria-live="polite">—</h2><div id="bars"></div><div id="output"></div></section></div></div></main></body></html>`;
}

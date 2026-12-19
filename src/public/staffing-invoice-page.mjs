import {mkdir,readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {staffingRoute,staffingProfile} from "../core/staffing-invoice.mjs";
import {compileIndustry,industryRows} from "../core/industry.mjs";
import {structuredDocx,structuredXlsx} from "../preview/structured-export.mjs";
import {makeStructuredBlankPdf} from "../preview/structured-pdf.mjs";

const path=staffingRoute.path;
const title="Free Staffing Agency Invoice Template";
const h1="Staffing Agency Invoice Generator";
const desc="Bill a client for approved staffing hours or an agreed placement fee. Include the billing period and PO, and export Word, Excel or printable PDF.";
const sample={
 path,number:"DEMO-STA-104",business:"Example Harbor Staffing",customer:"Example Juniper Warehouse",
 date:"2026-06-08",target:"2026-07-08",currency:"USD",fields:{assignment:"WH-104",start:"2026-06-01",end:"2026-06-07",purchaseOrder:"EX-PO-402",approval:"EX-TS-106"},
 lines:[
  {category:"approved-hours",description:"Warehouse coverage",workerCode:"W-01",quantity:"8",price:"25.00",taxRate:"0"},
  {category:"approved-hours",description:"Warehouse coverage",workerCode:"W-02",quantity:"8",price:"25.00",taxRate:"0"},
  {category:"agency-service-fee",description:"Agreed agency service fee",quantity:"1",price:"100.00",taxRate:"0"}
 ],scope:"",notes:"Fictional approved billing example; not a rate benchmark.",mode:"items",discount:"0",inclusive:false
};
const demo=compileIndustry(sample);
const blank=()=>({
 rows:[["Document",title],...["Invoice number","Agency","Bill to","Issue date","Due date","Currency",...staffingProfile.fields.map(x=>x[1])].map(k=>[k,""])],
 items:[["Role or charge","Worker code","Qty","Unit","Unit price","Gross"],...Array.from({length:4},()=>Array(6).fill(""))],
 totals:[["Subtotal",""],["Discount",""],["Tax",""],["Total",""]],
 notes:"",notice:"Blank template. Enter the client billing amounts you agreed to; quantities and totals are manual."
});
const exampleFees=compileIndustry({...sample,number:"DEMO-STA-105",fields:{...sample.fields,assignment:"DP-019",start:"2026-06-08",end:"2026-06-08",purchaseOrder:"",approval:"EX-FEE-019"},
 lines:[{category:"placement-fee",description:"Agreed direct-hire placement fee",quantity:"1",price:"1800.00",taxRate:"0"}]});

function staffingBody(esc,origin){
 const e=esc, data=industryRows(demo);
 const row=(values,tag)=>values.map(v=>'<'+tag+'>'+e(v)+'</'+tag+'>').join("");
 return '<nav class="crumb" aria-label="Breadcrumb"><a href="/invoice-templates/">Invoice templates</a> / <span aria-current="page">Staffing agency</span></nav>'+
 '<section class="hero"><p class="eyebrow">CLIENT BILLING · STAFFING</p><h1>'+e(h1)+'</h1><p>'+e(desc)+'</p><div class="receipt-actions"><a class="primary" rel="noreferrer" href="'+e(origin+path)+'">Open private tool</a><a class="secondary" href="#staffing-files">Get a blank file</a></div><p class="small">Development preview. Opens the isolated workspace. No document data is passed in the link.</p></section>'+
 '<section class="group" aria-labelledby="staffing-kind"><h2 id="staffing-kind">What are you billing for?</h2><div class="tools"><article class="tool"><h3>Temporary or contract hours</h3><p>Use the approved time record from your client. Enter each worker code, approved hours and the agreed client rate. If the client agreed to a separate agency service fee, enter it on its own line. If the client approved a different rate for some hours, enter a separate charge at that rate. Do not use the worker pay rate.</p></article><article class="tool"><h3>Direct-hire placement</h3><p>Use quantity one and enter the fixed fee already agreed with the client. Record the relevant date or billing period and the agreement milestone reference. This editor does not decide whether a fee is earned.</p></article></div></section>'+
 '<section class="group specialist-example" aria-labelledby="staffing-example"><h2 id="staffing-example">Reconcile approved hours to the client PO</h2><div class="sample"><p class="eyebrow">FICTIONAL EXAMPLE · NOT A REAL INVOICE</p><p>Assignment '+e(demo.fields.assignment)+' · June 1–7, 2026 · Client PO '+e(demo.fields.purchaseOrder)+' · Approved time '+e(demo.fields.approval)+'.</p><table><thead><tr>'+row([data.items[0][0],data.items[0][1],data.items[0][2],data.items[0][4],data.items[0][6]],'th')+'</tr></thead><tbody>'+data.items.slice(1).map(r=>'<tr>'+row([r[0],r[1],r[2],r[4],r[6]],'td')+'</tr>').join("")+'</tbody></table><p><strong>Total to bill: '+e(demo.currency+" "+demo.totals.total)+'</strong></p><p>In a separate direct-hire invoice, fictional placement DP-019 has one agreed fee of '+e(exampleFees.currency+" "+exampleFees.totals.total)+'. Hours and fee in these examples are illustrative, not recommended rates.</p></div></section>'+
 '<section class="group" id="staffing-files"><h2>Download the blank staffing invoice</h2><p>Choose Word for an editable document, Excel for a manual worksheet, or a printable PDF to complete by hand. Blank downloads do not calculate totals. The browser editor calculates from entered quantities and rates and exports a completed snapshot.</p><div class="tools">'+[["blank-template.docx","Blank Word · DOCX"],["blank-template.xlsx","Blank Excel · XLSX"],["blank-letter.pdf","Blank PDF · US Letter"],["blank-a4.pdf","Blank PDF · A4"]].map(([file,name])=>'<a class="tool" download href="'+e(path+file)+'"><strong>'+e(name)+'</strong></a>').join("")+'</div></section>'+
 '<section class="group"><h2>Do these checks before sending</h2><ol><li>Match the period and approved hours to your client record. Use an assignment reference instead of personal identifiers when the client can reconcile it.</li><li>Check which PO or approval reference your client requires. Keep periods and purchase orders separate when their billing instructions require it.</li><li>Review the exported total and send it yourself. This tool does not approve time, send invoices, calculate payroll, interpret labor rules or determine tax treatment. Any tax rate entered is supplied by you.</li></ol><p><a href="/invoice/hourly/">Need a general hourly invoice?</a> · <a href="/invoice-templates/">Browse other invoice templates</a></p></section>';
}

export async function buildStaffingPages({publicRoot,privateRoot,origin,shell,esc}){
 const out=join(publicRoot,path), workspace=join(privateRoot,path);
 await mkdir(out,{recursive:true});
 await mkdir(workspace,{recursive:true});
 await writeFile(join(out,"index.html"),shell(title,desc,staffingBody(esc,origin)));
 const b=blank();
 await writeFile(join(out,"blank-template.docx"),structuredDocx(b));
 await writeFile(join(out,"blank-template.xlsx"),structuredXlsx(b));
 for(const paper of ["letter","a4"])await writeFile(join(out,"blank-"+paper+".pdf"),makeStructuredBlankPdf(b,{paper,compactFields:true}));
 const generic=await readFile(join(privateRoot,"industry.html"),"utf8");
 const editor=generic.replace(/(href|src)="\.\//g,'$1="../../')
  .replace(/<body(?=[\s>])/,'<body data-preset="'+esc(path)+'"')
  .replace("<title>Industry documents","<title>Staffing agency invoice")
  .replace("<h1>Industry documents</h1>","<h1>Staffing agency invoice</h1>")
  .replace('<p class="muted">Build a draft invoice, estimate or quotation with industry-specific charges and details.</p>','<p class="muted" id="staffingInstructions">Prepare a client invoice for approved staffing hours or an agreed placement fee. Enter the assignment reference and both period dates. Use worker codes, not names; for fixed fees use quantity one.</p>');
 if(editor===generic||!editor.includes('data-preset="'+path+'"'))throw Error("Missing staffed invoice editor markup");
 await writeFile(join(workspace,"index.html"),editor);
}

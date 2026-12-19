import {mkdir,readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {compileIndustry,industryRows} from "../core/industry.mjs";
import {interiorDesignRoute,interiorDesignProfile,sampleInteriorDesignInvoice} from "../core/interior-design-invoice.mjs";
import {structuredDocx,structuredXlsx} from "../preview/structured-export.mjs";
import {makeStructuredBlankPdf} from "../preview/structured-pdf.mjs";

export const interiorDesignPreviewMetadata=Object.freeze({
 id:"P80",researchId:"P80-DESIGN-MILESTONE-20261219",path:interiorDesignRoute.path,primaryIntent:"interior design invoice",indexable:false
});

const title="Interior Design Invoice Template";
const description="Bill a design phase for a specific room or space. Separate the agreed milestone fee, studio-paid purchase reimbursements and additional hours.";
const parts=interiorDesignRoute.path.split("/").filter(Boolean);
const FILES=["blank-template.docx","blank-template.xlsx","blank-letter.pdf","blank-a4.pdf","example-reading-room.docx","example-reading-room.xlsx"];
const drawing='<svg viewBox="0 0 440 190" xmlns="http://www.w3.org/2000/svg" width="100%" role="img" aria-labelledby="id-plan-title id-plan-desc"><title id="id-plan-title">Fictional reading room handoff sketch</title><desc id="id-plan-desc">Three callouts show the layout discussed at the milestone, sample boards recorded in the purchase log, and the separate onsite check at the reading chair.</desc><rect x="2" y="2" width="436" height="186" rx="5" fill="#f7f2e9" stroke="#776259"/><path d="M26 35h176v122H26z M27 78h175M27 116h175" fill="none" stroke="#75655c" stroke-width="1.5"/><path d="M48 55h52 M48 92h30v16H48z M64 128h33v16H64z M97 136l17 16" fill="none" stroke="#772e31" stroke-width="2"/><path d="M202 55h30 M202 100h30 M202 140h30" stroke="#75655c"/><g fill="#3d3029" font-family="Georgia, serif" font-size="12"><text x="238" y="59">01  Layout review</text><text x="238" y="104">02  Purchase log</text><text x="238" y="144">03  Onsite light check</text></g></svg>';

export function interiorDesignBlank(){
 return {
  rows:[["Document","Interior design invoice"],...["Invoice number","Design studio","Client","Issue date","Due date","Currency",...interiorDesignProfile.fields.map(([,label])=>label)].map(label=>[label,""])],
  items:[["Item / charge","Qty","Unit","Unit price","Tax %","Gross"],...Array.from({length:3},()=>Array(6).fill(""))],
  totals:[["Subtotal",""],["Discount",""],["Tax",""],["Total",""]],
  notes:"",notice:"Blank billing form. Verify the scope and amounts before issuing it. This is not a receipt or purchase order."
 };
}

function article(origin,draft,rows,esc){
 const path=interiorDesignRoute.path,editor=esc(origin.replace(/\/$/,"")+path);
 const download=(name,label)=>'<a download href="'+esc(path+name)+'">'+label+'</a>';
 const amounts=rows.items.slice(1).map(r=>'<tr><th scope="row">'+esc(r[0].split(": ")[0])+'</th><td>'+esc(r[1]+" × $"+r[3])+'</td><td>'+esc("$"+r[5])+"</td></tr>").join("");
 return '<nav class="crumb" aria-label="Breadcrumb"><a href="/">All tools</a> / Interior design invoice</nav>'+
 '<section class="hero"><p class="eyebrow">DESIGN STUDIO BILLING</p><h1>'+title+'</h1><p>'+description+'</p><a class="primary" aria-label="Open interior design invoice generator" rel="noreferrer" href="'+editor+'">Open private tool</a> <a class="secondary" href="#design-downloads">Download a blank template</a></section>'+
 '<section class="group" aria-labelledby="reading-room-example"><h2 id="reading-room-example">A reading room: what the client is paying for</h2><p>A designer presents a new lighting plan and furniture layout for one room. The project agreement calls for a fee at that milestone. The studio already bought sample boards for the review, and the client separately approved an extra two-hour site visit. The three amounts appear as separate lines, so the client can check each against the agreement or purchase log.</p>'+
 '<figure>'+drawing+'<figcaption>Fictional project sketch. The three labels tie work or costs to the examples below; this is not a construction drawing.</figcaption></figure>'+
 '<div class="sample"><p><strong>'+esc(draft.fields.roomSpace)+'</strong> · '+esc(draft.fields.designPhase)+' · '+esc(draft.fields.designProject)+'</p><p><strong>Milestone:</strong> '+esc(draft.fields.billingMilestone)+'<br><strong>Purchase record:</strong> '+esc(draft.fields.purchaseEvidence)+'</p>'+
 '<table><caption>Fictional bill, before tax</caption><thead><tr><th scope="col">Charge</th><th scope="col">Basis</th><th scope="col">Amount</th></tr></thead><tbody>'+amounts+'</tbody><tfoot><tr><th scope="row" colspan="2">Example total</th><td>'+esc(rows.totals.at(-1)[1])+'</td></tr></tfoot></table>'+
 '<p>All $800 is billed in this example. The $120 reimburses something the studio bought; it is not a deposit received, a credit or an instruction to a supplier.</p><p>'+download(FILES[4],"Fictional Word example")+' · '+download(FILES[5],"Fictional Excel example")+'</p></div></section>'+
 '<section class="group"><h2>Check which part of the job you are billing</h2>'+
 '<h3>Design milestone</h3><p>Name the room and the phase, then say what makes this charge due under the agreement. For a completed handoff, identify what was delivered and when. Do not mark procurement or installation complete just because the design review happened.</p>'+
 '<h3>Reimbursement versus a fee</h3><p>For an approved purchase that your studio has already paid for, enter a receipt or purchase-log reference. Keep supplier payment details out of the invoice. Put a separately agreed procurement service fee on its own line; don’t use a reimbursement to charge for planned items or to record money received from the client.</p>'+
 '<h3>Time outside the stage fee</h3><p>Use hours and the approved rate only for time not already included in the fixed stage fee. In the example, the additional onsite light check is billed separately; preparing the layout was included in the stage fee.</p></section>'+
 '<section class="group" id="design-downloads"><h2>Blank interior design invoice downloads</h2><p>Download a Word document, a manual Excel worksheet or a printable PDF. Use the private browser editor for precise totals and a completed Word, Excel or print-to-PDF copy. Files are not sent by the site.</p><p>'+download(FILES[0],"Blank Word DOCX")+' · '+download(FILES[1],"Blank Excel XLSX (manual)")+' · '+download(FILES[2],"Blank US Letter PDF")+' · '+download(FILES[3],"Blank A4 PDF")+'</p></section>'+
 '<section class="group"><h2>When to use a different document</h2><p>Use an <a href="/estimate-generator/">estimate</a> for a not-yet-agreed furnishings budget. A <a href="/invoice/graphic-design/">graphic design invoice</a> documents asset deliverables rather than rooms and purchases. Record money the client actually pays using the <a href="/invoice-tracker/">invoice tracker</a> after issuance, not as a second invoice charge.</p></section>';
}

export async function buildInteriorDesignPages({publicRoot,privateRoot,origin,shell,esc}){
 const publicDir=join(publicRoot,...parts),privateDir=join(privateRoot,...parts);
 await Promise.all([mkdir(publicDir,{recursive:true}),mkdir(privateDir,{recursive:true})]);
 const draft=compileIndustry(sampleInteriorDesignInvoice()),rows=industryRows(draft),blank=interiorDesignBlank();
 const html=shell(title,description,article(origin,draft,rows,esc));
 const workspace=await readFile(join(privateRoot,"industry.html"),"utf8");
 const notIndexed=/<meta name="robots" content="noindex,nofollow">/;
 if(!notIndexed.test(html)||!notIndexed.test(workspace)||!/<body(?:\s|>)/.test(workspace))throw Error("P80 requires non-indexable public/industry pages.");
 const prefix="../".repeat(parts.length),privateHtml=workspace.replace(/(href|src)="\.\//g,'$1="'+prefix).replace(/<body(?=[\s>])/,'<body data-preset="'+esc(interiorDesignRoute.path)+'"')
  .replace('<title>Industry documents | Document Studio</title>','<title>Interior Design Invoice Generator | Document Studio</title>')
  .replace('<h1>Industry documents</h1>','<h1 data-interior-heading>Interior Design Invoice Generator</h1>');
 const exported=[structuredDocx(blank),structuredXlsx(blank),makeStructuredBlankPdf(blank,{paper:"letter",compactFields:true}),makeStructuredBlankPdf(blank,{paper:"a4",compactFields:true}),structuredDocx(rows),structuredXlsx(rows)];
 await Promise.all([
   writeFile(join(publicDir,"index.html"),html),writeFile(join(privateDir,"index.html"),privateHtml),
   ...FILES.map((f,i)=>writeFile(join(publicDir,f),exported[i]))
 ]);
}

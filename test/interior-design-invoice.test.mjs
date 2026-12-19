import {firstWaveRoutes} from "../src/config/v14-first-wave.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import {compileIndustry,industryRows} from "../src/core/industry.mjs";
import {industryRoutes,frozenIndustryRoutes} from "../src/core/industry-config.mjs";
import {sampleInteriorDesignInvoice} from "../src/core/interior-design-invoice.mjs";
import {canonicalIndustry,newIndustry,reviseIndustry,cleanIndustryHistory} from "../src/core/industry-workflow.mjs";
import {makeDocumentBackup,parseDocumentBackup} from "../src/core/document-backup.mjs";
import {interiorDesignPreviewMetadata,interiorDesignBlank} from "../src/public/interior-design-invoice-page.mjs";
import {structuredXlsx} from "../src/preview/structured-export.mjs";

test("R80: milestone fee, studio reimbursement, and separately agreed hours exactly total USD 800.00",()=>{
 const input=sampleInteriorDesignInvoice(),d=compileIndustry(input),out=industryRows(d);
 assert.equal(d.path,"/invoice/interior-design/");
 assert.equal(d.totals.subtotal,"800.00");
 assert.equal(d.totals.tax,"0.00");
 assert.equal(d.totals.total,"800.00");
 assert.deepEqual(d.lines.map(l=>[l.category,l.unit,l.gross]),[
  ["stage-fee","phase","500.00"],["purchase-reimbursement","expense","120.00"],["design-hours","hour","180.00"]
 ]);
 for(const [k,v] of [["Room or space billed","Reading room"],["Design phase","Concept design"],["Milestone billed / work delivered",input.fields.billingMilestone],["Purchase evidence reference (when reimbursing)","Example receipt LOG-17"]])assert.deepEqual(out.rows.find(r=>r[0]===k),[k,v]);
 assert.deepEqual(out.items.slice(1).map(r=>r[0].split(":")[0]),["Design stage fee","Studio-paid purchase reimbursement","Additional design hours"]);
 assert.equal(out.totals.at(-1)[1],"USD 800.00");
 assert.match(out.notice,/No payment recorded.*not money received.*does not place orders/s);
 assert.equal(out.xlsxWrapDescriptions,true);
 const workbook=Buffer.from(structuredXlsx(out)),sheet=workbook.toString();
 assert.ok(workbook.includes(Buffer.from("xl/styles.xml")));
 assert.match(sheet,/wrapText="1"/);
 assert.match(sheet,/<row r="\d+" ht="\d+" customHeight="1"><c r="A\d+" s="1" t="inlineStr"><is><t xml:space="preserve">Studio-paid purchase reimbursement: Studio-paid finish sample boards<\/t>/);
 assert.equal(interiorDesignPreviewMetadata.primaryIntent,"interior design invoice");
 assert.equal(interiorDesignPreviewMetadata.indexable,false);
 assert.ok(interiorDesignBlank().rows.slice(1).every(([,v])=>v===""));
});

test("P80 requires meaningful milestones and purchase evidence only on reimbursement",()=>{
 const one=sampleInteriorDesignInvoice(),edit=(key,value)=>({...one,fields:{...one.fields,[key]:value}});
 for(const [key,label] of [["designProject","project"],["roomSpace","room"],["designPhase","phase"],["billingMilestone","milestone"],["purchaseEvidence","receipt"]]){
  assert.throws(()=>compileIndustry(edit(key,"  ")),new RegExp(label,"i"));
 }
 const noReimbursement=edit("purchaseEvidence","");
 noReimbursement.lines=noReimbursement.lines.filter(l=>l.category!=="purchase-reimbursement");
 assert.equal(compileIndustry(noReimbursement).totals.total,"680.00");
 noReimbursement.lines.push({category:"procurement-service",description:"Agreed supplier coordination",quantity:"1",price:"55",taxRate:"0",source:"manual"});
 assert.equal(compileIndustry(noReimbursement).totals.total,"735.00");
 assert.throws(()=>compileIndustry({...one,mode:"progress"}),/restricted to construction/i);
 assert.throws(()=>compileIndustry({...one,lines:[{...one.lines[0],category:"payment"}]}),/invalid industry charge/i);
});

test("P80 history and workspace backup preserve the milestone and purchase evidence, not funds movement",()=>{
 const asOf="2026-12-19",source=sampleInteriorDesignInvoice();
 const injected={...source,fields:{...source.fields,paymentReceived:"120",paymentCard:"IGNORE-ME"},status:"paid",transactions:[{amount:"120"}]};
 const {input}=canonicalIndustry(injected);
 assert.equal(input.fields.paymentCard,undefined);
 assert.equal(input.fields.paymentReceived,undefined);
 const first=newIndustry(injected,"example-p80"),next=reviseIndustry(first,first.revision,{...source,fields:{...source.fields,billingMilestone:"Clarified the lighting plan handoff"}});
 assert.equal(next.status,"draft");
 assert.equal(cleanIndustryHistory(next).at(-1).input.fields.billingMilestone,source.fields.billingMilestone);
 const raw=makeDocumentBackup([next],[],asOf);
 const back=parseDocumentBackup(raw,asOf);
 assert.equal(back.invoices.length,0);
 assert.deepEqual(back.documents[0].industryInput,next.industryInput);
 assert.equal(cleanIndustryHistory(back.documents[0]).at(-1).input.fields.purchaseEvidence,"Example receipt LOG-17");
 assert.equal(raw.includes("IGNORE-ME"),false);
});

test("P80 is appended without changing any default or legacy route",()=>{assert.deepEqual(industryRoutes.slice(0,frozenIndustryRoutes.length),frozenIndustryRoutes);assert.deepEqual(industryRoutes.slice(frozenIndustryRoutes.length).map(r=>r.path),firstWaveRoutes.map(r=>r.path));assert.equal(firstWaveRoutes.find(r=>r.id==="P80"),interiorDesignPreviewMetadata);});

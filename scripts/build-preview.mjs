import {mkdir,copyFile} from "node:fs/promises";
await mkdir("dist/private-preview/core",{recursive:true});
for(const name of ["index.html","studio.css","studio.mjs","exports.mjs","pdf.mjs","pdf-fonts.mjs","pdf-font-data.mjs","PDF-FONT-LICENSE.txt","tracker.html","tracker.css","tracker.mjs","tracker-store.mjs","workspace-migration.mjs","document-store.mjs","library-store.mjs","operations.html","operations.css","operations.mjs","operation-store.mjs","settlements.html","settlements.css","settlements.mjs","industry.html","industry.css","industry.mjs","calculator.mjs","calculator.css","structured-export.mjs","templates.mjs","templates.css","_headers"])await copyFile("src/preview/"+name,"dist/private-preview/"+name);
for(const name of ["calculations.mjs","ledger.mjs","tracker.mjs","backup.mjs","document-backup.mjs","documents.mjs","quote-lifecycle.mjs","work-workflow.mjs","library.mjs","operations.mjs","operation-workflow.mjs","settlements.mjs","industry-config.mjs","industry.mjs","industry-workflow.mjs","advance-payment.mjs","industry-presets.mjs","calculators.mjs","templates.mjs"])await copyFile("src/core/"+name,"dist/private-preview/core/"+name);
console.log("Development-only preview built. Do not publish as production.");

for(const slug of ["invoice-calculator","invoice-due-date-calculator","markup-calculator"]){await mkdir("dist/private-preview/"+slug,{recursive:true});await copyFile("src/preview/calculators/"+slug+".html","dist/private-preview/"+slug+"/index.html")}

for(const slug of ["","pdf","word","excel","google-docs","google-sheets"]){const dir="dist/private-preview/invoice-templates"+(slug?"/"+slug:"");await mkdir(dir,{recursive:true});await copyFile("src/preview/templates/"+(slug||"index")+".html",dir+"/index.html")}

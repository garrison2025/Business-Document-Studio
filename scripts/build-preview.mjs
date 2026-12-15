import {mkdir,copyFile} from "node:fs/promises";
await mkdir("dist/private-preview/core",{recursive:true});
for(const name of ["index.html","studio.css","studio.mjs","exports.mjs","pdf.mjs","tracker.html","tracker.css","tracker.mjs","tracker-store.mjs","library-store.mjs","operations.html","operations.css","operations.mjs","settlements.html","settlements.css","settlements.mjs","industry.html","industry.css","industry.mjs","_headers"])await copyFile("src/preview/"+name,"dist/private-preview/"+name);
for(const name of ["calculations.mjs","ledger.mjs","tracker.mjs","backup.mjs","library.mjs","operations.mjs","settlements.mjs","industry-config.mjs","industry.mjs"])await copyFile("src/core/"+name,"dist/private-preview/core/"+name);
console.log("Development-only preview built. Do not publish as production.");

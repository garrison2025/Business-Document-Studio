import assert from "node:assert/strict";
import {test} from "node:test";
import {readFileSync} from "node:fs";
import {readerGuide} from "../scripts/reader-guides.mjs";
import {industryHeadings} from "../scripts/industry-guides.mjs";
import {nextDate} from "../src/core/receivables.mjs";

test("Industry headings are specific to the job and actual tool paths",()=>{
 const routes=JSON.parse(readFileSync("src/config/routes.json","utf8"));
 const paths=routes.map(r=>r.path).filter(p=>/^\/(invoice|estimate|quote)\//.test(p));
 assert.deepEqual(Object.keys(industryHeadings).sort(),paths.sort());
 for(let col=0;col<4;col++){
  const titles=paths.map(path=>industryHeadings[path][col]).filter(Boolean);
  assert.equal(new Set(titles).size,titles.length);
 }
});
test("Catalog search text is shared by the server and browser",()=>{
 const label="Compare invoicing templates by file format";
 const html=readFileSync("ui-a7s/generated/invoice-templates.html","utf8");
 assert.ok(html.includes(label));
 assert.ok(readFileSync("ui-a7s/generated/library-island.mjs","utf8").includes(label));
 assert.equal(readerGuide(html,"/invoice-templates/"),html);
});
test("Monthly example agrees with the scheduler and does not drift",()=>{
 const text=readerGuide("<main><h2>Recurring invoices and pre-send checks</h2></main>","/invoice-generator/");
 assert.match(text,/January 31, 2027/);
 for(const period of [1,2]){
  const day=nextDate("2027-01-31","monthly",period);
  assert.ok(text.includes(new Date(day).toLocaleDateString("en-US",{month:"long",day:"numeric",timeZone:"UTC"})));
 }
});

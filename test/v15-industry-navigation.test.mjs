import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {plannedLinks,relatedPages} from "../src/config/planned-links.mjs";
import {industryIntros} from "../src/config/industry-intros.mjs";

const routes=JSON.parse(readFileSync(new URL("../src/config/routes.json",import.meta.url)));
const related=id=>relatedPages(routes.find(r=>r.id===id),routes).map(r=>r.id);
test("industry links preserve approved destinations without self-links or duplicates",()=>{
 const paths=routes.map(r=>r.path);
 for(const page of routes.filter(r=>r.renderer!=="specialized")){
  const targets=relatedPages(page,routes).map(r=>r.path);
  assert.equal(new Set(targets).size,targets.length);
  assert.ok(!targets.includes(page.path));
  for(const required of plannedLinks(page.path,paths))assert.ok(targets.includes(required));
 }
});
test("freight, staffing and trade routes have task-specific next steps",()=>{
 for(const [source,target] of [["P47","P84"],["P75","P06"],["P75","P84"],["P71","P07"],["P19","P50"],["P34","P54"],["P79","P58"],["P58","P79"]]){
  assert.ok(related(source).includes(target),source+" needs "+target);
 }
 for(const source of ["P71","P75","P78"])assert.ok(!related(source).includes("P19"));
});
test("industry introductions are distinct and assigned to real industry pages",()=>{
 const copy=Object.values(industryIntros);
 assert.equal(new Set(copy).size,copy.length);
 for(const id of Object.keys(industryIntros)){
  assert.match(routes.find(page=>page.id===id).path,/^\/(invoice|estimate|quote)\//);
 }
});

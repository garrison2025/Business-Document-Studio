import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const original=JSON.parse(await readFile("src/config/routes.json","utf8"));
const built=JSON.parse(await readFile("dist/page-routing-audit.json","utf8"));
assert.equal(original.length,86);
assert.equal(new Set(original.map(r=>r.path)).size,86);
assert.ok(original.every(r=>r.implemented&&!r.indexable));
assert.deepEqual(original.filter(r=>r.renderer==="specialized").map(r=>r.id),["P81","P82","P83","P84","P85","P86"]);
assert.deepEqual(built.map(r=>r.path),original.map(r=>r.path));
for(const row of original.slice(80)){
 const found=built.find(r=>r.id===row.id);
 assert.equal(found.primaryIntent,row.primaryIntent);
 assert.equal(row.indexPlan,"hold");
}
export const routes=original;

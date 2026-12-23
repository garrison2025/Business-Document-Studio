import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const original=JSON.parse(await readFile("src/config/routes.json","utf8"));
const built=JSON.parse(await readFile("dist/page-routing-audit.json","utf8"));
assert.equal(original.length,80);
assert.equal(built.length,84);
assert.equal(new Set(built.map(r=>r.path)).size,84);
assert.deepEqual(built.slice(0,80).map(r=>r.path),original.map(r=>r.path));
const extra=built.slice(80);
assert.deepEqual(extra.map(r=>r.id),["P81","P82","P83","P84"]);
assert.ok(extra.every(r=>r.indexPlan==="hold"&&!r.indexable&&r.primaryIntent));
export const routes=[...original,...extra.map(({id,path,primaryIntent,indexPlan,indexable})=>
 ({id,path,primaryIntent,indexPlan,indexable,serpSample:false}))];

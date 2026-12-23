import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {invoice,balance,progress,dueDate,markup} from "../src/core/calculations.mjs";
const fixtures=JSON.parse(readFileSync(new URL("./reference-fixtures.json",import.meta.url),"utf8"));
const funcs={M:invoice,P:balance,C:progress,D:dueDate,K:markup};
for(const {id,input,expected} of fixtures)test(id,()=>{const actual=funcs[id[0]](input);if(typeof expected==="string")assert.equal(actual,expected);else for(const [key,value] of Object.entries(expected))assert.deepEqual(actual[key],value);});
test("reject invalid input",()=>{assert.throws(()=>invoice({lines:[["1","NaN","0"]]}));assert.throws(()=>invoice({lines:[["1","1","0"]],discount:"2"}));assert.throws(()=>balance({total:"100",paid:"10",refund:"11"}));assert.throws(()=>dueDate({date:"2026-02-30",net_days:1}));assert.throws(()=>markup({cost:"80",margin_percent:"100"}));});
test("frozen routes remain non-indexable",()=>{const routes=JSON.parse(readFileSync(new URL("../src/config/routes.json",import.meta.url),"utf8"));assert.equal(routes.length,81);assert.equal(new Set(routes.map(r=>r.path)).size,81);assert.ok(routes.every(r=>!r.indexable&&!r.implemented));assert.equal(routes.filter(r=>r.indexPlan==="conditional").length,14);});

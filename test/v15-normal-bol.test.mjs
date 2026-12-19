import {test} from "node:test";
import assert from "node:assert/strict";
import {normalV15Pairs} from "../src/config/v15-route-pairs.mjs";
import {fresh,example,calculate} from "../src/preview/bol84/model.mjs";
import {DB,encode,decode} from "../src/preview/bol84/store.mjs";
import {docx,pdf,xlsx} from "../src/preview/bol84/files.mjs";

test("normal P84 is one canonical pair, no default index and no financial schema identity",()=>{
 const v=normalV15Pairs.find(x=>x.id==="P84");
 assert.deepEqual(v,{id:"P84",path:"/bill-of-lading-generator/",workspacePath:"/workspace/bill-of-lading-generator/",locale:"en-US",indexable:false,title:"Free Bill of Lading Form, Template & Generator"});
 assert.equal(DB,"bds-transport-bol-v1");
 assert.notEqual(DB,"bds-private-tracker");
 assert.equal(Object.hasOwn(fresh(),"payment"),false);
});
test("normal P84 executes real model and outputs Office/PDF; portable shape has no financial schema",()=>{
 const input=example(),actual=JSON.stringify(calculate(input));
 assert.ok(actual.includes("290"),actual);
 assert.ok(actual.includes("carton"),actual);
 for(const f of [docx,xlsx])assert.equal(Buffer.from(f(input)).subarray(0,2).toString(),"PK");
 assert.equal(Buffer.from(pdf(input)).subarray(0,5).toString(),"%PDF-");
 const serialized=encode([{id:"99999999-9999-4999-9999-999999999999",revisions:[input]}]);
 assert.equal(JSON.parse(serialized).version,1);
 assert.equal(JSON.parse(serialized).schemaVersion,undefined);
 assert.deepEqual(decode(serialized)[0].revisions,[input]);
});

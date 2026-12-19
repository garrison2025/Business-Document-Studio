import test from "node:test";
import assert from "node:assert/strict";
import {bookkeeperRoute,bookkeeperProfile,sampleBookkeeperInvoice,validateBookkeeperBilling} from "../src/core/bookkeeper-invoice.mjs";
import {compileIndustry,industryRows} from "../src/core/industry.mjs";
import {bookkeeperBlank,bookkeeperPreviewMetadata} from "../src/public/bookkeeper-invoice-page.mjs";

test("P73/R73: separate fixed monthly bookkeeping from approved backlog hours",()=>{
 const input=sampleBookkeeperInvoice(), d=compileIndustry(input), rendered=industryRows(d);
 assert.equal(bookkeeperRoute.path,"/invoice/bookkeeper/");
 assert.equal(bookkeeperPreviewMetadata.indexable,false);
 assert.equal(d.status,"draft");
 assert.match(d.notice,/No payment recorded/);
 assert.equal(d.totals.total,"370.00");
 assert.deepEqual(d.lines.map(l=>[l.category,l.unit,l.quantity,l.price,l.gross]),[
  ["monthly-package","period","1","250","250.00"],["extra-hours","hour","3","40","120.00"]]);
 assert.deepEqual(d.fields,{start:"2026-11-01",end:"2026-11-30",engagement:"EXAMPLE-SCOPE-14"});
 assert.ok(rendered.items[1][0].startsWith("Monthly bookkeeping package:"));
 assert.ok(rendered.items[2][0].startsWith("Approved extra hours:"));
 assert.ok(rendered.items[2][0].includes("September"));
 assert.equal(rendered.totals.at(-1)[1],"USD 370.00");
 assert.notEqual(rendered.items[1][2],rendered.items[2][2]);
 for(const c of ["payroll","tax-return","audit","deposit","payment"])assert.throws(()=>compileIndustry({...input,lines:[{...input.lines[0],category:c}]}),/Invalid industry charge/);
});
test("P73 needs a valid service period; neither billing date nor invented payment substitutes",()=>{
 const source=sampleBookkeeperInvoice();
 for(const dates of [{start:""},{end:""},{end:"2026-11-31"},{start:"2026-12-01"}])
  assert.throws(()=>validateBookkeeperBilling({...source.fields,...dates}));
 assert.throws(()=>compileIndustry({...source,fields:{...source.fields,start:""}}),/bookkeeping service period dates/i);
 assert.throws(()=>compileIndustry({...source,lines:[{...source.lines[0],price:"-250"}]}));
 assert.throws(()=>compileIndustry({...source,lines:[{...source.lines[1],quantity:"-3"}]}));
 const base=compileIndustry(source), repeated=compileIndustry({...source,confirmed:true,status:"paid",payments:[{id:"QA"},{id:"QA"}]});
 assert.deepEqual(base,repeated);
 assert.deepEqual(bookkeeperProfile.charges.map(c=>c[0]),["monthly-package","catch-up","extra-hours"]);
 const empty=bookkeeperBlank();
 for(const [_,v] of [...empty.rows.slice(1),...empty.totals])assert.equal(v,"");
 assert.ok(empty.items.slice(1).flat().every(x=>x===""));
});

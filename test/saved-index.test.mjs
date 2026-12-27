import test from "node:test";
import assert from "node:assert/strict";
import {makeIndex,matches} from "../src/preview/saved-index.mjs";
import {localInvoiceRecord} from "../src/core/invoice-es.mjs";
const invoice={id:"same",status:"draft",kind:"invoice",document:{kind:"invoice",customer:"García",number:"AB-55",language:"es-US"}};
const road={id:"same",input:{number:"124",shipperSnapshot:{name:"Wolf"},consigneeSnapshot:{name:"River"},carrierSnapshot:{name:"Swift"},reference:"RF9"}};
const routes=[{path:"/invoice/auto-repair/"}];
const list=(r,f=[],times=[])=>makeIndex(r,f,times,routes,localInvoiceRecord);
test("device save order separates freight IDs and excludes deleted records",()=>{
 const items=list([invoice,{...invoice,id:"legacy"}],[road],[{key:"doc:same",time:10},{key:"bol:same",time:20},{key:"doc:deleted",time:30}]);
 assert.deepEqual(items.map(r=>r.time),[20,10,0]);
 assert.equal(items[0].target,"savedDrafts");
 assert.ok(matches(items[0],"wolf RF9 swift","Freight"));
 assert.ok(!matches(items[0],"wolf","Standard"));
 assert.ok(matches(items[1],"garcia ab-55","Español"));
 assert.equal(items[1].target,"records");
});
test("industry path is allowlisted, and issued invoices cannot enter draft-only Spanish editor",()=>{
 const items=list([{...invoice,industryInput:{path:routes[0].path}},{...invoice,id:"outside",industryInput:{path:"//invalid.test/"}},{...invoice,id:"issued",status:"issued"}]);
 assert.ok(items.some(r=>matches(r,"auto repair","Industry")&&r.path===routes[0].path));
 assert.equal(items.find(x=>x.id==="issued").path,null);
 assert.ok(items.every(x=>!x.path?.includes("invalid.test")));
});
test("status filtering uses recorded quote events and voids, independent of customer text",()=>{
 const quote={...invoice,kind:"quote",document:{kind:"quote",customer:"Draft Services"}};
 for(const state of ["issued","accepted","declined","expired"]){
  const [item]=list([{...quote,quoteLifecycle:{state},industryInput:{path:routes[0].path}}]);
  assert.ok(item.label.endsWith(" · "+state));
  assert.ok(matches(item,"services auto","Industry",state));
  assert.ok(!matches(item,"draft","","draft"));
 }
 const [voided]=list([{...invoice,status:"issued",voidInfo:{reason:"private"}}]);
 assert.ok(matches(voided,"void garcia","","void"));
 assert.ok(!matches(voided,"","","issued"));
 assert.ok(!matches(voided,"private",""));
 assert.ok(list([invoice,quote],[road]).every(item=>matches(item,"","","draft")));
});

import assert from "node:assert/strict";
import {waitForBridgeEditor} from "./check-bridge-editor-ready.mjs";
import {writeFile} from "node:fs/promises";

export async function checkProformaPrint(browser,base,out){
 const context=await browser.newContext({viewport:{width:390,height:844},reducedMotion:"reduce"});
 const page=await context.newPage(),errors=[],outside=[];
 page.on("pageerror",error=>errors.push(String(error)));
 page.on("request",request=>{if(!request.url().startsWith(base+"/"))outside.push(request.url())});
 try{
  const res=await page.goto(base+"/workspace/proforma-invoice/");
  assert.equal(res?.status(),200);
  assert.match((res?.headers()||{})["x-robots-tag"],/noindex.*nofollow/);
  await waitForBridgeEditor(page);
  assert.equal(await page.locator("#opKind").inputValue(),"proforma");
  for(const [id,value] of [["opNumber","FICTIVE-PROFORMA-PRINT"],["opFrom","Fictional Vendor"],["opTo","Fictional Customer"],["opReference","FICTIVE-ORDER"],["opTerms","Fictional depot pickup"],["opDate","2026-12-01"],["opTarget","2026-11-30"],["opShipping","5"]])await page.locator("#"+id).fill(value);
  for(const [key,value] of [["description","Fictional spare parts"],["quantity","3"],["price","19.99"],["taxRate","8.25"]])await page.locator('#opLines [data-key="'+key+'"]').fill(value);
  const exports=["#opWord","#opExcel","#opPrint"].map(selector=>page.locator(selector)),enabled=()=>Promise.all(exports.map(el=>el.isEnabled()));
  assert.equal(await page.locator("#opError").innerText(),"Expected delivery / validity cannot precede document date");
  assert.deepEqual(await enabled(),[false,false,false]);
  await page.locator("#opTarget").fill("2026-12-10");
  assert.equal(await page.locator("#opError").innerText(),"");
  assert.deepEqual(await enabled(),[true,true,true]);
  const paper=page.locator("#opPaper");
  assert.equal(await paper.locator("h2").innerText(),"PROFORMA INVOICE");
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
  await page.emulateMedia({media:"print"});
  await page.waitForFunction(()=>matchMedia("print").matches);
  assert.equal(await page.locator("#opEditor").isVisible(),false);
  const nav=page.locator("nav[aria-label='Main navigation']");
  assert.equal(await nav.count(),1);
  assert.equal(await nav.isVisible(),false);
  assert.equal(await paper.isVisible(),true);
  const content=await paper.innerText();
  for(const match of ["FICTIVE-PROFORMA-PRINT","Valid until: 2026-12-10","Delivery terms: Fictional depot pickup","Subtotal: 59.97","Shipping: 5","Tax: 4.95","Total: USD 69.92","Not a final tax invoice or proof of payment."])assert.ok(content.includes(match),match);
  assert.ok(!content.includes("Download Word")&&!content.includes("Saved orders"));
  const output=[];
  for(const [format,width,height] of [["A4",595,842],["Letter",612,792]]){
   const bytes=await page.pdf({format,printBackground:true,preferCSSPageSize:false,margin:{top:"12mm",right:"12mm",bottom:"12mm",left:"12mm"}});
   assert.equal(bytes.subarray(0,5).toString(),"%PDF-");
   const body=bytes.toString("latin1");
   assert.equal((body.match(/\/Type\s*\/Page\b/g)||[]).length,1,format+" printed an unexpected number of pages");
   const match=body.match(/\/MediaBox\s*\[0\s+0\s+(\d+(?:\.\d+)?)\s+(\d+(?:\.\d+)?)\s*\]/);
   assert.ok(match,format+" page dimensions missing");
   const dimensions=match.slice(1).map(Number);
   assert.ok(Math.abs(dimensions[0]-width)<3&&Math.abs(dimensions[1]-height)<3,format+" incorrect page dimensions");
   await writeFile(out+"/proforma-print-"+format.toLowerCase()+".pdf",bytes);
   output.push({format,pages:1,dimensions,bytes:bytes.length});
  }
  assert.deepEqual(errors,[]);
  assert.deepEqual(outside,[]);
  return {width:390,invalidDateBlocksOutputs:true,printEditorHidden:true,expectedTotal:"USD 69.92",disclaimerVisible:true,pdf:output};
 }finally{await context.close()}
}

import assert from "node:assert/strict";

export async function checkExpiredQuote(browser,base){
 const page=await browser.newPage({viewport:{width:390,height:844}});
 try{
  let approve=false,prompts=0;
  page.on("dialog",dialog=>{
   if(dialog.message().includes("Quote validity ended on")){
    prompts++;
    if(!approve)return dialog.dismiss();
   }
   return dialog.accept();
  });
  await page.goto(base+"/");
  const id=await page.evaluate(async()=>{
   const {saveDocument,changeQuoteState}=await import("/document-store.mjs");
   const day="2020-01-01",details={date:day,by:"Manager",reference:"Email confirmation"};
   let r=await saveDocument({kind:"quote",currency:"USD",style:"classic",business:"Acme",customer:"Client",number:"Q1",issueDate:day,dueDate:"2020-01-12",discount:"0",shipping:"0",shippingRate:"0",notes:"scope",inclusive:false,example:false,lines:[{description:"Labor",quantity:"1",price:"100",taxRate:"0"}]});
   for(const state of ["issued","accepted"])r=await changeQuoteState(r,state,details,day);
   return r.id;
  });
  const docs=()=>page.evaluate(async()=> (await import("/document-store.mjs")).listDocuments());
  await page.reload();
  await page.locator("#documentPanel > summary").click();
  await page.selectOption("#savedDocument",id);
  await page.click("#openDocument");
  await page.selectOption("#convertTarget","invoice");
  await page.click("#convertDocument");
  assert.equal(prompts,1);
  assert.equal((await docs()).length,1);
  approve=true;
  await page.click("#convertDocument");
  await page.waitForFunction(async()=> (await (await import("/document-store.mjs")).listDocuments()).length===2);
  await page.reload();
  const rows=await docs();
  assert.equal(prompts,2);
  assert.equal(rows.length,2);
  assert.equal(rows.find(r=>r.id===id).document.number,"Q1");
  assert.equal(rows.find(r=>r.sourceDocumentId===id&&r.kind==="invoice").document.number,"");
 }finally{await page.close()}
}

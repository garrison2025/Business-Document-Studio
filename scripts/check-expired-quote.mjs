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

export async function checkQuoteBilling(browser,base){
 const ctx=await browser.newContext({viewport:{width:390,height:844}});
 try{
  const p=await ctx.newPage();p.on("dialog",d=>d.accept());
  await p.goto(base+"/");
  const day=await p.evaluate(async()=>{
   const {saveDocument,changeQuoteState}=await import("/document-store.mjs");
   const now=new Date(),day=[now.getFullYear(),String(now.getMonth()+1).padStart(2,"0"),String(now.getDate()).padStart(2,"0")].join("-");
   for(const [number,price] of [["A","300"],["B","450"],["C","1000"]]){
    let r=await saveDocument({kind:"quote",currency:"USD",style:"classic",business:"Acme",customer:"Client",number,issueDate:day,dueDate:day,discount:"0",shipping:"0",shippingRate:"0",notes:"",inclusive:false,example:false,lines:[{description:"Labor",quantity:"1",price,taxRate:"0"}]});
    for(const state of ["issued","accepted"])r=await changeQuoteState(r,state,{date:day,by:"Manager",reference:"Sample"},day);
   }
   return day;
  });
  await p.reload();await p.locator("#documentPanel > summary").click();
  await p.locator("#quoteBilling > summary").click();
  const input=id=>p.locator("#quoteBilling section").filter({hasText:id+" · Client"}).locator("input");
  await input("A").fill("300");await input("B").fill("450");
  await p.getByRole("button",{name:"Review and reserve"}).click();
  await p.waitForFunction(()=>document.querySelector("#quoteBilling [role=status]")?.textContent.includes("750.00"));
  await p.click("#openDocument");
  await p.waitForFunction(()=>document.querySelector("#items input").disabled&&document.querySelector("#kind").value==="invoice");
  assert.equal(await p.inputValue("#number"),"");
  await p.fill("#number","AB1");await p.click("#saveDocument");
  await p.waitForFunction(()=>document.querySelector("#documentStatus").textContent.includes("Document saved"));
  const result=await p.evaluate(async day=>{
   const s=await import("/document-store.mjs"),{quoteBudget}=await import("/core/documents.mjs");
   const rows=await s.listDocuments(),combined=rows.find(r=>r.quoteParts),q=rows.find(r=>r.document.number==="C");
   await s.issueDocument(combined,combined.document,day);
   const reserve=(value,id)=>s.saveQuoteAllocation([{sourceId:q.id,revision:q.revision,line:0,value}],id,day);
   const first=await reserve("400","first"),saved=await s.saveDocument({...first.document,number:"C1"},first);
   const issued=await s.issueDocument(saved,saved.document,day);
   const second=await reserve("350","second");
   const left=async()=>String(quoteBudget(await s.listDocuments()).get(q.id).rows[0].left);
   const before=await left();
   const checks=await Promise.allSettled([reserve("251","third"),s.deriveDocument(q,"invoice",day)]);
   const raw=await s.exportDocumentBackup(day);
   await s.deleteDocument(second);
   return {before,after:await left(),checks:checks.map(x=>x.status),raw,issuedId:issued.trackerId};
  },day);
  assert.deepEqual([result.before,result.after],["25000","60000"]);
  assert.deepEqual(result.checks,["rejected","rejected"]);
  await p.reload();await p.locator("#documentPanel > summary").click();
  await p.locator("#quoteBilling > summary").click();
  await input("C").fill("200");
  await p.getByText("Cancellation reason (only for canceled work)").locator("input").fill("Client canceled optional scope");
  await p.getByRole("button",{name:"Cancel selected unbilled amounts"}).click();
  await p.waitForFunction(()=>document.querySelector("#documentStatus").textContent.includes("Canceled amounts saved"));
  const proof=await p.evaluate(async({day,id})=>{
   const s=await import("/document-store.mjs"),t=await import("/tracker-store.mjs"),{quoteBudget}=await import("/core/documents.mjs");
   const left=async()=>{const rows=await s.listDocuments();return String(quoteBudget(rows).get(rows.find(r=>r.document.number==="C").id).rows[0].left)};
   const afterCancel=await left(),bill=(await t.allInvoices()).find(r=>r.id===id);
   await t.voidInvoice(bill.id,bill.revision,{date:day,by:"Manager",reason:"Correct invoice before payment"},day);
   return {afterCancel,afterVoid:await left(),afterVoidRaw:await s.exportDocumentBackup(day)};
  },{day,id:result.issuedId});
  assert.deepEqual([proof.afterCancel,proof.afterVoid],["40000","80000"]);
  const dest=await browser.newContext();
  try{
   const other=await dest.newPage();await other.goto(base+"/");
   const restored=await other.evaluate(async({raw,day})=>{
    const s=await import("/document-store.mjs"),{quoteBudget}=await import("/core/documents.mjs");
    await s.importDocumentBackup(await s.previewDocumentImport(raw,day),day);
    const all=await s.listDocuments();
    return [all.find(r=>r.document.number==="AB1").quoteParts.length,String(quoteBudget(all).get(all.find(r=>r.document.number==="C").id).rows[0].left)];
   },{raw:result.raw,day});
   assert.deepEqual(restored,[2,"25000"]);
   const restoredBudget=await other.evaluate(async({raw,day})=>{
    const {parseDocumentBackup}=await import("/core/document-backup.mjs"),{quoteBudget}=await import("/core/documents.mjs");
    const {documents}=parseDocumentBackup(raw,day),row=quoteBudget(documents).get(documents.find(r=>r.document.number==="C").id).rows[0];
    return [String(row.left),String(row.canceled),String(row.issued)];
   },{raw:proof.afterVoidRaw,day});
   assert.deepEqual(restoredBudget,["80000","20000","0"]);
  }finally{await dest.close()}
 }finally{await ctx.close()}
}

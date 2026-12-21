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

export async function checkInclusiveBilling(browser,base){
 const ctx=await browser.newContext({viewport:{width:390,height:844}});
 try{
  const p=await ctx.newPage(),other=await ctx.newPage(),dialogs=[];
  p.on("dialog",async d=>{dialogs.push(d.message());await d.accept()});
  await p.goto(base+"/");
  const {day,id}=await p.evaluate(async()=>{
   const {saveDocument,changeQuoteState}=await import("/document-store.mjs");
   const now=new Date(),day=[now.getFullYear(),String(now.getMonth()+1).padStart(2,"0"),String(now.getDate()).padStart(2,"0")].join("-");
   let id;
   for(const [number,inclusive] of [["INCL",true],["EXCL",false]]){
    let r=await saveDocument({kind:"quote",currency:"USD",style:"classic",business:"Acme",customer:"Client",number,issueDate:day,dueDate:day,discount:"0",shipping:"0",shippingRate:"0",notes:"",inclusive,example:false,lines:[{description:"Parts",quantity:"1",price:"110",taxRate:"10"}]});
    for(const state of ["issued","accepted"])r=await changeQuoteState(r,state,{date:day,by:"Manager",reference:"Sample"},day);
    if(inclusive)id=r.id;
   }
   return {day,id};
  });
  await p.reload();await other.goto(base+"/");
  await p.locator("#documentPanel > summary").click();await p.locator("#quoteBilling > summary").click();
  const input=id=>p.locator("#quoteBilling section").filter({hasText:id+" · Client"}).locator("input");
  const reserve=p.getByRole("button",{name:"Review and reserve"});
  assert.equal(await input("INCL").getAttribute("placeholder"),"Amount including tax");
  await input("INCL").fill("44");await input("EXCL").fill("10");await reserve.click();
  await p.waitForFunction(()=>document.querySelector("#documentStatus").textContent.includes("tax mode"));
  await input("EXCL").fill("");await reserve.click();
  await p.waitForFunction(()=>document.querySelector("#documentStatus").textContent.includes("44.00"));
  assert.ok(dialogs.some(d=>d.includes("44.00 total (includes 4.00 tax)")));
  await p.click("#openDocument");
  await p.waitForFunction(()=>document.querySelector("#kind").value==="invoice"&&document.querySelector("#inclusive").checked);
  assert.match(await p.locator("#totals").innerText(),/Tax included\s*USD 4.00/);
  assert.match(await p.locator("#totals").innerText(),/Total\s*USD 44.00/);
  await p.fill("#number","INCL-1");await p.click("#saveDocument");
  await p.waitForFunction(()=>document.querySelector("#documentStatus").textContent.includes("Document saved"));
  await p.evaluate(async day=>{
   const s=await import("/document-store.mjs");
   const record=(await s.listDocuments()).find(r=>r.document.number==="INCL-1");
   await s.issueDocument(record,record.document,day);
  },day);
  const attempt=(page,value)=>page.evaluate(async({id,day,value})=>{
   const s=await import("/document-store.mjs"),quote=(await s.listDocuments()).find(r=>r.id===id);
   return s.saveQuoteAllocation([{sourceId:id,revision:quote.revision,line:0,value}],"inclusive-"+value,day);
  },{id,day,value});
  const outcomes=await Promise.allSettled([attempt(p,"66"),attempt(other,"65")]);
  assert.equal(outcomes.filter(x=>x.status==="fulfilled").length,1);
  assert.match(outcomes.find(x=>x.status==="rejected").reason.message,/exceeds/);
  const result=await p.evaluate(async({id,day})=>{
   const s=await import("/document-store.mjs"),{quoteBudget,calculate}=await import("/core/documents.mjs"),t=await import("/tracker-store.mjs");
   const records=await s.listDocuments(),row=quoteBudget(records).get(id).rows[0],amounts=records.filter(r=>r.quoteParts).map(r=>calculate(r.document).total);
   return {remaining:String(row.left),tax:String(row.billedTax),amounts,issued:(await t.allInvoices())[0].total,raw:await s.exportDocumentBackup(day)};
  },{id,day});
  const winner=outcomes[0].status==="fulfilled";
  assert.equal(result.remaining,winner?"0":"100");assert.equal(result.issued,"44.00");
  assert.equal(result.tax,winner?"1000":"991");
  const dest=await browser.newContext();
  try{
   const fresh=await dest.newPage();await fresh.goto(base+"/");
   const restored=await fresh.evaluate(async({raw,day,id})=>{
    const s=await import("/document-store.mjs"),{quoteBudget}=await import("/core/documents.mjs");
    await s.importDocumentBackup(await s.previewDocumentImport(raw,day),day);
    const row=quoteBudget(await s.listDocuments()).get(id).rows[0];
    return [String(row.left),String(row.billedTax)];
   },{raw:result.raw,day,id});
   assert.deepEqual(restored,[result.remaining,result.tax]);
  }finally{await dest.close()}
 }finally{await ctx.close()}
}

export async function checkEstimateQuoteBilling(browser,base){
 const ctx=await browser.newContext({viewport:{width:390,height:844}});
 try{
  const p=await ctx.newPage(),other=await ctx.newPage();
  p.on("dialog",d=>d.accept());
  await p.goto(base+"/");await other.goto(base+"/");
  const setup=async page=>page.evaluate(async()=>{
   const s=await import("/document-store.mjs");
   const now=new Date(),day=[now.getFullYear(),String(now.getMonth()+1).padStart(2,"0"),String(now.getDate()).padStart(2,"0")].join("-");
   const e=await s.saveDocument({kind:"estimate",currency:"USD",style:"classic",business:"Acme",customer:"Client",number:"EST",issueDate:day,dueDate:day,discount:"0",shipping:"0",shippingRate:"0",notes:"",inclusive:false,example:false,lines:[{description:"Labor",quantity:"1",price:"100",taxRate:"0"}]});
   let q=await s.deriveDocument(e,"quote",day);
   q=await s.saveDocument({...q.document,number:"DERIVED"},q);
   for(const state of ["issued","accepted"])q=await s.changeQuoteState(q,state,{date:day,by:"Manager",reference:"Sample"},day);
   return {e,q,day};
  });
  const first=await setup(p);
  await p.reload();await p.locator("#documentPanel > summary").click();await p.locator("#quoteBilling > summary").click();
  const section=p.locator("#quoteBilling section").filter({hasText:"DERIVED · Client"});
  assert.match(await section.innerText(),/From estimate EST/);
  await section.locator("input").fill("60");await p.getByRole("button",{name:"Review and reserve"}).click();
  await p.waitForFunction(()=>document.querySelector("#documentStatus").textContent.includes("60.00"));
  const check=await other.evaluate(async({e,q,day})=>{
   const s=await import("/document-store.mjs"),{quoteBudget}=await import("/core/documents.mjs");
   const work={number:"WO1",scope:"Labor",assignee:"Team",confirmation:{date:day,by:"Manager",reference:"Sample"}};
   const outcomes=await Promise.allSettled([s.deriveDocument(e,"invoice",day),s.deriveDocument(q,"invoice",day),s.changeWork(q,"start",work,day)]);
   const rows=await s.listDocuments();
   return {messages:outcomes.map(x=>x.status==="rejected"?x.reason.message:x.status),left:String(quoteBudget(rows).get(q.id).rows[0].left),raw:await s.exportDocumentBackup(day)};
  },first);
  assert.equal(check.left,"4000");assert.ok(check.messages.every(m=>m.includes("split invoices")));
  const second=await setup(p);
  const alloc=other.evaluate(async({q,day})=>(await import("/document-store.mjs")).saveQuoteAllocation([{sourceId:q.id,revision:q.revision,line:0,value:"60"}],"race-split",day),second);
  const convert=p.evaluate(async({e,day})=>(await import("/document-store.mjs")).deriveDocument(e,"invoice",day),second);
  const race=await Promise.allSettled([alloc,convert]);
  assert.equal(race.filter(r=>r.status==="fulfilled").length,1);
  const dest=await browser.newContext();
  try{
   const restored=await dest.newPage();await restored.goto(base+"/");
   const left=await restored.evaluate(async({raw,first})=>{
    const s=await import("/document-store.mjs"),{quoteBudget}=await import("/core/documents.mjs");
    await s.importDocumentBackup(await s.previewDocumentImport(raw,first.day),first.day);
    return String(quoteBudget(await s.listDocuments()).get(first.q.id).rows[0].left);
   },{raw:check.raw,first});
   assert.equal(left,"4000");
  }finally{await dest.close()}
 }finally{await ctx.close()}
}

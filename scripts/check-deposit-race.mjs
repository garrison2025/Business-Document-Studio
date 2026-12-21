import assert from "node:assert/strict";

export async function checkDepositRace(browser,base){
 const ctx=await browser.newContext();
 try{
  const a=await ctx.newPage(),b=await ctx.newPage();
  await Promise.all([a.goto(base+"/"),b.goto(base+"/")]);
  const day="2025-05-12";
  const {draft,invoice}=await a.evaluate(async day=>{
   const {saveIndustry}=await import("/document-store.mjs");
   const {saveIssued}=await import("/tracker-store.mjs");
   const parties={business:"Test Company",customer:"Test Client",currency:"USD"};
   const draft=await saveIndustry({...parties,path:"/invoice/contractor/",number:"C1",date:day,target:day,scope:"Work",notes:"",mode:"items",discount:"0",inclusive:false,progressTax:"0",progress:{},fields:{site:"Project"},lines:[{category:"labor",description:"Labor",quantity:"3",price:"100",taxRate:"0"}]});
   const invoice=await saveIssued({...parties,number:"I1",total:"300.00",kind:"invoice",confirmed:true,issueDate:day,dueDate:day},day);
   return {draft,invoice};
  },day);
  const pay={date:day,amount:"100.00",method:"Transfer",reference:"WIRE-17",confirmed:true};
  const deposit=()=>a.evaluate(async({draft,pay,day})=>(await import("/document-store.mjs")).saveContractorDeposit(draft,pay,day),{draft,pay,day});
  const manual=()=>b.evaluate(async({invoice,pay,day})=>(await import("/tracker-store.mjs")).recordEvent(invoice.id,0,{...pay,kind:"payment",reference:"  wire-17 "},day),{invoice,pay,day});
  const results=await Promise.allSettled([deposit(),manual()]);
  assert.equal(results.filter(r=>r.status==="fulfilled").length,1);
  assert.match(results.find(r=>r.status==="rejected").reason.message,/reference already recorded/i);
  await Promise.all([a.reload(),b.reload()]);
  const saved=await a.evaluate(async()=>{
   const [d]=await (await import("/document-store.mjs")).listDocuments();
   const [i]=await (await import("/tracker-store.mjs")).allInvoices();
   return [Number(!!d.advancePayment),i.events.length,d.revision,i.revision];
  });
  assert.deepEqual(saved,results[0].status==="fulfilled"?[1,0,1,0]:[0,1,0,1]);
  await assert.rejects(results[0].status==="fulfilled"?manual():deposit(),/reference already recorded/i);
 }finally{await ctx.close()}
}

export async function checkDepositAllocation(browser,base){
 const ctx=await browser.newContext({viewport:{width:390,height:844}});
 const dest=await browser.newContext();
 try{
  const a=await ctx.newPage(),b=await dest.newPage();
  const day="2025-05-12";
  await a.goto(base+"/tracker.html");
  await a.evaluate(async day=>{
   const {saveIndustry,saveContractorDeposit,issueIndustry}=await import("/document-store.mjs");
   const {saveIssued}=await import("/tracker-store.mjs");
   const parties={business:"Test Company",customer:"Test Client",currency:"USD"};
   const draft=await saveIndustry({...parties,path:"/invoice/contractor/",number:"C1",date:day,target:day,scope:"Work",notes:"",mode:"items",discount:"0",inclusive:false,progressTax:"0",progress:{},fields:{site:"Project"},lines:[{category:"labor",description:"Labor",quantity:"3",price:"100",taxRate:"0"}]});
   const paid=await saveContractorDeposit(draft,{date:day,amount:"150.00",method:"Transfer",reference:"WIRE-17",confirmed:true},day);
   await issueIndustry(paid,paid.industryInput,day);
   await saveIssued({...parties,number:"I1",total:"300.00",kind:"invoice",confirmed:true,issueDate:day,dueDate:day},day);
  },day);
  const open=async p=>p.locator(".invoice-row").filter({hasText:"C1"}).getByRole("button",{name:"View ledger"}).click();
  await a.reload();await open(a);
  await a.fill("#depositMoveAmount","50");
  const review=a.getByRole("button",{name:"Review allocation"});
  a.once("dialog",d=>d.dismiss());await review.click();
  assert.match(await a.locator("#detailBalance").textContent(),/150.00/);
  a.once("dialog",d=>d.accept());await review.click();
  await a.waitForFunction(()=>document.querySelector("#detailBalance").textContent.includes("200.00"));
  await a.reload();await open(a);
  // Both tabs read the same $100 residual before either write begins.
  const concurrent=await ctx.newPage();
  await concurrent.goto(base+"/tracker.html");
  const snapshot=await a.evaluate(async()=> (await import("/tracker-store.mjs")).allInvoices());
  const from=snapshot.find(r=>r.number==="C1"),to=snapshot.find(r=>r.number==="I1");
  const attempt=(p,value)=>p.evaluate(async({from,to,value})=>{
   const {applyDeposit}=await import("/tracker-store.mjs");
   const day=new Date().toISOString().slice(0,10);
   return applyDeposit(from,to,{operationId:"race-"+value,paymentId:from.events[0].id,value},day);
  },{from,to,value});
  const outcomes=await Promise.allSettled([attempt(a,"70"),attempt(concurrent,"60")]);
  assert.equal(outcomes.filter(r=>r.status==="fulfilled"&&r.value).length,1);
  assert.match(outcomes.find(r=>r.status==="rejected").reason.message,/remaining deposit|invoice changed/i);
  await concurrent.reload();
  const winner=outcomes[0].status==="fulfilled"?"70":"60";
  await open(concurrent);
  assert.match(await concurrent.locator("#detailBalance").textContent(),new RegExp((200+Number(winner))+"[.]00"));
  concurrent.once("dialog",d=>d.accept());
  await concurrent.getByRole("button",{name:"Reverse USD "+winner+".00 on I1"}).click();
  await concurrent.waitForFunction(()=>document.querySelector("#detailBalance").textContent.includes("200.00"));
  await concurrent.close();
  const raw=await a.evaluate(async day=>(await import("/document-store.mjs")).exportDocumentBackup(day),new Date().toISOString().slice(0,10));
  const restoreDay=new Date().toISOString().slice(0,10);
  await b.goto(base+"/tracker.html");
  await b.evaluate(async({raw,restoreDay})=>{
   const m=await import("/document-store.mjs");
   await m.importDocumentBackup(await m.previewDocumentImport(raw,restoreDay),restoreDay);
  },{raw,restoreDay});
  await b.reload();await open(b);
  assert.match(await b.locator("#detailBalance").textContent(),/200.00/);
  assert.match(await b.locator(".invoice-row").filter({hasText:"I1"}).textContent(),/250.00/);
  assert.equal(await b.getByRole("button",{name:"Receipt",exact:true}).count(),1);
  b.once("dialog",d=>d.accept());
  await b.getByRole("button",{name:"Reverse USD 50.00 on I1"}).click();
  await b.waitForFunction(()=>document.querySelector("#detailBalance").textContent.includes("150.00"));
  assert.match(await b.locator(".invoice-row").filter({hasText:"I1"}).textContent(),/300.00/);
  const funds=b.locator("#events details");
  await funds.locator("summary").click();
  await b.fill("#depositBalanceAmount","40");
  b.once("dialog",d=>d.accept());
  await b.getByRole("button",{name:"Release from invoice"}).click();
  await b.waitForFunction(()=>document.querySelector("#detailBalance").textContent.includes("190.00"));
  await b.fill("#depositBalanceAmount","15");
  b.once("dialog",d=>d.accept());
  await b.getByRole("button",{name:"Apply to this invoice"}).click();
  await b.waitForFunction(()=>document.querySelector("#detailBalance").textContent.includes("175.00"));
  await b.selectOption("#eventKind","refund");
  await b.fill("#amount","26");await b.check("#confirmed");await b.click("#record");
  await b.waitForFunction(()=>document.querySelector("#trackerError").textContent.includes("unallocated"));
  await b.fill("#amount","20");await b.check("#confirmed");await b.click("#record");
  await b.waitForFunction(()=>document.querySelector("#events details summary").textContent.includes("5.00")&&document.querySelector("#summary").textContent.includes("130.00"));
  await b.reload();await open(b);
  assert.match(await b.locator("#detailBalance").textContent(),/175.00/);
  assert.match(await funds.locator("summary").textContent(),/Unallocated · USD 5[.]00$/);
  assert.equal(await b.getByRole("button",{name:"Receipt",exact:true}).count(),1);
  const backup=await b.evaluate(async day=>(await import("/document-store.mjs")).exportDocumentBackup(day),restoreDay);
  const state=await b.evaluate(async({backup,restoreDay})=>{
   const m=await import("/core/document-backup.mjs"),t=await import("/core/tracker.mjs");
   const {invoices}=m.parseDocumentBackup(backup,restoreDay);
   return t.trackerSummary(invoices,restoreDay)[0];
  },{backup,restoreDay});
  assert.equal(state.netPaid,"130.00");assert.equal(state.unallocated,"5.00");
 }finally{await ctx.close();await dest.close()}
}

import assert from "node:assert/strict";
export async function checkBilling(browser,base){
 const ctx=await browser.newContext({viewport:{width:390,height:844}});
 try{
 const page=await ctx.newPage(),errors=[];
 page.on("dialog",d=>d.accept());
 page.on("pageerror",e=>errors.push(e.message));
 page.setDefaultTimeout(8000);
 await page.goto(base+"/");
 const result=await page.evaluate(async()=>{
  const store=await import("./document-store.mjs");
  const {calculate}=await import("./core/documents.mjs");
  const {available}=await import("./core/billing.mjs");
  const {projectLedger}=await import("./core/ledger.mjs");
  const now=new Date(),day=[now.getFullYear(),String(now.getMonth()+1).padStart(2,"0"),String(now.getDate()).padStart(2,"0")].join("-");
  const evidence={date:day,by:"Buyer",reference:"Written acceptance"};
  async function quote(number,price){
   const doc={business:"Test shop",customer:"Client",currency:"USD",kind:"quote",style:"classic",discount:"0",shipping:"0",shippingRate:"0",notes:"",inclusive:false,issueDate:day,dueDate:day,number,lines:[{description:"Work",quantity:"1",price,taxRate:"0"}]};
   const draft=await store.saveDocument(doc);
   const sent=await store.changeQuoteState(draft,"issued",evidence,day);
   return store.changeQuoteState(sent,"accepted",evidence,day);
  }
  const reserve=(q,value,deposit="0",id=crypto.randomUUID())=>store.postBilling({action:"reserve",id,links:[{source:q.id,revision:q.revision,workRevision:null,entries:[{key:"0",value}],deposit,fundId:q.fund?.id??null}]},day);
  const issue=async(r,number)=>{
   const saved=await store.saveDocument({...r.document,number},r);
   return store.issueDocument(saved,saved.document,day);
  };
  const left=async q=>Number(available(q,await store.listDocuments()).rows[0].left);
  const a=await quote("Q1000","1000");
  await issue(await reserve(a,"400"),"I400");
  const b=await reserve(a,"350"),held=await left(a);
  await store.deleteDocument(b);
  const released=await left(a);
  const c=await quote("Q600","600");
  const funded=await store.postBilling({action:"fund",id:c.id,revision:c.revision,fund:{amount:"150",date:day,reference:"P150",method:"Cash"}},day);
  const draft=await reserve(funded,"300","100");
  await issue(draft,"I300A");
  let over=false;
  try{await reserve(funded,"300","51")}catch(e){over=e.message.includes("Deposit")}
  await issue(await reserve(funded,"300","50"),"I300B");
  const raw=await store.exportDocumentBackup(day);
  const {parseDocumentBackup}=await import("./core/document-backup.mjs");
  const backup=parseDocumentBackup(raw,day);
  const due=backup.invoices.filter(t=>t.number.startsWith("I300")).map(t=>projectLedger(t,t.events,day).due).sort();
  const x=await quote("QA","300"),y=await quote("QB","450"),race=await quote("Race","100");
  return {x:x.id,y:y.id,held,released,over,due,race,day,raw};
 });
 assert.deepEqual([result.held,result.released,result.over,result.due],[25000,60000,true,["200.00","250.00"]]);
 const restored=await browser.newContext();
 try{
  const tab=await restored.newPage();await tab.goto(base+"/");
  const report=await tab.evaluate(async({raw,day})=>{
   const m=await import("./document-store.mjs");
   const review=await m.previewDocumentImport(raw,day),totals=m.reviewBalances(review);
   await m.importDocumentBackup(review,day);
   const copy=await m.exportDocumentBackup(day);
   let conflict=false;try{await m.previewDocumentImport(raw,day)}catch(e){conflict=/conflict/i.test(e.message)}
   return {totals,conflict,stable:copy===await m.exportDocumentBackup(day)};
  },result);
  assert.ok(report.conflict&&report.stable);
  assert.match(report.totals,/Due 850\.00/);
 }finally{await restored.close()}
 const second=await ctx.newPage();await second.goto(base+"/");
 const race=(p,value)=>p.evaluate(async({value,q,day})=>{
  const {postBilling}=await import("./document-store.mjs");
  try{await postBilling({action:"reserve",id:crypto.randomUUID(),links:[{source:q.id,revision:q.revision,workRevision:null,entries:[{key:"0",value}],deposit:"0"}]},day);return true}
  catch(e){if(!e.message.includes("remaining"))throw e;return false}
 },{value,q:result.race,day:result.day});
 assert.equal((await Promise.all([race(page,"70"),race(second,"60")])).filter(Boolean).length,1);
 await page.reload();
 await page.locator("#documentPanel > summary").click();
 await page.locator("#savedDocument").selectOption(result.x);
 await page.locator("#openDocument").click();
 const panel=page.locator("#splitBilling");
 await panel.locator(":scope > summary").click();
 await panel.locator("select").selectOption(result.y);
 for(const b of await panel.getByText("Use remaining amounts").all())await b.click();
 assert.match(await panel.innerText(),/Total 750\.00/);
 await page.locator("#reserveBilling").click();
 await page.waitForFunction(()=>document.querySelector("#kind").value==="invoice",null,{timeout:5000});
 assert.equal(await page.locator("#totals dd").last().textContent(),"USD 750.00");
 assert.ok(await page.locator('[data-key="price"]').first().isDisabled());
 assert.equal(await page.locator("#splitBilling button").count(),2);
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 assert.deepEqual(errors,[]);
 }finally{await ctx.close()}
}
export async function checkRetention(browser,base){
 const ctx=await browser.newContext({viewport:{width:390,height:844}});
 try{
  const p=await ctx.newPage(),errors=[];
  p.on("pageerror",e=>errors.push(e.message));
  p.on("dialog",d=>d.accept());p.setDefaultTimeout(9000);
  await p.goto(base+"/industry.html");await p.click("#indLibrary > summary");
  await p.selectOption("#indPath","/invoice/construction/");
  for(const [selector,value] of [["#indBusiness","Builder"],["#indCustomer","Buyer"],["#indScope","Progress"],['#indLines [data-key="description"]',"Services"],['#indFields [data-key="contract"]',"JOB-1"]])await p.fill(selector,value);
  await p.selectOption("#indMode","progress");
  const field=k=>p.locator('#indProgress [data-key="'+k+'"]');
  await field("contract").fill("100");await field("retainage_percent").fill("10");
  await p.selectOption("#retentionMethod","cumulative");
  const status=s=>p.locator("#indLibraryStatus").getByText(s,{exact:true}).waitFor();
  for(const [i,value] of ["33.33","66.66","100"].entries()){
   await p.fill("#indNumber","CI-"+i);await field("completion_percent").fill(value);
   await p.click("#indSave");await status("Industry document saved.");
   assert.equal(await p.inputValue("#retentionMethod"),"cumulative");
   await p.click("#indIssue");await status("Industry invoice issued and added to tracker.");
   if(i<2){await p.click("#indNextPeriod");await status("Next billing period draft created.")}
  }
  const totals=await p.evaluate(async()=>{
   const m=await import("./document-store.mjs"),{canonicalIndustry}=await import("./core/industry-workflow.mjs");
   const saved=await m.listDocuments(),day=saved[0].document.issueDate;
   await m.exportDocumentBackup(day);
   return saved.sort((a,b)=>a.document.number.localeCompare(b.document.number)).map(x=>canonicalIndustry(x.industryInput).compiled.progress.new_retainage);
  });
  assert.deepEqual(totals,["3.33","3.34","3.33"]);assert.deepEqual(errors,[]);
 }finally{await ctx.close()}
}

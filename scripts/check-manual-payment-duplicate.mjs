// Independent tracker regression. Run against a temporary origin and synthetic invoices only.
import assert from "node:assert/strict";

const path="/workspace/invoice-tracker/",day="2026-12-17",asOf="2026-12-19";
const number="QA-DUPLICATE-TRACKER";
const invoice={kind:"invoice",confirmed:true,number,business:"Synthetic business",customer:"Synthetic customer",currency:"USD",total:"430.00",issueDate:"2026-12-15",dueDate:"2026-12-31"};
const payment={date:day,amount:"100",method:"Cash",reference:"QA-SAME"};
const normalized={...payment,amount:"0100.00",method:" cash ",reference:" ＱＡ－ｓａｍｅ "};
async function seed(tab,record=invoice){
 return tab.evaluate(async({record,asOf})=>(await import("/workspace/tracker-store.mjs")).saveIssued(record,asOf),{record,asOf});
}
async function show(tab,invoiceNumber=number){
 const row=tab.locator("#list .invoice-row").filter({has:tab.getByText(invoiceNumber+" · Synthetic customer",{exact:true})});
 await row.getByRole("button",{name:"View ledger"}).click();
 await tab.getByRole("heading",{name:invoiceNumber+" · Synthetic customer",exact:true}).waitFor();
}
async function enter(tab,p){
 for(const [id,value] of Object.entries({amount:p.amount,eventDate:p.date,method:p.method,reference:p.reference}))await tab.locator("#"+id).fill(value);
 await tab.locator("#confirmed").check();
}
const rows=tab=>tab.evaluate(async()=>(await import("/workspace/tracker-store.mjs")).allInvoices());
const state=async(tab,id)=>(await rows(tab)).find(r=>r.id===id);
const waitLedger=(tab,due)=>tab.waitForFunction(d=>document.querySelector("#detailBalance").textContent.startsWith("Outstanding: USD "+d+" ·"),due);
const saved=tab=>tab.locator("#trackerStatus").getByText("Transaction recorded locally.",{exact:true}).waitFor();
const conflict=tab=>tab.locator("#trackerError").getByText(/invoice changed in another tab/i).waitFor();
async function recordWithoutWarning(tab,p,due){
 let unexpected;
 const onDialog=async d=>{unexpected=d.message();await d.dismiss()};
 tab.on("dialog",onDialog);
 try{
  const before=await tab.locator("#events .event-row").count();
  await enter(tab,p);await tab.locator("#record").click();
  try{await tab.locator("#events .event-row").nth(before).waitFor({timeout:10000});await waitLedger(tab,due)}catch(e){if(unexpected)throw Error("An unrelated payment unexpectedly prompted: "+unexpected);throw e}
  await saved(tab);
 }finally{tab.off("dialog",onDialog)}
 assert.equal(unexpected,undefined);
}
async function possibleDuplicate(tab,accept,during){
 const seen=tab.waitForEvent("dialog",{timeout:15000}),click=tab.locator("#record").click().catch(e=>e);
 const dialog=await seen;
 try{
  assert.equal(dialog.type(),"confirm");
  assert.match(dialog.message(),/Possible duplicate payment.*USD 100\.00.*2026-12-17.*same method and reference.*second payment actually occurred.*does not move money/s);
  if(during)await during();
 }catch(e){await dialog.dismiss();throw e}
 await (accept?dialog.accept():dialog.dismiss());const error=await click;if(error)throw error;
}
async function replay(browser,base,record){
 const ctx=await browser.newContext();
 try{
  const tab=await ctx.newPage();await tab.goto(base+path);
  const [chooser]=await Promise.all([tab.waitForEvent("filechooser"),tab.locator("#restoreBackup").click()]);
  const dialog=tab.waitForEvent("dialog",{timeout:10000}).then(async d=>{
   assert.match(d.message(),/Import 1 validated invoices/);await d.accept();
  });
  await Promise.all([dialog,chooser.setFiles({name:"synthetic-existing-ledger.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify({schemaVersion:1,invoices:[record]}))})]);
  await tab.locator("#trackerStatus").getByText("Imported 1 invoices.",{exact:true}).waitFor();
  await show(tab);await waitLedger(tab,"230.00");
  assert.deepEqual(await rows(tab),[record],"Import/replay must retain both independently identified old entries exactly.");
 }finally{await ctx.close()}
}

export async function checkManualPaymentDuplicates(browser,base){
 const ctx=await browser.newContext({viewport:{width:390,height:844}});
 try{
  const a=await ctx.newPage(),b=await ctx.newPage(),errors=[],outside=[];
  for(const p of [a,b]){
   p.on("pageerror",e=>errors.push(e.message));
   p.on("request",r=>{if(new URL(r.url()).origin!==base||r.method()!=="GET"||r.postData()||r.url().includes(number))outside.push(r.url())});
  }
  await a.goto(base+path);
  const original=await seed(a),other=await seed(a,{...invoice,number:number+"-OTHER"});
  await a.reload();await b.goto(base+path);
  for(const p of [a,b]){await show(p);await waitLedger(p,"430.00");}
  await recordWithoutWarning(a,payment,"330.00");
  const initial=await state(a,original.id);assert.equal(initial.revision,1);

  // The old B tab has not observed A's write. It must reject before adding any row.
  await enter(b,payment);await b.locator("#record").click();await conflict(b);
  assert.deepEqual(await state(a,original.id),initial);
  await b.locator("#refresh").click();await waitLedger(b,"330.00");

  // An otherwise matching malformed currency amount must still fail ledger validation.
  await enter(b,{...payment,amount:"100.000"});
  let invalidWarning=false;
  const onInvalid=async d=>{invalidWarning=true;await d.dismiss()};
  b.on("dialog",onInvalid);
  try{await b.locator("#record").click();await b.locator("#trackerError").getByText(/excess currency precision/i).waitFor({timeout:10000})}
  finally{b.off("dialog",onInvalid)}
  assert.equal(invalidWarning,false);
  assert.deepEqual(await state(a,original.id),initial);

  // Formatting-only differences still match a real same-currency amount/key.
  await enter(b,normalized);await possibleDuplicate(b,false);
  await b.locator("#trackerStatus").getByText("Possible duplicate canceled. No payment was recorded.",{exact:true}).waitFor();
  assert.deepEqual(await state(a,original.id),initial);
  await waitLedger(b,"330.00");
  assert.equal(await b.locator("#confirmed").isChecked(),false);
  await b.waitForFunction(()=>document.activeElement===document.querySelector("#confirmed"));
  assert.equal(await b.locator("#amount").inputValue(),normalized.amount);
  assert.equal(await b.locator("#reference").inputValue(),normalized.reference);

  await b.locator("#confirmed").check();await possibleDuplicate(b,true);
  await waitLedger(b,"230.00");await saved(b);
  const separate=await state(b,original.id);
  assert.equal(separate.revision,2);
  assert.equal(separate.events.length,2);
  assert.notEqual(separate.events[0].id,separate.events[1].id);
  await replay(browser,base,separate);

  // Even accepting the warning does not authorize a stale commit during a second tab's write.
  await a.locator("#refresh").click();await waitLedger(a,"230.00");
  await enter(b,payment);
  await possibleDuplicate(b,true,async()=>{
   // Native modal windows can block pointer input in a sibling tab. Drive the
   // already-existing transaction API in the other tab, not a competing UI dialog.
   const written=await a.evaluate(async ({id,revision,p,asOf})=>{
    const {recordEvent}=await import("/workspace/tracker-store.mjs");
    return recordEvent(id,revision,{...p,kind:"payment",confirmed:true},asOf);
   },{id:original.id,revision:separate.revision,p:{...payment,date:"2026-12-18",amount:"20"},asOf});
   assert.equal(written.revision,3);
  });
  await conflict(b);
  const concurrent=await state(a,original.id);
  assert.equal(concurrent.revision,3);assert.equal(concurrent.events.at(-1).date,"2026-12-18");
  assert.equal(concurrent.events.at(-1).amount,"20");
  await a.locator("#refresh").click();await waitLedger(a,"210.00");

  await recordWithoutWarning(a,{...payment,date:"2026-12-18"},"110.00");
  await recordWithoutWarning(a,{...payment,amount:"10"},"100.00");
  await recordWithoutWarning(a,{...payment,method:"Card",amount:"100"},"0.00");
  await recordWithoutWarning(a,{...payment,amount:"3",reference:""},"0.00");
  await recordWithoutWarning(a,{...payment,amount:"3",reference:"   "},"0.00");
  assert.equal((await state(a,original.id)).events.length,8);
  await show(a,other.number);await waitLedger(a,"430.00");
  await recordWithoutWarning(a,payment,"330.00");
  assert.equal((await state(a,other.id)).events.length,1);
  assert.deepEqual({errors,outside},{errors:[],outside:[]});
  console.log("Manual tracker payment: normalized duplicate cancel leaves $330 unchanged, distinct override reaches $230, stale approval loses to current revision; legacy replay, different dates/amounts/methods/invoices and blank references remain supported.");
  return {normalizedMatch:true,cancelPreservesLedger:true,cancelFocusRestored:true,explicitSeparatePayment:true,staleApprovalRejected:true,legacyReplayPreserved:true,unrelatedPaymentsAllowed:true};
 }finally{await ctx.close()}
}

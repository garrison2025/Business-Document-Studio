import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {makeTrackerRegister} from "../src/preview/tracker-register.mjs";

export async function checkReports(browser,base){
 const context=await browser.newContext({viewport:{width:375,height:800},acceptDownloads:true});
 const page=await context.newPage(),errors=[];
 page.on("pageerror",e=>errors.push(e.message));
 page.setDefaultTimeout(9000);
 const download=async id=>{
  const [file]=await Promise.all([page.waitForEvent("download"),page.click("#"+id)]);
  return readFile(await file.path());
 };
 const statement="/workspace/statement-of-account-template/",aging="/workspace/accounts-receivable-aging-report/";
 try{
  await page.goto(base+statement);
  await page.fill("#business","Synthetic issuer");await page.fill("#customer","Test client");
  await page.fill("#opening","800");
  await page.fill('label:has-text("Reference") input',"Test");
  await page.selectOption('#lines select',"Payment");
  await page.fill('#lines input[inputmode="decimal"]',"100");
  assert.equal(await page.textContent("#amount"),"USD 700.00");
  assert.equal((await download("pdf")).subarray(0,5).toString(),"%PDF-");
  await page.selectOption("#source","sample");
  assert.equal(await page.textContent("#amount"),"USD 700.00");
  const record={business:"Test",customer:"A",currency:"USD",number:"T-1",issueDate:"2025-01-01",dueDate:"2025-01-31",total:"100",events:[],status:"issued"};
  await page.evaluate(async r=>{
   const store=await import("/workspace/tracker-store.mjs");
   await store.saveIssued({...r,kind:"invoice",confirmed:true},"2025-03-31");
   const [item]=await store.allInvoices();
   await store.recordEvent(item.id,0,{kind:"payment",amount:"20",date:"2025-02-15",confirmed:true},"2025-03-31");
  },record);
  await page.selectOption("#source","saved");
  await page.waitForFunction(()=>document.querySelector("#account").options.length);
  await page.fill("#start","2025-02-01");await page.fill("#end","2025-02-28");
  assert.equal(await page.textContent("#amount"),"USD 80.00");
  assert.match(await page.innerText("#output"),/Opening balance\s+100.00/);
  await page.goto(base+aging);
  await page.selectOption("#source","saved");
  await page.waitForFunction(()=>document.querySelector("#account").options.length);
  await page.fill("#end","2025-02-14");
  assert.equal(await page.textContent("#amount"),"USD 100.00");
  await page.fill("#end","2025-03-31");
  assert.equal(await page.textContent("#amount"),"USD 80.00");
  assert.equal(await page.locator("progress").nth(2).getAttribute("value"),"80");
  await page.selectOption("#source","file");
  await page.setInputFiles("#file",{name:"register.xlsx",mimeType:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",buffer:Buffer.from(makeTrackerRegister([record]))});
  await page.waitForFunction(()=>document.querySelector("#amount").textContent==="USD 100.00");
  assert.ok((await download("excel")).includes(Buffer.from("xl/worksheets/sheet1.xml")));
  await page.selectOption("#source","sample");
  assert.equal(await page.textContent("#amount"),"USD 1400.00");
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  assert.deepEqual(errors,[]);
  console.log("Statement opening balances, as-of aging, XLSX import and report downloads passed.");
 }finally{await context.close()}
}

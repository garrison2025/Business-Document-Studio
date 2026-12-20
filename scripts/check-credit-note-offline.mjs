import assert from "node:assert/strict";
import {waitForBridgeEditor} from "./check-bridge-editor-ready.mjs";
import {readFile} from "node:fs/promises";
import {inflateRawSync} from "node:zlib";

function packagePart(bytes,wanted){
 const end=bytes.lastIndexOf(Buffer.from([0x50,0x4b,0x05,0x06]));
 assert.ok(end>=0,"Missing ZIP central directory");
 let position=bytes.readUInt32LE(end+16);
 for(let i=0;i<bytes.readUInt16LE(end+10);i++){
  assert.equal(bytes.readUInt32LE(position),0x02014b50);
  const method=bytes.readUInt16LE(position+10),size=bytes.readUInt32LE(position+20),expanded=bytes.readUInt32LE(position+24),nameLength=bytes.readUInt16LE(position+28),local=bytes.readUInt32LE(position+42);
  if(bytes.toString("utf8",position+46,position+46+nameLength)===wanted){
   assert.equal(bytes.readUInt32LE(local),0x04034b50);
   const data=local+30+bytes.readUInt16LE(local+26)+bytes.readUInt16LE(local+28);
   assert.ok(method===0||method===8,"Unsupported ZIP member compression");
   const member=method===0?bytes.subarray(data,data+size):inflateRawSync(bytes.subarray(data,data+size));
   assert.equal(member.length,expanded);
   return member.toString("utf8");
  }
  position+=46+nameLength+bytes.readUInt16LE(position+30)+bytes.readUInt16LE(position+32);
 }
 assert.fail("Missing Office part: "+wanted);
}

export async function checkCreditNoteOffline(browser,base){
 const reports=[];
 const heading="FICTIONAL-CREDIT-OFFLINE";
 const expected=[["Document","CREDIT NOTE"],["Number",heading],["Reference","FICTIVE-INV-OFFLINE"],["Original invoice total","300.00"],["Prior credits","100.00"],["Credit amount","USD 100.00"],["Remaining creditable amount","100.00"]];
 for(const [ext,selector,part] of [["docx","#stWord","word/document.xml"],["xlsx","#stExcel","xl/worksheets/sheet1.xml"]]){
  const context=await browser.newContext({viewport:{width:390,height:844},acceptDownloads:true});
  try{
   const page=await context.newPage(),requests=[],errors=[];
   page.on("request",r=>{if(/^https?:/.test(r.url()))requests.push({url:r.url(),method:r.method()})});
   page.on("pageerror",e=>errors.push(String(e)));
   const response=await page.goto(base+"/workspace/credit-note/");
   assert.equal(response?.status(),200);
   assert.match((response?.headers()||{})["x-robots-tag"],/noindex.*nofollow/);
   const bridge=await waitForBridgeEditor(page),actionableRequests=requests.length;
   if(bridge){await context.setOffline(true);assert.equal(await page.evaluate(()=>navigator.onLine),false);}
   assert.equal(await page.locator("#stKind").inputValue(),"credit");
   for(const [id,val] of [["stNumber",heading],["stFrom","Fictional Business"],["stTo","Fictional Customer"],["stReference","FICTIVE-INV-OFFLINE"],["stOriginalTotal","300"],["stPriorCredit","201"],["stAmount","100"],["stReason","Fictional returned item"]])
    await page.locator("#"+id).fill(val);
   const confirmed=page.locator("#stConfirmed"),exports=["#stWord","#stExcel","#stPrint"].map(id=>page.locator(id));
   await confirmed.check();
   assert.match(await page.locator("#stError").innerText(),/Credit exceeds remaining creditable invoice amount/);
   assert.deepEqual(await Promise.all(exports.map(el=>el.isEnabled())),[false,false,false]);
   await page.locator("#stPriorCredit").fill("100");
   assert.equal(await confirmed.isChecked(),false);
   await confirmed.check();
   assert.match(await page.locator("#stPaper").innerText(),/Remaining creditable amount: 100\.00/);
   assert.deepEqual(await Promise.all(exports.map(el=>el.isEnabled())),[true,true,true]);
   assert.ok(requests.every(r=>r.url.startsWith(base+"/")&&r.method==="GET"));
   const before=requests.length;
   if(!bridge)await context.setOffline(true);
   assert.equal(await page.evaluate(()=>navigator.onLine),false);
   const [download]=await Promise.all([page.waitForEvent("download",{timeout:10000}),page.locator(selector).click()]);
   assert.equal(await download.failure(),null);
   assert.equal(download.suggestedFilename(),heading+"."+ext);
   const bytes=await readFile(await download.path());
   assert.equal(bytes.readUInt32LE(0),0x04034b50);
   const parsed=await page.evaluate(({xml,ext})=>{
    const doc=new DOMParser().parseFromString(xml,"application/xml");
    const cells=node=>Array.from(node.getElementsByTagNameNS("*","t")).map(cell=>cell.textContent);
    return {wellFormed:doc.documentElement.localName==="document"||doc.documentElement.localName==="worksheet",values:cells(doc),rows:ext==="xlsx"?Array.from(doc.getElementsByTagNameNS("*","row")).map(cells):[]};
   },{xml:packagePart(bytes,part),ext});
   assert.equal(parsed.wellFormed,true);
   for(const [label,value] of expected){
    if(ext==="docx")assert.ok(parsed.values.includes(label==="Document"?value:label+": "+value),label+" missing in DOCX");
    else assert.ok(parsed.rows.some(row=>row[0]===label&&row[1]===value),label+" missing in XLSX");
   }
   assert.ok(parsed.values.some(value=>value.includes("Not a payment receipt or proof that a refund was made")));
   assert.ok(!parsed.values.some(value=>value.includes("Amount received")));
   assert.equal(requests.length,before,"First offline "+ext+" attempted a request");
   if(bridge)assert.equal(requests.length,actionableRequests,"First actionable A editor, inputs and first "+ext+" export attempted a request");
   assert.deepEqual(errors,[]);
   reports.push({format:ext,bytes:bytes.length,offline:true,firstExport:true,networkRequestsAfterOffline:0,expectedAmounts:true,nonPaymentDisclaimer:true,overCreditRejected:true});
  }finally{await context.close()}
 }
 return reports;
}

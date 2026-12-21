import test from "node:test";
import assert from "node:assert/strict";
import {catalogContent,catalogFiles,catalogPath} from "../src/public/catalog-es.mjs";
import {paymentLabel,manualReceipt,trackedReceipt,receiptDocument} from "../src/core/receipt-es.mjs";
import {createTrackedInvoice,addTrackedEvent} from "../src/core/tracker.mjs";
import {structuredDocx} from "../src/preview/structured-export.mjs";
test("R82 independent preview amounts and all 16 linked files match",()=>{
 const files=catalogFiles(),html=catalogContent(),links=[...html.matchAll(/download href="([^"]+)"/g)].map(m=>m[1]);
 assert.equal(links.length,16);assert.deepEqual(links.sort(),Object.keys(files).map(n=>catalogPath+n).sort());
 for(const [key,total] of [["taller","64.92"],["limpieza","205.00"],["diseno","390.00"]]){
  assert.ok(html.split('data-sector="'+key+'"')[1].split("</article>")[0].includes("$"+total));
  for(const ext of ["-a4.pdf","-carta.pdf",".docx",".xlsx"]){
   const text=Buffer.from(files[key+ext]).toString("latin1");
   assert.ok(text.includes(total)&&text.includes("FACTURA"),key+ext);
   if(ext===".xlsx")assert.ok(text.includes("<f>"));
  }
 }
});
const day="2026-12-19",manual={number:"R-214",from:"Taller",to:"María",date:day,amount:"125",method:"Transferencia",purpose:"Abono",reference:"",confirmed:true};
test("R83 rejects unconfirmed, future, imprecise or zero manual payments",()=>{
 for(const change of [{confirmed:false},{date:"2026-12-20"},{amount:"0"},{amount:"125.005"}])assert.throws(()=>manualReceipt({...manual,...change},day));
 const d=receiptDocument(manualReceipt(manual,day));assert.match(Buffer.from(structuredDocx(d)).toString(),/USD 125.00/);
});
test("R83 repeated receipt copies preserve the original event and separate its refund",()=>{
 const r=createTrackedInvoice({kind:"invoice",confirmed:true,number:"R-214",business:"Taller",customer:"María",currency:"USD",total:"400.00",issueDate:day,dueDate:day},"inv",day);
 const payment=addTrackedEvent(r,{kind:"payment",id:"paid",date:day,amount:"125",confirmed:true},day);
 const refunded=addTrackedEvent(payment,{kind:"refund",id:"back",reversesId:"paid",date:day,amount:"25.00",confirmed:true},day);
 const before=structuredClone(refunded);
 for(const lang of ["es-US","en-US","es-US"]){
  const receipt=trackedReceipt(refunded,"paid",day),doc=receiptDocument(receipt,lang);
  assert.equal(receipt.id,"receipt-paid");assert.equal(receipt.receivedAmount,"125.00");assert.equal(receipt.refundedAmount,"25.00");
  assert.ok(doc.rows.some(([,v])=>v==="María"));assert.deepEqual(refunded,before);
 }
 assert.throws(()=>trackedReceipt(refunded,"back",day));
});

test("Receipt currency scales preserve exact fractional digits without float conversion",()=>{
 assert.equal(paymentLabel("125","USD"),"125.00");
 assert.equal(paymentLabel("00125.1","USD"),"125.10");
 assert.equal(paymentLabel("125","JPY"),"125");
 assert.equal(paymentLabel("125.01","KWD"),"125.010");
});

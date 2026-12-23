import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import {readFileSync} from "node:fs";
import {createTrackedInvoice,addTrackedEvent} from "../src/core/tracker.mjs";
import {manualReceipt,trackedReceipt,receiptDocument,paymentLabel} from "../src/core/receipt-es.mjs";
const script=readFileSync(new URL("../src/preview/receipt-es.mjs",import.meta.url),"utf8").replace(/^import .*?;$/gm,"");
const day="2020-12-19";
function invoice(n,who,v){
 const inv=createTrackedInvoice({kind:"invoice",confirmed:true,number:"TEST-"+n,business:"Synthetic example",customer:who,currency:"USD",total:"300.00",issueDate:day,dueDate:day},n,day);
 return addTrackedEvent(inv,{kind:"payment",id:"paid-"+n,date:day,amount:v,method:"example",confirmed:true},day);
}
async function harness(){
 const a=invoice("a","Synthetic A","125.00"),b=invoice("b","Synthetic B","75.00");
 let rows=[a,b],gate=null,issued=[];
 const ns={},events={};
 function elem(){return {value:"",lang:"",textContent:"",dataset:{},children:[],replaceChildren(){this.children=[]},append(...n){this.children.push(...n)},add(){}}}
 const $=k=>(ns[k]??=elem());$("language").value="es-US";$("size").value="letter";
 const document={getElementById:$,createElement:elem};
 const read=()=>{if(gate){const g=gate;gate=null;return g}return Promise.resolve(structuredClone(rows))};
 const window={addEventListener:(k,fn)=>{events[k]=fn},print:()=>issued.push(["print",JSON.stringify($("receipt").children)])};
 const env={document,window,Option:class{},allInvoices:read,Date,manualReceipt,trackedReceipt,receiptDocument,paymentLabel,
  downloadStructured:(d,id)=>issued.push(["word",JSON.stringify(d),id])};
 await vm.runInNewContext("(async()=>{"+script+"})()",env);
 const select=async key=>{$("source").value=key;$("source").onchange();await new Promise(r=>setImmediate(r))};
 function defer(){let release;gate=new Promise(r=>{release=r});return ()=>release(structuredClone(rows))}
 return {a,b,$,events,get rows(){return rows},set rows(v){rows=v},issued,select,defer};
}
for(const action of ["word","print"]){
 test("delayed "+action+" for A never emits B after selecting B",async()=>{
  const h=await harness();await h.select("1");
  const release=h.defer(),pending=h.$(action).onclick();
  await h.select("2");release();await pending;
  assert.equal(h.issued.length,0);
  await h.$(action).onclick();assert.equal(h.issued.length,1);assert.match(h.issued[0][1],/Synthetic B/);assert.doesNotMatch(h.issued[0][1],/Synthetic A/);
 });
}
test("normal A and revision changes require a new reviewed click; source ledger is never written",async()=>{
 const h=await harness();await h.select("1");const before=JSON.stringify(h.rows);
 await h.$("word").onclick();assert.equal(h.issued[0][2],"receipt-paid-a");assert.match(h.issued[0][1],/125.00/);assert.equal(JSON.stringify(h.rows),before);
 h.rows=[addTrackedEvent(h.a,{id:"ref-a",kind:"refund",reversesId:"paid-a",amount:"25.00",date:day,confirmed:true},day),h.b];
 const after=JSON.stringify(h.rows);await h.$("word").onclick();assert.equal(h.issued.length,1);assert.match(h.$("status").textContent,/Revise/);
 await h.$("word").onclick();assert.equal(h.issued.length,2);assert.match(h.issued[1][1],/25.00/);assert.equal(JSON.stringify(h.rows),after);
});
test("removed selected record cannot print and switching to the surviving record recovers",async()=>{
 const h=await harness();await h.select("1");h.rows=[h.b];await h.$("print").onclick();assert.equal(h.issued.length,0);assert.equal(h.$("print").disabled,true);
 await h.select("2");await h.$("print").onclick();assert.match(h.issued[0][1],/Synthetic B/);
});
test("checking an output cannot outlive an interface language change or pagehide",async()=>{
 const h=await harness();await h.select("1");let release=h.defer(),p=h.$("word").onclick();
 h.$("language").value="en-US";h.$("language").onchange();release();await p;assert.equal(h.issued.length,0);
 release=h.defer();p=h.$("print").onclick();h.events.pagehide();release();await p;assert.equal(h.issued.length,0);
});

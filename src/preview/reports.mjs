import {allInvoices} from "./tracker-store.mjs";
import {statement,account,age,ageLabels,days} from "./core/receivables.mjs";
import {dp,fmt,minor} from "./core/tracker.mjs";
import {projectLedger} from "./core/ledger.mjs";
import {readTrackerRegister} from "./tracker-register.mjs";
import {analyzeTrackerCsv,guessedMapping,maxBytes} from "./core/tracker-csv.mjs";
import {reportPdf} from "./report-pdf.mjs";
import {downloadStructured} from "./structured-export.mjs";
const $=id=>document.getElementById(id),isAge=document.body.dataset.report==="aging";
const local=new Date(),today=new Date(local-local.getTimezoneOffset()*60000).toISOString().slice(0,10);
const day=n=>new Date(Date.parse(today)+n*86400000).toISOString().slice(0,10);
const node=(tag,text)=>{const e=document.createElement(tag);e.textContent=text;return e};
const val=id=>$(id).value.trim();
const key=r=>isAge?JSON.stringify([r.business,r.currency]):account(r);
const money=(n,p)=>(n<0n?"-":"")+fmt(n<0n?-n:n,p);
function amount(v,p,signed=false){
 if(!/^-?\d{1,12}(\.\d+)?$/.test(v)||(!signed&&v.startsWith("-"))||(v.split(".")[1]||"").length>p)throw Error("Check amounts and decimal places for this currency.");
 return v.startsWith("-")?-minor(v.slice(1),p):minor(v,p);
}
let records=[],report,serial=0,loadError="";
$("end").max=$("end").value=today;
if(!isAge)$("start").value=today.slice(0,8)+"01";
function add(){
 const line=node("div","");line.className="line";
 for(const title of isAge?["Invoice #","Customer","Due date","Open amount"]:["Date","Reference","Activity","Amount"]){
  const label=node("label",title),input=node(title==="Activity"?"select":"input","");
  if(title==="Activity")for(const v of ["Invoice","Payment","Credit","Refund","Credit reversal"])input.add(new Option(v,v));
  else if(/date/i.test(title)){input.type="date";input.value=val("end")||today}
  else if(/amount/i.test(title))input.inputMode="decimal";
  else input.maxLength=title==="Customer"?160:64;
  label.append(input);line.append(label);
 }
 const remove=node("button","Remove");remove.onclick=()=>{line.remove();render()};line.append(remove);$("lines").append(line);
}
function manual(start,end){
 const c=val("currency"),p=dp[c],business=val("business"),customer=isAge?"":val("customer");
 if(!business||!isAge&&!customer)throw Error("Enter the names for this report.");
 const rows=Array.from($("lines").children,line=>Array.from(line.querySelectorAll("input,select"),e=>e.value.trim()));
 if(!rows.length&&isAge)throw Error("Add an invoice.");
 if(rows.some(row=>row.some(v=>!v)))throw Error("Fill in each row or remove unused rows.");
 if(isAge)return agingReport(rows.map(([number,customer,due,v])=>[number,customer,due,amount(v,p)]),business,c,end);
 let balance=amount(val("opening"),p,true);
 const head=[["Document","Statement of account"],["From",business],["Customer",customer],["Period",start+" to "+end],["Currency",c],["Opening balance",money(balance,p)]];
 const items=[["Date","Reference","Activity","Change","Balance"]];
 const sums=new Map();
 for(const [date,ref,type,v] of rows.sort((a,b)=>a[0].localeCompare(b[0]))){
  if(date<start||date>end)throw Error("Use transaction dates inside the statement period.");
  const delta=amount(v,p)*(["Payment","Credit"].includes(type)?-1n:1n);
  sums.set(type,(sums.get(type)||0n)+delta);
  items.push([date,ref,type,money(delta,p),money(balance+=delta,p)]);
 }
 for(const [type,n] of sums)head.push([type,money(n,p)]);
 head.push(["Closing balance",money(balance,p)]);
 return {rows:head,items,notice:"Negative balances represent customer credit."};
}
function agingReport(lines,business,c,end){
 const p=dp[c],buckets=ageLabels.map(()=>0n),customers=new Map(),seen=new Set();
 const items=[["Customer","Invoice #","Due","Days late","Open "+c]];
 let total=0n,late=0n;
 for(const [number,customer,dueDate,n] of lines.sort((a,b)=>a[2].localeCompare(b[2]))){
  const id=number.normalize("NFKC").toLowerCase();
  if(seen.has(id))throw Error("Duplicate invoice number: "+number);
  seen.add(id);if(!n)continue;
  const i=age({dueDate},end),over=Math.max(0,days(end,dueDate));
  buckets[i]+=n;total+=n;
  if(i){late+=n;customers.set(customer,(customers.get(customer)||0n)+n)}
  items.push([customer,number,dueDate,String(over),fmt(n,p)]);
 }
 if(customers.size)items.push(["Customer","Overdue "+c,"","",""],...[...customers].map(([name,n])=>[name,fmt(n,p),"","",""]));
 const rows=[["Document","Accounts receivable aging report"],["Business",business],["As of",end],["Currency",c],...buckets.map((v,i)=>[ageLabels[i],fmt(v,p)]),["Overdue",fmt(late,p)],["Outstanding",fmt(total,p)]];
 return {rows,items,notice:"Open balances only. Days late are measured from the contractual due date."};
}
function render(){
 report=null;$("error").textContent="";$("pdf").disabled=$("excel").disabled=true;
 $("output").replaceChildren();$("bars").replaceChildren();$("amount").textContent="—";$("caption").textContent=isAge?"Outstanding":"Closing balance";
 try{
  const mode=val("source"),end=val("end"),start=isAge?"":val("start");
  if(!end||end>today||!isAge&&(!start||start>end))throw Error("Check the dates. Use today or earlier.");
  let data;
  if(mode==="manual")data=manual(start,end);
  else if(mode==="sample"){
   if(isAge)data=agingReport([["A-16","Birch Co",day(10),60000n],["A-15","Birch Co",day(-10),35000n],["A-14","Oak Co",day(-45),45000n]],"Elm Studio (example)","USD",today);
   else data=statement([{business:"Elm Studio (example)",customer:"Birch Co",currency:"USD",number:"A-18",issueDate:day(-26),dueDate:today,total:"650",events:[{kind:"payment",date:day(-12),amount:"200"},{kind:"credit",date:day(-8),amount:"50"}]},{business:"Elm Studio (example)",customer:"Birch Co",currency:"USD",number:"A-17",issueDate:day(-40),dueDate:day(-10),total:"300",events:[]}],day(-30),today);
  }else{
   const chosen=records.filter(r=>key(r)===val("account"));
   if(!chosen.length)throw Error(loadError||(mode==="file"?"Select a register to calculate aging.":"No tracked invoices. Enter figures manually or try the example."));
   const {business,currency:c}=chosen[0];
   if(!isAge)data=statement(chosen,start,end);
   else{
    const lines=[];
    for(const r of chosen){
     if(mode==="file"&&r.issueDate>end)throw Error("The register includes invoices issued after this date. Check the balance date.");
     if(r.issueDate>end||r.status==="void"&&r.voidInfo.date<=end)continue;
     const due=projectLedger({...r,status:"issued"},r.events.filter(e=>e.date<=end),end).due;
     lines.push([r.number,r.customer,r.dueDate,minor(due,dp[c])]);
    }
    data=agingReport(lines,business,c,end);
   }
  }
  const c=data.rows.find(r=>r[0]==="Currency")[1],total=data.rows.at(-1)[1];
  $("amount").textContent=c+" "+total;
  if(isAge)for(const [label,v] of data.rows.slice(4,9)){
   const line=node("div",""),bar=node("progress","");bar.max=Number(total)||1;bar.value=Number(v);bar.setAttribute("aria-label",label);
   line.append(node("span",label),bar,node("strong",v));$("bars").append(line);
  }
  for(const group of [isAge?data.rows.slice(9,10):data.rows.slice(5),data.items]){
   const table=node("table","");
   for(const [i,row] of group.entries()){
    const tr=node("tr","");for(const v of row)tr.append(node(group===data.items&&(!i||row[1]==="Invoice #")?"th":"td",v));table.append(tr);
   }
   $("output").append(table);
  }
  $("output").append(node("p",data.notice));report=data;$("pdf").disabled=$("excel").disabled=false;
 }catch(e){$("error").textContent=e.message}
}
async function source(){
 const seq=++serial,mode=val("source");
 records=[];loadError="";$("account").replaceChildren();
 $("manual").hidden=$("inputPanel").hidden=mode!=="manual";$("group").hidden=!["file","saved"].includes(mode);
 if(isAge)$("upload").hidden=mode!=="file";
 for(const [id,v] of isAge?[["end",today]]:[["end",today],["start",day(-30)]]){
  const date=$(id);
  if(mode==="sample"&&!date.disabled){date.dataset.previous=date.value;date.value=v}
  if(mode!=="sample"&&date.disabled)date.value=date.dataset.previous;
 }
 $("end").disabled=mode==="sample";
 if(!isAge)$("start").disabled=mode==="sample";
 $("note").textContent=mode==="sample"?"Example uses dates relative to today.":mode==="file"?"Use outstanding amounts as of the selected date.":isAge?"Use the balance after payments and credits.":"Enter positive amounts. Payments and credits are subtracted.";
 render();
 try{
  let list=[];
  if(mode==="saved")list=await allInvoices();
  if(mode==="file"&&$("file").files.length){
   const f=$("file").files[0];if(f.size>maxBytes)throw Error("Use a workbook under 2 MB.");
   const parsed=await readTrackerRegister(new Uint8Array(await f.arrayBuffer()));
   const {valid,issues}=analyzeTrackerCsv(parsed,guessedMapping(parsed.header),[],today);
   if(issues.length)throw Error("Row "+issues[0].line+" · "+issues[0].message);
   list=valid.map((r,i)=>({...r,id:"file-"+i,status:"issued",events:[]}));
   if(!list.length)throw Error("The register has no invoice rows.");
  }
  if(seq!==serial)return;
  records=list;
  for(const id of new Set(records.map(key)))$("account").add(new Option(JSON.parse(id).join(" · "),id));
 }catch(e){if(seq!==serial)return;loadError=e.message}
 render();
}
$("source").onchange=source;if(isAge)$("file").onchange=source;
$("add").onclick=()=>{add();render()};
document.addEventListener("input",render);document.addEventListener("change",render);
$("excel").onclick=()=>{try{downloadStructured(report,isAge?"aging":"statement","xlsx")}catch(e){$("error").textContent=e.message}};
$("pdf").onclick=()=>{try{
 const a=node("a","");a.href=URL.createObjectURL(new Blob([reportPdf(report)],{type:"application/pdf"}));a.download=isAge?"aging.pdf":"statement.pdf";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000);
}catch(e){$("error").textContent=e.message}};
add();source();

import {projectLedger} from "./ledger.mjs";
import {minor,fmt,dp} from "./tracker.mjs";
export const ageLabels=["Current","1–30 days","31–60 days","61–90 days","Over 90 days"];
export const days=(end,start)=>(Date.parse(end)-Date.parse(start))/86400000;
export function age(r,date){
 const n=days(date,r.dueDate);
 return n<=0?0:n<=30?1:n<=60?2:n<=90?3:4;
}
export function aging(rows,date){
 const groups=new Map();
 for(const r of rows){
  const {due}=projectLedger(r,r.events,date),p=dp[r.currency],n=minor(due,p);
  if(r.status!=="issued"||!n)continue;
  if(!groups.has(r.currency))groups.set(r.currency,ageLabels.map(()=>0n));
  groups.get(r.currency)[age(r,date)]+=n;
 }
 return [...groups].map(([c,values])=>[c,values.map(n=>fmt(n,dp[c]))]);
}
export const account=r=>JSON.stringify([r.business,r.customer,r.currency]);
export function statement(rows,start,end){
 if(!rows.length||rows.some(r=>account(r)!==account(rows[0])))throw Error("Select a single customer, business and currency.");
 if(!start||!end||start>end)throw Error("Check the statement dates.");
 const {currency,business,customer}=rows[0],p=dp[currency];
 const money=n=>(n<0n?"-":"")+fmt(n<0n?-n:n,p);
 const totals={Invoice:0n,Payment:0n,Refund:0n,Credit:0n,"Credit reversal":0n,Void:0n};
 const entries=[],open=[];
 let opening=0n;
 for(const r of rows){
  let net=0n;
  function add(date,type,value,sign){
   if(date>end)return;
   const amount=minor(value,p)*sign;
   net+=amount;
   if(date<start){opening+=amount;return}
   totals[type]+=amount;
   entries.push([date,r.number,type,amount]);
  }
  add(r.issueDate,"Invoice",r.total,1n);
  if(r.status==="void")add(r.voidInfo.date,"Void",r.total,-1n);
  for(const e of r.events){
   const type={payment:"Payment",refund:"Refund",credit:"Credit","credit-reversal":"Credit reversal"}[e.kind];
   add(e.date,type,e.amount,["Payment","Credit"].includes(type)?-1n:1n);
  }
  if(net)open.push([r.number,net>0n?"Due "+r.dueDate:"Credit balance",money(net)]);
 }
 let balance=opening;
 const items=[["Date","Invoice #","Activity","Change","Balance"]];
 for(const [date,no,type,n] of entries.sort((a,b)=>a[0].localeCompare(b[0])))items.push([date,no,type,money(n),money(balance+=n)]);
 const head=[["Document","Customer statement"],["From",business],["Customer",customer],["Period",start+" to "+end],["Currency",currency],["Opening balance",money(opening)],...Object.entries(totals).map(([k,n])=>[k,money(n)]),["Closing balance",money(balance)]];
 if(open.length)items.push(["Open at period end","Invoice #","Status","Amount",""],...open.map(([no,label,n])=>["",no,label,n,""]));
 return {rows:head,items,notice:"Payments, credits and voids reduce the balance. Negative values mean credit."};
}
export function nextDate(anchor,frequency,period){
 const d=new Date(anchor+"T00:00:00Z"),day=d.getUTCDate();
 if(frequency==="weekly")d.setUTCDate(day+7*period);
 else{
  d.setUTCMonth(d.getUTCMonth()+(frequency==="quarterly"?3:1)*period,1);
  const last=new Date(d);last.setUTCMonth(last.getUTCMonth()+1,0);
  d.setUTCDate(Math.min(day,last.getUTCDate()));
 }
 return d.toISOString().slice(0,10);
}

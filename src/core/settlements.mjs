import {invoice,dueDate} from "./calculations.mjs";
const precision={USD:2,EUR:2,GBP:2,CAD:2,AUD:2,JPY:0,KWD:3};
const titles={receipt:"Payment receipt",cash:"Cash receipt",rent:"Rent receipt",sales:"Sales receipt",credit:"Credit note"};
function str(v,max,required=true){if(typeof v!=="string"||v.length>max||(required&&!v.trim()))throw Error("Complete the required document fields");return v.trim()}
function date(v){return dueDate({date:v,net_days:0})}
function minor(v,dp){if(typeof v!=="string"||v.length>20||!/^\d+(?:\.\d+)?$/.test(v))throw Error("Enter a valid nonnegative amount");const [a,b=""]=v.split(".");if(b.length>dp)throw Error("Too many currency decimal places");const n=BigInt(a)*10n**BigInt(dp)+BigInt(b.padEnd(dp,"0")||"0");if(n*100n>999999999999n*10n**BigInt(dp))throw Error("Amount limit exceeded");return n}
function fmt(n,dp){const p=10n**BigInt(dp);return String(n/p)+(dp?"."+String(n%p).padStart(dp,"0"):"")}
// Standalone credit item totals use the same exact decimal invoice engine.
function calculateCreditItems(d){
 if(!Object.hasOwn(precision,d.currency)||!Array.isArray(d.lines)||!d.lines.length||d.lines.length>500)throw Error("Enter credit items");
 const dp=precision[d.currency],lines=d.lines.map(l=>{
  if(typeof l?.quantity!=="string"||!/^\d{1,10}(?:\.\d{1,6})?$/.test(l.quantity)||Number(l.quantity)<=0)throw Error("Quantity must be positive");
  return {description:str(l.description,500),quantity:l.quantity,price:l.price,taxRate:l.taxRate};
 });
 const totals=invoice({lines,discount:d.discount,inclusive:d.inclusive,dp,details:true});
 return {lines:lines.map((l,i)=>({...l,gross:totals.gross[i]})),subtotal:totals.subtotal,tax:totals.tax,discount:totals.document_discount,inclusive:d.inclusive,total:totals.total};
}
function compileSettlement(d,asOf){
 if(!Object.hasOwn(titles,d.kind)||!Object.hasOwn(precision,d.currency))throw Error("Invalid document type or currency");
 date(asOf);const day=date(d.date);if(day>asOf||d.confirmed!==true)throw Error("Confirm an actual transaction dated on or before today");
 const dp=precision[d.currency],common={kind:d.kind,title:titles[d.kind],number:str(d.number,64),from:str(d.from,160),to:str(d.to,160),date:day,currency:d.currency,reference:str(d.reference,120,d.kind==="credit"),notes:str(d.notes,5000,false)};
 if(d.kind==="credit"&&d.creditMode!==undefined&&!["amount","itemized"].includes(d.creditMode))throw Error("Invalid credit mode");
 const items=d.kind==="credit"&&d.creditMode==="itemized"?calculateCreditItems(d):null;
 const amount=minor(items?items.total:d.amount,dp);if(amount<=0n)throw Error("Amount must be positive");
 if(d.kind==="credit"){
  const total=minor(d.originalTotal,dp),prior=minor(d.priorCredit,dp),originalDate=date(d.originalDate);
  if(originalDate>day)throw Error("Credit date cannot precede original invoice");
  if(prior+amount>total)throw Error("Credit exceeds remaining creditable invoice amount");
  return {...common,...(items||{}),amount:fmt(amount,dp),originalTotal:fmt(total,dp),priorCredit:fmt(prior,dp),originalDate,remainingCreditable:fmt(total-prior-amount,dp),reason:str(d.reason,500),notice:"Credit adjustment only. Not a payment receipt or proof that a refund was made. Prior credits are user-supplied; verify against the original ledger."+(items?" Enter the originally applicable discounts and tax rates yourself. This standalone note does not update the invoice tracker.":"")};
 }
 const method=d.kind==="cash"?"Cash":str(d.method,80);
 const base={...common,amount:fmt(amount,dp),method,notice:"Acknowledges a user-confirmed actual payment. This document does not process payments or update the invoice tracker."};
 if(d.kind==="cash"){const tendered=minor(d.tendered,dp);if(tendered<amount)throw Error("Cash tendered is less than the amount received");return {...base,purpose:str(d.purpose,500),tendered:fmt(tendered,dp),change:fmt(tendered-amount,dp)}}
 if(d.kind==="rent"){const start=date(d.periodStart),end=date(d.periodEnd);if(end<start)throw Error("Rent period end cannot precede start");const rent=minor(d.rentDue,dp);if(amount>rent)throw Error("Payment exceeds rent for this period; record other amounts separately");return {...base,property:str(d.property,500),periodStart:start,periodEnd:end,rentDue:fmt(rent,dp),remaining:fmt(rent-amount,dp),notice:base.notice+" Balance is for this stated period only; enter the rent outstanding before this payment."}}
 if(d.kind==="sales"){
  if(!Array.isArray(d.lines)||!d.lines.length||d.lines.length>500)throw Error("Enter sales items");
  const lines=d.lines.map(l=>{if(!/^\d{1,10}(?:\.\d{1,6})?$/.test(l.quantity)||Number(l.quantity)<=0)throw Error("Quantity must be positive");return {description:str(l.description,500),quantity:l.quantity,price:l.price,taxRate:l.taxRate}});
  const totals=invoice({lines,discount:d.discount,inclusive:d.inclusive,dp});
  if(minor(totals.total,dp)!==amount)throw Error("Sales receipt requires confirmed payment equal to the sale total; use payment receipt for partial payments");
  return {...base,lines:lines.map(l=>({...l,gross:invoice({lines:[[l.quantity,l.price,"0"]],dp}).total})),subtotal:totals.subtotal,tax:totals.tax,discount:d.discount,inclusive:d.inclusive,total:totals.total};
 }
 return {...base,purpose:str(d.purpose,500)};
}
function settlementRows(v){
 const credit=v.kind==="credit",rows=[["Document",v.title.toUpperCase()],["Number",v.number],[credit?"Issued by":"Received by",v.from],[credit?"Customer":"Received from",v.to],["Date",v.date],["Currency",v.currency],["Reference",v.reference]];
 if(credit){rows.push(["Original invoice date",v.originalDate],["Original invoice total",v.originalTotal],["Prior credits",v.priorCredit],["Credit reason",v.reason]);if(v.lines)rows.push(["Item subtotal",v.currency+" "+v.subtotal],["Discount",v.currency+" "+v.discount],[v.inclusive?"Tax included in credit":"Tax credited",v.currency+" "+v.tax]);rows.push(["Credit amount",v.currency+" "+v.amount],["Remaining creditable amount",v.remainingCreditable]);}
 else {rows.push(["Payment method",v.method]);if(v.kind==="receipt"||v.kind==="cash")rows.push(["Payment for",v.purpose]);if(v.kind==="cash")rows.push(["Cash tendered",v.tendered],["Change returned",v.change]);if(v.kind==="rent")rows.push(["Property",v.property],["Rent period",v.periodStart+" to "+v.periodEnd],["Rent outstanding before payment",v.rentDue],["Remaining rent",v.remaining]);if(v.kind==="sales")rows.push(["Subtotal",v.subtotal],["Discount",v.discount],[v.inclusive?"Tax included":"Tax",v.tax],["Sale total",v.total]);rows.push(["Amount received",v.currency+" "+v.amount]);if(v.kind==="cash")rows.push(["Receiver signature (optional)","____________________"]);if(v.kind==="rent")rows.push(["Landlord / agent signature (optional)","____________________"]);}
 return {rows,items:v.lines?[["Description","Quantity","Unit price","Tax %","Gross"],...v.lines.map(l=>[l.description,l.quantity,l.price,l.taxRate,l.gross])]:[],notes:v.notes,notice:v.notice};
}
export {compileSettlement,settlementRows,calculateCreditItems};

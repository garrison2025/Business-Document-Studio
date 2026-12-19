import {invoice,balance,dueDate,markup} from "./calculations.mjs";
const precisions={USD:2,EUR:2,GBP:2,CAD:2,AUD:2,JPY:0,KWD:3};
function precision(currency){if(!Object.hasOwn(precisions,currency))throw Error("Unsupported currency");return precisions[currency]}
function minor(v,dp){const [a,b=""]=v.split(".");return BigInt(a)*10n**BigInt(dp)+BigInt(b.padEnd(dp,"0")||"0")}
function fmt(n,dp){const f=10n**BigInt(dp),a=n<0n?-n:n;return (n<0n?"-":"")+String(a/f)+(dp?"."+String(a%f).padStart(dp,"0"):"")}
function invoiceCalculator(d){
 const dp=precision(d.currency);
 if(!Array.isArray(d.lines)||!d.lines.length||d.lines.length>100)throw Error("Enter 1 to 100 items");
 const totals=invoice({lines:d.lines,discount:d.discount,shipping:d.shipping,shipping_rate:d.shippingRate,inclusive:d.inclusive,dp});
 return {...totals,...balance({total:totals.total,credit:d.credit,paid:d.paid,refund:d.refund,dp}),currency:d.currency};
}
function dateCalculator({date,days}){
 if(typeof days!=="string"||!/^\d{1,5}$/.test(days))throw Error("Enter whole calendar days");
 const result=dueDate({date,net_days:Number(days)});
 return {date:result,days:Number(days),weekday:["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"][new Date(result+"T00:00:00Z").getUTCDay()]};
}
function markupInput(field,read){
 try{return read()}catch(error){
  if(!(error instanceof RangeError))throw error;
  const label={cost:"Unit cost",sale:"Selling price",rate:"Percentage"}[field];
  const message=error.message==="Invalid decimal"?label+" must be a nonnegative number (up to six decimal places).":
   (field!=="rate"&&error.message.includes("limit exceeded")?label+" exceeds the amount limit.":error.message);
  throw Object.assign(new RangeError(message,{cause:error}),{field});
 }
}
function markupCalculator({cost,sale:enteredSale,rate,mode,currency}){
 const dp=precision(currency);
 if(!["markup","margin","sale"].includes(mode))throw Error("Choose a calculation mode");
 const amount=(input)=>invoice({lines:[["1",input,"0"]],dp}).total;
 const c=markupInput("cost",()=>amount(cost));
 const value=mode==="sale"?markupInput("sale",()=>amount(enteredSale)):
  markupInput("rate",()=>markup({cost,[mode==="markup"?"markup_percent":"margin_percent"]:rate,dp}));
 const sale=typeof value==="string"?value:value.sale;
 const salesMinor=minor(sale,dp),costMinor=minor(c,dp),profit=salesMinor-costMinor;
 const ratio=(den)=>den===0n?null:fmt((profit<0n?-1n:1n)*(((profit<0n?-profit:profit)*20000n+den)/(2n*den)),2);
 return {cost:c,sale,profit:fmt(profit,dp),actualMarkup:ratio(costMinor),actualMargin:ratio(salesMinor),currency};
}
export {invoiceCalculator,dateCalculator,markupCalculator};

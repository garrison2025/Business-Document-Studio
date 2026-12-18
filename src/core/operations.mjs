import {invoice,dueDate} from "./calculations.mjs";
const precision={USD:2,EUR:2,GBP:2,CAD:2,AUD:2,JPY:0,KWD:3};
const kinds={purchase:"Purchase order",proforma:"Proforma invoice",delivery:"Delivery note"};
function field(v,max,required=true){if(typeof v!=="string"||v.length>max||required&&!v.trim())throw Error("Missing or invalid document field");return v.trim()}
function date(v){return dueDate({date:v,net_days:0})}
function units(v){if(typeof v!=="string"||!/^\d{1,10}(?:\.\d{1,6})?$/.test(v))throw Error("Use a nonnegative quantity with up to six decimal places");const [w,f=""]=v.split(".");return BigInt(w)*1000000n+BigInt(f.padEnd(6,"0"))}
function fmt(n){return String(n/1000000n)+(n%1000000n?"."+String(n%1000000n).padStart(6,"0").replace(/0+$/,""):"")}
function compileOperation(d,asOf,{draft=false}={}){
 if(!Object.hasOwn(kinds,d.kind)||!Array.isArray(d.lines)||!d.lines.length||d.lines.length>500)throw Error("Invalid document kind or line count");
 const common={kind:d.kind,title:kinds[d.kind],number:field(d.number,64),from:field(d.from,160),to:field(d.to,160),date:date(d.date),reference:field(d.reference,120,d.kind==="delivery"),address:field(d.address,500,d.kind!=="proforma"),notes:field(d.notes,5000,false)};
 date(asOf);
 if(d.kind==="delivery"){
  if(!draft&&(d.confirmed!==true||common.date>asOf))throw Error("Confirm actual dispatch on or before today");
  const lines=d.lines.map(l=>{const ordered=units(l.ordered),prior=units(l.prior),delivered=units(l.delivered);if(ordered<=0n||prior+delivered>ordered)throw Error("Delivered quantity exceeds the order");return {description:field(l.description,500),ordered:fmt(ordered),prior:fmt(prior),delivered:fmt(delivered),remaining:fmt(ordered-prior-delivered)}});
  if(!draft&&!lines.some(l=>units(l.delivered)>0n))throw Error("Enter at least one item actually dispatched");
  return {...common,lines,notice:draft?"Unconfirmed delivery draft. Not evidence of dispatch or receipt.":"Dispatch record only. Not a payment receipt or proof of customer acceptance."};
 }
 if(!Object.hasOwn(precision,d.currency))throw Error("Unsupported currency");
 const target=date(d.target);if(target<common.date)throw Error("Expected delivery / validity cannot precede document date");
 const lines=d.lines.map(l=>{if(units(l.quantity)<=0n)throw Error("Quantity must be positive");return {description:field(l.description,500),quantity:l.quantity,price:l.price,taxRate:l.taxRate}});
 const dp=precision[d.currency],totals=invoice({lines,shipping:d.shipping,shipping_rate:d.shippingRate,discount:d.discount,inclusive:d.inclusive,dp});
 const gross=lines.map(l=>invoice({lines:[[l.quantity,l.price,"0"]],dp}).total);
 return {...common,target,lines:lines.map((l,i)=>({...l,gross:gross[i]})),currency:d.currency,shipping:d.shipping,shippingRate:d.shippingRate,discount:d.discount,inclusive:d.inclusive,totals,notice:d.kind==="purchase"?"Buyer purchase request. Not an invoice or proof of payment.":"Provisional invoice for proposed supply. Not a final tax invoice or proof of payment."};
}
function operationRows(d){
 const delivery=d.kind==="delivery";
 const head=[["Document",d.title.toUpperCase()],["Number",d.number],[d.kind==="purchase"?"Buyer":"From / sender",d.from],[d.kind==="purchase"?"Supplier":"To / recipient",d.to],["Date",d.date],["Reference",d.reference],["Delivery address / destination",d.address]];
 if(!delivery)head.push([d.kind==="purchase"?"Expected delivery":"Valid until",d.target],["Currency",d.currency]);
 const rows=delivery?[[ "Description","Ordered","Previously dispatched","This dispatch","Remaining"],...d.lines.map(l=>[l.description,l.ordered,l.prior,l.delivered,l.remaining])]:[["Description","Qty","Unit price","Tax %","Gross"],...d.lines.map(l=>[l.description,l.quantity,l.price,l.taxRate,l.gross]),["Subtotal",d.totals.subtotal],["Discount",d.discount],["Shipping",d.shipping],["Shipping tax %",d.shippingRate],[d.inclusive?"Tax included":"Tax",d.totals.tax],["Total",d.currency+" "+d.totals.total]];
 // These are intentionally blank paper fields, never a recorded acceptance event.
 if(delivery)rows.push(["Receiver name (after delivery)","____________________"],["Receiver signature (after delivery)","____________________"],["Actual receipt date","____________________"]);
 return {head,rows,notes:d.notes,notice:d.notice};
}
export {compileOperation,operationRows,units,fmt};

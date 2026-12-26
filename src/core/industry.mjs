import {invoice,progress,dueDate} from "./calculations.mjs";
import {profiles,industryDocumentRoute,cleaningLinkedQuotePath} from "./industry-config.mjs";
const currencyDP={USD:2,EUR:2,GBP:2,CAD:2,AUD:2,JPY:0,KWD:3};
function text(v,max,required=false){if(typeof v!=="string"||v.length>max||(required&&!v.trim()))throw Error("Complete required document details.");return v.trim()}
function units(v){if(typeof v!=="string"||!/^\d{1,9}(?:\.\d{1,6})?$/.test(v))throw Error("Enter a nonnegative decimal (up to six decimal places).");const [a,b=""]=v.split(".");return BigInt(a)*1000000n+BigInt(b.padEnd(6,"0"))}
function unitString(n){return String(n/1000000n)+(n%1000000n?"."+String(n%1000000n).padStart(6,"0").replace(/0+$/,""):"")}
function roofArea(area,waste){const a=units(area),w=units(waste);if(w>100000000n)throw Error("Waste allowance cannot exceed 100%.");return unitString((a*(100000000n+w)+99999999n)/100000000n)}
function derivedQuantity(profile,category,fields){
 const source=profile.sources?.[category];if(!source)throw Error("This charge has no automatic quantity source.");
 if(source==="nights"||source==="room-nights"){
  const start=dueDate({date:fields.start,net_days:0}),end=dueDate({date:fields.end,net_days:0});
  const nights=(Date.parse(end+"T00:00:00Z")-Date.parse(start+"T00:00:00Z"))/86400000;
  if(!Number.isSafeInteger(nights)||nights<=0)throw Error("Check-out must follow check-in.");
  return source==="nights"?String(nights):unitString(BigInt(nights)*units(fields.rooms));
 }
 if(source==="asset-days"){const n=units(fields.days)*units(fields.count);if(n%1000000n)throw Error("Asset-day quantity exceeds six decimal places.");return unitString(n/1000000n)}
 return unitString(units(fields[source]));
}
function stableCleaningMode(d,route){
 if(d.allocationMode===undefined)return undefined;
 if(d.allocationMode!=="stable-line-id-v1"||route?.path!==cleaningLinkedQuotePath||d.mode!=="items")throw Error("Invalid stable allocation for this industry document.");
 return d.allocationMode;
}
function stableIndustryLineId(id){if(typeof id!=="string"||!/^[a-zA-Z0-9_-]{1,100}$/.test(id))throw Error("Invalid stable industry line ID.");return id;}
function compileIndustry(d){
 const route=industryDocumentRoute(d.path);if(!route)throw Error("Unsupported industry tool");
 const profile=profiles[route.industry],kind=route.kind,stable=stableCleaningMode(d,route);
 if(!Object.hasOwn(currencyDP,d.currency))throw Error("Unsupported currency");
 const dp=currencyDP[d.currency],date=dueDate({date:d.date,net_days:0}),target=dueDate({date:d.target,net_days:0});if(target<date)throw Error("Due date or validity cannot precede issue date.");
 const fields={};for(const [key,label,type] of profile.fields){const v=text(d.fields?.[key]??"",500);if(v&&type==="date")dueDate({date:v,net_days:0});if(v&&(type==="number"||type==="percent")){const n=units(v);if(type==="percent"&&n>100000000n)throw Error(label+" cannot exceed 100%.");}fields[key]=v}
 if(fields.start&&fields.end&&fields.end<fields.start)throw Error("End date cannot precede start date.");
 if(route.industry==="commercial-invoice"){
  if(fields.packages&&(!/^\d+$/.test(fields.packages)||units(fields.packages)===0n))throw Error("Package count must be a positive whole number.");
  if(fields.net&&fields.gross&&units(fields.gross)<units(fields.net))throw Error("Gross weight cannot be less than net weight.");
 }
 const scope=text(d.scope??"",5000,kind!=="invoice");
 const base={path:d.path,kind,industry:route.industry,title:profile.name+" "+kind,number:text(d.number,64,true),business:text(d.business,160,true),customer:text(d.customer,160,true),date,target,currency:d.currency,fields,scope,status:kind==="quote"?"proposed":kind==="estimate"?"estimated":"draft",notes:text(d.notes??"",5000)};
 let lines=[],progressResult=null;
 if(d.mode==="progress"){
  if(route.industry!=="construction"||kind!=="invoice")throw Error("Progress billing is restricted to construction invoices.");
  progressResult=progress({...d.progress,dp,details:true});
  if(progressResult.net.startsWith("-"))throw Error("Negative net billing must be handled as a credit note.");
  lines=[{description:"Current progress billing (net of retainage and releases)",quantity:"1",price:progressResult.net,taxRate:d.progressTax??"0",category:"progress",unit:"job"}];
 }else{
  if(!Array.isArray(d.lines)||d.lines.length<1||d.lines.length>500)throw Error("Enter line items.");
  lines=d.lines.map(l=>{
   const spec=profile.charges.find(c=>c[0]===l.category);if(!spec)throw Error("Invalid industry charge.");
   let q=l.quantity;if(l.source==="roof-area"){if(route.industry!=="roofing"||l.category!=="material")throw Error("Invalid roof quantity source");q=roofArea(fields.area,fields.waste||"0");}else if(l.source==="profile")q=derivedQuantity(profile,l.category,fields);else if(l.source&&l.source!=="manual")throw Error("Invalid quantity source");
   if(units(q)<=0n)throw Error("Quantity must be positive.");
   return {description:text(l.description,500,true),quantity:q,price:l.price,taxRate:l.taxRate,...(stable?{id:stableIndustryLineId(l.id)}:{}),...(l.lineDiscount!==undefined?{lineDiscount:l.lineDiscount}:{}),category:l.category,unit:spec[2],source:l.source||"manual"};
  });
 }
 const totals=invoice({lines,discount:d.mode==="progress"?"0":d.discount,shipping:"0",shipping_rate:"0",inclusive:d.inclusive,dp,details:true});
 const gross=totals.gross;
 return {...base,...(stable?{allocationMode:stable}:{}),lines:lines.map((l,i)=>({...l,gross:gross[i],discountAmount:totals.line_discounts[i]})),totals,progress:progressResult,discount:d.mode==="progress"?"0":d.discount,inclusive:d.inclusive,notice:kind==="invoice"?"Draft billing document. No payment recorded.":kind==="estimate"?"Estimate only; amounts may change. Not an invoice.":"Proposed quotation; no acceptance or payment is implied."};
}
function consultingChargeLabel(path,line){
 if(path!=="/invoice/consulting/"||line.category!=="expense")return line.description;
 // Preserve user-written status wording; a presentation label must never contradict it.
 if(/\b(?:approv(?:ed|al)|unapproved|pending|rejected|denied|declined|unauthori[sz]ed|not authori[sz]ed)\b/i.test(line.description)||/^(?:expense reimbursements?|reimbursable expenses?|reimbursements?)\b/i.test(line.description))return line.description;
 return "Approved expense: "+line.description;
}
function industryRows(d){
 const p=profiles[d.industry];const rows=[["Document",d.title],["Number",d.number],["From",d.business],["To",d.customer],["Date",d.date],[d.kind==="invoice"?"Due date":"Valid until",d.target],["Currency",d.currency],["Status",d.status],...p.fields.filter(([k])=>d.fields[k]).map(([k,l])=>[l,d.fields[k]])];
 if(d.scope)rows.push([d.kind==="estimate"?"Assumptions / exclusions":"Scope / terms",d.scope]);
 if(d.progress?.rounding){
  const p=d.progress;
  rows.push(["Retention calculation",p.rounding==="period"?"Per period":"Cumulative difference"],["Per-period amount",p.period_amount],["Cumulative difference",p.alignment_difference],["Final adjustment included",p.adjustment]);
 }
 if(d.progress)for(const [k,l] of [["prior_gross","Prior gross billing"],["cumulative_gross","Cumulative gross billing"],["gross","Current gross billing"],["prior_held","Prior held retention"],["new_retainage","New retainage"],["retention_released","Retention released"],["held","Remaining retainage"],["net","Current net billing"]])rows.push([l,d.progress[k]]);
 const hasDiscount=d.lines.some(l=>Number(l.discountAmount)>0);return {rows,items:[["Item / charge","Qty","Unit","Unit price","Tax %","Gross",...(hasDiscount?["Line discount"]:[])],...d.lines.map(l=>[consultingChargeLabel(d.path,l),l.quantity,l.unit,l.price,l.taxRate,l.gross,...(hasDiscount?[l.discountAmount]:[])])],totals:[["Subtotal",d.totals.subtotal],...(hasDiscount?[["Line discounts",d.totals.line_discount_total]]:[]),["Discount",d.discount],[d.inclusive?"Tax included":"Tax",d.totals.tax],["Total",d.currency+" "+d.totals.total]],notes:d.notes,notice:d.notice};
}
export {compileIndustry,industryRows,roofArea,derivedQuantity,stableCleaningMode,stableIndustryLineId};

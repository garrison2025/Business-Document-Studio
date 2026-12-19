import {validateEventPlannerInvoice,eventPlannerInvoiceItems,eventPlannerInvoiceNotice} from "./event-planner-invoice.mjs";
import {pressureWashingChargeDescription,validatePressureWashingInvoice} from "./pressure-washing-invoice.mjs";
import {validateInteriorDesignBilling,interiorDesignChargeDescription,interiorDesignBillingNotice} from "./interior-design-invoice.mjs";
import {validateVeterinaryInvoice,veterinaryInvoiceItems,veterinaryBillingNotice} from "./veterinary-invoice.mjs";
import {computerRepairChargeDescription,validateComputerRepairBilling} from "./computer-repair-invoice.mjs";
import {commercialGoodsDetails,commercialInvoiceItems,commercialInvoiceNotice,commercialInvoiceText,validateCommercialInvoice} from "./commercial-invoice.mjs";
import {lawFirmChargeDescription,validateLawFirmBilling} from "./law-firm-invoice.mjs";
import {bookkeeperChargeDescription,validateBookkeeperBilling} from "./bookkeeper-invoice.mjs";
import {invoice,progress,dueDate} from "./calculations.mjs";
import {profiles,industryRoutes} from "./industry-config.mjs";
import {propertyManagementChargeDescription,validatePropertyManagementBilling} from "./property-management-invoice.mjs";
import {checkStaffingFields,checkStaffingLines,staffingWorkerCode} from "./staffing-invoice.mjs";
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
function compileIndustry(d){
 const route=industryRoutes.find(r=>r.path===d.path);if(!route)throw Error("Unsupported industry tool");
 const profile=profiles[route.industry],kind=route.kind;
 if(!Object.hasOwn(currencyDP,d.currency))throw Error("Unsupported currency");
 const dp=currencyDP[d.currency],date=dueDate({date:d.date,net_days:0}),target=dueDate({date:d.target,net_days:0});if(target<date)throw Error("Due date or validity cannot precede issue date.");
 const fields={};for(const [key,label,type] of profile.fields){const v=text(d.fields?.[key]??"",500);if(v&&type==="date")dueDate({date:v,net_days:0});if(v&&(type==="number"||type==="percent")){const n=units(v);if(type==="percent"&&n>100000000n)throw Error(label+" cannot exceed 100%.");}fields[key]=v}
 if(route.industry==="commercial-invoice")fields.incoterms=commercialInvoiceText(d.fields?.incoterms,500,"agreed Incoterms text");
 if(fields.start&&fields.end&&fields.end<fields.start)throw Error("End date cannot precede start date.");
 if(route.industry==="staffing-agency")checkStaffingFields(fields);
 if(route.industry==="property-management")validatePropertyManagementBilling(fields);
 if(route.industry==="bookkeeper")validateBookkeeperBilling(fields);
 if(route.industry==="computer-repair")validateComputerRepairBilling(fields);
 if(route.industry==="veterinarian")validateVeterinaryInvoice(fields,date);
 if(route.industry==="event-planner")validateEventPlannerInvoice(fields);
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
   return {description:text(l.description,500,true),...(route.industry==="staffing-agency"?{workerCode:staffingWorkerCode(l.category,l.workerCode)}:{}),...(route.industry==="commercial-invoice"?commercialGoodsDetails(l):{}),quantity:q,price:l.price,taxRate:l.taxRate,...(l.lineDiscount!==undefined?{lineDiscount:l.lineDiscount}:{}),category:l.category,unit:spec[2],source:l.source||"manual"};
  });
 }
 if(route.industry==="staffing-agency")checkStaffingLines(lines);
 if(route.industry==="law-firm")validateLawFirmBilling(fields,lines);
 if(route.industry==="commercial-invoice")validateCommercialInvoice(fields,lines);
 if(route.industry==="pressure-washing-invoice")validatePressureWashingInvoice(fields,date,lines);
 if(route.industry==="interior-design")validateInteriorDesignBilling(fields,lines);
 const totals=invoice({lines,discount:d.mode==="progress"?"0":d.discount,shipping:"0",shipping_rate:"0",inclusive:d.inclusive,dp,details:true});
 const gross=totals.gross;
 return {...base,lines:lines.map((l,i)=>({...l,gross:gross[i],discountAmount:totals.line_discounts[i]})),totals,progress:progressResult,discount:d.mode==="progress"?"0":d.discount,inclusive:d.inclusive,notice:kind==="invoice"?"Draft billing document. No payment recorded.":kind==="estimate"?"Estimate only; amounts may change. Not an invoice.":"Proposed quotation; no acceptance or payment is implied."};
}
function industryRows(d){
 const p=profiles[d.industry];const rows=[["Document",d.title],["Number",d.number],["From",d.business],["To",d.customer],["Date",d.date],[d.kind==="invoice"?"Due date":"Valid until",d.target],["Currency",d.currency],["Status",d.status],...p.fields.filter(([k])=>d.fields[k]&&!(d.industry==="computer-repair"&&k==="warrantyConfirmed")).map(([k,l])=>[l,d.fields[k]])];
 if(d.scope)rows.push([d.kind==="estimate"?"Assumptions / exclusions":"Scope / terms",d.scope]);
 if(d.progress)for(const [k,l] of [["prior_gross","Prior gross billing"],["cumulative_gross","Cumulative gross billing"],["gross","Current gross billing"],["prior_held","Prior held retention"],["new_retainage","New retainage"],["retention_released","Retention released"],["held","Remaining retainage"],["net","Current net billing"]])rows.push([l,d.progress[k]]);
 const hasDiscount=d.lines.some(l=>Number(l.discountAmount)>0),staffing=d.industry==="staffing-agency";return {rows,items:d.industry==="veterinarian"?veterinaryInvoiceItems(d.lines,hasDiscount):d.industry==="commercial-invoice"?commercialInvoiceItems(d.lines,hasDiscount):d.industry==="event-planner"?eventPlannerInvoiceItems(d.lines,hasDiscount):[["Item / charge",...(staffing?["Worker code"]:[]),"Qty","Unit","Unit price","Tax %","Gross",...(hasDiscount?["Line discount"]:[])],...d.lines.map(l=>[d.industry==="property-management"?propertyManagementChargeDescription(l):d.industry==="bookkeeper"?bookkeeperChargeDescription(l):d.industry==="law-firm"?lawFirmChargeDescription(l):d.industry==="computer-repair"?computerRepairChargeDescription(l):d.industry==="pressure-washing-invoice"?pressureWashingChargeDescription(l):d.industry==="interior-design"?interiorDesignChargeDescription(l):l.description,...(staffing?[l.workerCode]:[]),l.quantity,l.unit,l.price,l.taxRate,l.gross,...(hasDiscount?[l.discountAmount]:[])])],totals:[["Subtotal",d.totals.subtotal],...(hasDiscount?[["Line discounts",d.totals.line_discount_total]]:[]),["Discount",d.discount],[d.inclusive?"Tax included":"Tax",d.totals.tax],["Total",d.currency+" "+d.totals.total]],notes:d.notes,notice:d.industry==="veterinarian"?d.notice+" "+veterinaryBillingNotice:d.industry==="commercial-invoice"?d.notice+" "+commercialInvoiceNotice:d.industry==="event-planner"?d.notice+" "+eventPlannerInvoiceNotice:d.industry==="interior-design"?d.notice+" "+interiorDesignBillingNotice:d.notice,...((d.industry==="bookkeeper"||d.industry==="interior-design")&&p.xlsxWrapDescriptions===true?{xlsxWrapDescriptions:true}:{})};
}
export {compileIndustry,industryRows,roofArea,derivedQuantity};

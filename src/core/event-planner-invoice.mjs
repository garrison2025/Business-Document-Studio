import {dueDate} from "./calculations.mjs";

export const eventPlannerInvoiceRoute=Object.freeze({path:"/invoice/event-planner/",kind:"invoice",industry:"event-planner"});
export const eventPlannerInvoiceProfile={
 name:"Event planning",
 fields:[["eventName","Event name or code"],["eventDate","Event date","date"],["billingStage","Billing stage"],["eventVenue","Venue (optional)"]],
 charges:[["planning","Planning fee","job"],["vendor","Vendor reimbursement","item"],["on-site","On-site service","hour"],["change","Agreed change","job"]]
};
const categories={planning:"Planning",vendor:"Vendor cost","on-site":"On-site",change:"Agreed change"};
export const eventPlannerInvoiceHeaders=Object.freeze(["Item / charge","Category","Qty","Unit price","Tax %","Gross"]);
export function validateEventPlannerInvoice(fields){
 if(!fields.eventName)throw Error("Enter the event name or code.");
 if(!fields.eventDate)throw Error("Enter the event date.");
 dueDate({date:fields.eventDate,net_days:0});
 if(!fields.billingStage)throw Error("Enter the billing stage, for example planning milestone or final reconciliation.");
}
export function eventPlannerInvoiceItems(lines,hasDiscount){
 return [[...eventPlannerInvoiceHeaders,...(hasDiscount?["Line discount"]:[])],...lines.map(l=>[
  l.description,categories[l.category],l.quantity,l.price,l.taxRate,l.gross,...(hasDiscount?[l.discountAmount]:[])
 ])];
}
export const eventPlannerInvoiceNotice="This invoices the planner's billed charges. No vendor payment, customer payment collection or quote status change is initiated.";
export function eventPlannerInvoiceExample(){
 return {
  path:eventPlannerInvoiceRoute.path,mode:"items",number:"SAMPLE-EVENT-078",business:"Example Event Planning",customer:"Example Client",
  date:"2026-12-06",target:"2026-12-21",currency:"USD",discount:"0",progressTax:"0",inclusive:false,scope:"",notes:"Fictional reconciliation. Venue and supplier details are examples only.",
  fields:{eventName:"EVT-078",eventDate:"2026-12-20",billingStage:"Planning milestone",eventVenue:"Sample Hall"},
  lines:[
   {category:"planning",description:"Run sheet and vendor coordination",quantity:"1",price:"400.00",taxRate:"0",source:"manual"},
   {category:"vendor",description:"Equipment cost · receipt VEN-078",quantity:"1",price:"100.00",taxRate:"0",source:"manual"}
  ]
 };
}

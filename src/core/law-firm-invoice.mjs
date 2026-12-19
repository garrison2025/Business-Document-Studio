import {dueDate} from "./calculations.mjs";

export const lawFirmRoute=Object.freeze({path:"/invoice/law-firm/",kind:"invoice",industry:"law-firm"});
export const lawFirmProfile={
 name:"Law firm",
 fields:[
  ["matterRef","Matter code"],
  ["start","Service period start (optional)","date"],
  ["end","Service period end (optional)","date"],
  ["approvalRef","Billing approval reference (optional)"]
 ],
 charges:[
  ["billable-time","Billable time","hour"],
  ["earned-flat-fee","Earned flat fee","fee"],
  ["firm-paid-expense","Firm-paid expense","expense"]
 ]
};
export function validateLawFirmBilling(fields,lines){
 const ref=fields.matterRef??"";
 if(!/^[A-Za-z0-9][A-Za-z0-9._-]{0,47}$/.test(ref))throw Error("Enter a short matter code (letters, numbers, dots, hyphens or underscores).");
 if(Boolean(fields.start)!==Boolean(fields.end))throw Error("Enter both service-period dates or leave both blank.");
 if(fields.start){const start=dueDate({date:fields.start,net_days:0}),end=dueDate({date:fields.end,net_days:0});if(end<start)throw Error("Service period end cannot precede its start.");}
 for(const line of lines??[]){
  if(line.category!=="billable-time"&&!/^(?:0*)1(?:\.0{1,6})?$/.test(String(line.quantity)))throw Error("Enter one earned fee or firm-paid expense per charge line.");
 }
}
export function lawFirmChargeDescription(line){
 const label=lawFirmProfile.charges.find(([key])=>key===line.category)?.[1];
 return label&&label!==line.description?label+": "+line.description:line.description;
}
export function lawFirmExample(){
 return {
  path:lawFirmRoute.path,mode:"items",number:"EX-LF-014",business:"Example North Legal",customer:"Example Client",
  currency:"USD",date:"2026-12-04",target:"2026-12-18",discount:"0",inclusive:false,
  fields:{matterRef:"MAT-014",start:"2026-11-16",end:"2026-11-30",approvalRef:"OK-014"},
  scope:"Only the completed work and paid expense below are included.",
  notes:"Fictional example. No funds received or moved.",
  lines:[
   {category:"billable-time",description:"Review completed; 2026-11-19 (entry T-07)",quantity:"2.5",price:"160",taxRate:"0",source:"manual"},
   {category:"firm-paid-expense",description:"Records copy paid by firm; 2026-11-20 (receipt EX-09)",quantity:"1",price:"30",taxRate:"0",source:"manual"}
  ]
 };
}

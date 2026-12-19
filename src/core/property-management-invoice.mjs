import {dueDate} from "./calculations.mjs";

// P72 is an owner-facing services bill, not a rent or client-money ledger.
export const propertyManagementRoute=Object.freeze({
 path:"/invoice/property-management/",kind:"invoice",industry:"property-management"
});
export const propertyManagementProfile={
 name:"Property management",
 fields:[
  ["propertyRef","Property ID or alias"],
  ["start","Billing period start","date"],
  ["end","Billing period end","date"],
  ["approvalRef","Agreement or approval reference (optional)"]
 ],
 charges:[
  ["management","Management fee","period"],
  ["maintenance","Maintenance service","job"],
  ["vendor","Vendor pass-through","expense"],
  ["reimbursement","Expense reimbursement","expense"]
 ]
};
export function propertyManagementChargeDescription(line){
 const label=propertyManagementProfile.charges.find(([id])=>id===line.category)?.[1];
 return label&&label!==line.description?label+": "+line.description:line.description;
}
export function validatePropertyManagementBilling(fields){
 const propertyRef=fields?.propertyRef;
 if(typeof propertyRef!=="string"||!propertyRef.trim()||propertyRef.trim().length>120)throw Error("Enter a property ID or alias (up to 120 characters).");
 const {start,end}=fields;
 if(!start||!end)throw Error("Enter both billing period dates.");
 let first,last;
 try{first=dueDate({date:start,net_days:0});last=dueDate({date:end,net_days:0});}
 catch{throw Error("Enter valid billing period dates.");}
 if(last<first)throw Error("Billing period end cannot precede its start.");
}
export function samplePropertyManagementInvoice(){
 return {
  path:propertyManagementRoute.path,number:"EXAMPLE-PM-017-NOV",business:"Example Harbor Property Services",customer:"Example Property Owner",
  date:"2026-12-05",target:"2026-12-20",currency:"USD",
  fields:{propertyRef:"PM-017",start:"2026-11-01",end:"2026-11-30",approvalRef:"EXAMPLE-OWNER-7"},
  scope:"November owner billing. The management agreement and the two example references reconcile to separate charges.",
  notes:"Fictional example only. No payment or client-money movement is recorded.",
  mode:"items",discount:"0",inclusive:false,
  lines:[
   {category:"management",description:"November monthly management fee (agreement fee schedule)",quantity:"1",price:"300",taxRate:"0",source:"manual"},
   {category:"maintenance",description:"Complete an approved entry-light repair (work order WO-102)",quantity:"1",price:"150",taxRate:"0",source:"manual"},
   {category:"reimbursement",description:"Reimburse a separate approved lockset advance (receipt EX-229)",quantity:"1",price:"40",taxRate:"0",source:"manual"}
  ]
 };
}

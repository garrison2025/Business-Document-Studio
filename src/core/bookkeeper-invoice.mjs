import {dueDate} from "./calculations.mjs";

export const bookkeeperRoute=Object.freeze({path:"/invoice/bookkeeper/",kind:"invoice",industry:"bookkeeper"});
export const bookkeeperProfile={
 name:"Bookkeeping",showChargeCategory:true,xlsxWrapDescriptions:true,
 fields:[
  ["start","Service period start","date"],
  ["end","Service period end","date"],
  ["engagement","Engagement or approval reference (optional)"]
 ],
 charges:[
  ["monthly-package","Monthly bookkeeping package","period"],
  ["catch-up","Catch-up project","job"],
  ["extra-hours","Approved extra hours","hour"]
 ]
};
export function validateBookkeeperBilling(fields){
 const {start,end}=fields||{};
 if(!start||!end)throw Error("Enter both bookkeeping service period dates.");
 let first,last;
 try{first=dueDate({date:start,net_days:0});last=dueDate({date:end,net_days:0});}
 catch{throw Error("Enter valid bookkeeping service period dates.");}
 if(last<first)throw Error("Bookkeeping service period end cannot precede its start.");
}
export function bookkeeperChargeDescription(line){
 const label=bookkeeperProfile.charges.find(([id])=>id===line.category)?.[1];
 return label?label+": "+line.description:line.description;
}
export function sampleBookkeeperInvoice(){
 return {
  path:bookkeeperRoute.path,number:"EXAMPLE-BK-1107",business:"Example Finch Bookkeeping",customer:"Example Marigold Workshop",
  date:"2026-12-03",target:"2026-12-18",currency:"USD",
  fields:{start:"2026-11-01",end:"2026-11-30",engagement:"EXAMPLE-SCOPE-14"},
  scope:"November bookkeeping package. Approved work on older records is billed separately.",
  notes:"Fictional service invoice. It does not establish a rate, verify the underlying records or record a payment.",
  mode:"items",discount:"0",inclusive:false,
  lines:[
   {category:"monthly-package",description:"November bank and card reconciliations and close checklist",quantity:"1",price:"250",taxRate:"0",source:"manual"},
   {category:"extra-hours",description:"September uncategorized transaction backlog (approval BK-A12)",quantity:"3",price:"40",taxRate:"0",source:"manual"}
  ]
 };
}

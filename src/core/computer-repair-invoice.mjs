export const computerRepairRoute=Object.freeze({path:"/invoice/computer-repair/",kind:"invoice",industry:"computer-repair"});
export const computerRepairProfile={
 name:"Computer Repair",
 fields:[
  ["deviceAlias","Device alias (not a serial number)"],
  ["repairRef","Repair order reference (optional)"],
  ["repairSummary","Work completed / result"],
  ["warrantyNote","Agreed warranty wording (optional)"],
  ["warrantyConfirmed","Warranty wording confirmation","repair-warranty-confirmation"]
 ],
 charges:[["diagnostic","Diagnostic fee","job"],["part","Replacement part","unit"],["labor","Repair labor","hour"]]
};
export function validateComputerRepairBilling(fields){
 if(typeof fields.deviceAlias!=="string"||!/^[A-Za-z0-9][A-Za-z0-9 ._-]{0,47}$/.test(fields.deviceAlias))throw Error("Enter a short device alias (up to 48 characters). Do not include private device identifiers.");
 if(!fields.repairSummary)throw Error("Describe the work completed and the observed result.");
 if(!["","confirmed"].includes(fields.warrantyConfirmed))throw Error("Invalid warranty wording confirmation.");
 if(fields.warrantyNote&&!fields.warrantyConfirmed)throw Error("Confirm the agreed warranty wording before export, or leave the wording blank.");
 if(!fields.warrantyNote&&fields.warrantyConfirmed)throw Error("Enter the agreed warranty wording before confirming it.");
}
export function computerRepairChargeDescription(line){
 const label=computerRepairProfile.charges.find(([key])=>key===line.category)?.[1];
 return label?label+": "+line.description:line.description;
}
export function sampleComputerRepairInvoice(){
 return {
  path:computerRepairRoute.path,mode:"items",number:"EX-CR-0195",business:"Example Bench Service",customer:"Example Customer",
  currency:"USD",date:"2026-12-07",target:"2026-12-18",discount:"0",inclusive:false,scope:"",
  fields:{deviceAlias:"NOTEBOOK-B07",repairRef:"RO-014",repairSummary:"Replaced the approved charging harness; charging held steady during the return check.",warrantyNote:"Example shop coverage: fitted harness and fitting labor, 30 days from pickup.",warrantyConfirmed:"confirmed"},
  notes:"Fictional completed work and wording. Not a warranty statement from this site.",
  lines:[
   {category:"diagnostic",description:"Charging symptom check",quantity:"1",price:"40",taxRate:"0",source:"manual"},
   {category:"part",description:"Approved charging harness",quantity:"1",price:"65",taxRate:"0",source:"manual"},
   {category:"labor",description:"Fitting and return verification",quantity:"2",price:"45",taxRate:"0",source:"manual"}
  ]
 };
}

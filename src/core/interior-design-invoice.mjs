export const interiorDesignRoute=Object.freeze({path:"/invoice/interior-design/",kind:"invoice",industry:"interior-design"});

export const interiorDesignProfile=Object.freeze({
 name:"Interior Design",
 xlsxWrapDescriptions:true,
 fields:[
  ["designProject","Design project / reference"],
  ["roomSpace","Room or space billed"],
  ["designPhase","Design phase"],
  ["billingMilestone","Milestone billed / work delivered"],
  ["purchaseEvidence","Purchase evidence reference (when reimbursing)"]
 ],
 charges:[
  ["stage-fee","Design stage fee","phase"],
  ["purchase-reimbursement","Studio-paid purchase reimbursement","expense"],
  ["design-hours","Additional design hours","hour"],
  ["procurement-service","Agreed procurement service fee","service"]
 ]
});

export function validateInteriorDesignBilling(fields,lines){
 for(const [key,problem] of [
  ["designProject","Enter the design project or reference."],
  ["roomSpace","Enter the room or space billed."],
  ["designPhase","Enter the design phase billed."],
  ["billingMilestone","Describe the milestone billed or work actually delivered."]
 ])if(!fields[key])throw Error(problem);
 if(lines.some(l=>l.category==="purchase-reimbursement")&&!fields.purchaseEvidence)
  throw Error("Enter a receipt or purchase-log reference for a studio-paid reimbursement. Do not enter bank or card details.");
}

export function interiorDesignChargeDescription(line){
 const label=interiorDesignProfile.charges.find(([key])=>key===line.category)?.[1];
 return label?label+": "+line.description:line.description;
}

export const interiorDesignBillingNotice="A studio-paid purchase reimbursement is a charge to review, not money received. This document does not place orders or move money.";

export function sampleInteriorDesignInvoice(){
 return {
  path:interiorDesignRoute.path,mode:"items",number:"EX-ID-0800",business:"Example Orchard Room Studio",customer:"Example Project Client",
  currency:"USD",date:"2026-12-17",target:"2026-12-31",discount:"0",inclusive:false,progressTax:"0",scope:"",
  fields:{designProject:"ORCHARD-04",roomSpace:"Reading room",designPhase:"Concept design",billingMilestone:"Scheme B lighting and layout presented on December 16",purchaseEvidence:"Example receipt LOG-17"},
  notes:"Fictional example. Additional visit time was agreed separately. The example supplier cost is not a client payment.",
  lines:[
   {category:"stage-fee",description:"Scheme B lighting and layout meeting",quantity:"1",price:"500",taxRate:"0",source:"manual"},
   {category:"purchase-reimbursement",description:"Studio-paid finish sample boards",quantity:"1",price:"120",taxRate:"0",source:"manual"},
   {category:"design-hours",description:"Additional onsite light check",quantity:"2",price:"90",taxRate:"0",source:"manual"}
  ]
 };
}

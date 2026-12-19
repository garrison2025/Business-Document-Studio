export const staffingRoute=Object.freeze({path:"/invoice/staffing-agency/",kind:"invoice",industry:"staffing-agency"});
export const staffingProfile=Object.freeze({
 name:"Staffing agency",
 fields:[
  ["assignment","Assignment or placement reference"],
  ["start","Billing period start","date"],
  ["end","Billing period end","date"],
  ["purchaseOrder","Client purchase order (optional)"],
  ["approval","Timesheet or fee approval reference (optional)"]
 ],
 charges:[
  ["approved-hours","Approved hours","hour"],
  ["agreed-premium-hours","Approved premium hours","hour"],
  ["agency-service-fee","Agreed agency service fee","fee"],
  ["placement-fee","Agreed placement fee","placement"]
 ]
});

export function checkStaffingFields(fields){
 if(!fields.assignment)throw Error("Enter the assignment or placement reference.");
 if(!fields.start||!fields.end)throw Error("Enter both billing period dates.");
}

export const isStaffingFee=category=>["agency-service-fee","placement-fee"].includes(category);

export function staffingWorkerCode(category,code=""){
 if(isStaffingFee(category)){
  if(code)throw Error("Do not include a worker code on a fixed fee.");
  return "";
 }
 if(typeof code!=="string"||!/^([A-Za-z0-9][A-Za-z0-9_-]{0,31})$/.test(code))throw Error("Enter a worker code (letters, numbers, hyphen or underscore).");
 return code;
}

export function checkStaffingLines(lines){
 if(lines.some(l=>isStaffingFee(l.category)&&!/^0*1(?:\.0{1,6})?$/.test(l.quantity)))throw Error("Use quantity 1 for each agreed fixed fee. Enter fees separately.");
}

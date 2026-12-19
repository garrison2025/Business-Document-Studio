export const pressureWashingInvoiceRoute=Object.freeze({path:"/invoice/pressure-washing/",kind:"invoice",industry:"pressure-washing-invoice"});
export const pressureWashingInvoiceProfile={
 name:"Pressure Washing",
 fields:[
  ["surface","Finished surface or zone"],
  ["completedArea","Completed billable area (sq ft)","number"],
  ["completedOn","Service completion date","date"],
  ["approvalRef","Approved work order or estimate reference (optional)"],
  ["excludedZone","Area not billed (optional)"]
 ],
 charges:[["washed-area","Completed surface cleaning","sq ft"],["equipment","Agreed equipment fee","job"],["supplies","Agreed cleaning supplies","job"]],
 sources:{"washed-area":"completedArea"}
};
function areaUnits(value){
 const parts=typeof value==="string"&&/^(\d{1,9})(?:\.(\d{1,6}))?$/.exec(value);
 if(!parts)throw Error("Enter a valid completed square-foot area.");
 return BigInt(parts[1])*1000000n+BigInt((parts[2]||"").padEnd(6,"0"));
}
export function validatePressureWashingInvoice(fields,issueDate,lines){
 if(!fields.surface)throw Error("Name the finished surface or zone.");
 if(!fields.completedOn)throw Error("Enter the service completion date.");
 if(fields.completedOn>issueDate)throw Error("Completion cannot be after the invoice date.");
 const finished=areaUnits(fields.completedArea);
 if(finished<=0n)throw Error("Completed billable area must be greater than zero.");
 const washing=lines.filter(line=>line.category==="washed-area");
 if(!washing.length)throw Error("Add a completed surface cleaning line.");
 const total=washing.reduce((sum,line)=>sum+areaUnits(line.quantity),0n);
 if(total!==finished)throw Error("The cleaning lines must add up to the completed billable area in square feet.");
 if(lines.some(line=>line.category!=="washed-area"&&areaUnits(line.quantity)!==1000000n))
  throw Error("Enter each separately agreed equipment or supplies fee as one job charge.");
}
export function pressureWashingChargeDescription(line){
 const match=pressureWashingInvoiceProfile.charges.find(([key])=>key===line.category);
 return match?match[1]+": "+line.description:line.description;
}
export function samplePressureWashingInvoice(){
 return {
  path:pressureWashingInvoiceRoute.path,mode:"items",number:"EX-PW-0200",business:"Example Bay Wash",customer:"Example Client",
  currency:"USD",date:"2026-12-07",target:"2026-12-21",discount:"0",inclusive:false,scope:"",
  fields:{surface:"Front concrete bay",completedArea:"500",completedOn:"2026-12-06",approvalRef:"EST-W18",excludedZone:"Side walkway not serviced"},
  notes:"Fictional closeout. The estimate reference does not create a second bill.",
  lines:[
   {category:"washed-area",description:"Front concrete bay",quantity:"500",price:"0.30",taxRate:"0",source:"profile"},
   {category:"equipment",description:"Agreed setup fee",quantity:"1",price:"50",taxRate:"0",source:"manual"}
  ]
 };
}

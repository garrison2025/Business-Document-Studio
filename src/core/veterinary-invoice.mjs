import {dueDate} from "./calculations.mjs";

// Billing metadata only; no clinical data, recommendations, claim logic or payment collection.
export const veterinaryInvoiceRoute=Object.freeze({path:"/invoice/veterinarian/",kind:"invoice",industry:"veterinarian"});
export const veterinaryInvoiceProfile={
 name:"Veterinary",
 fields:[
  ["petRef","Pet code"],
  ["visitDate","Visit or checkout date","date"],
  ["visitRef","Clinic visit reference (optional)"]
 ],
 charges:[["service","Completed clinic service","service"],["product","Product supplied","item"]]
};
export const veterinaryHeaders=Object.freeze(["Item / charge","Category","Qty","Unit price","Tax %","Gross"]);
export function validateVeterinaryInvoice(fields,issueDate){
 const ref=fields.petRef??"";
 if(!/^[A-Za-z0-9][A-Za-z0-9_-]{0,39}$/.test(ref))throw Error("Enter a short pet code using letters, numbers, hyphens or underscores.");
 if(!fields.visitDate)throw Error("Enter the visit or checkout date.");
 const visit=dueDate({date:fields.visitDate,net_days:0});
 if(visit>issueDate)throw Error("Visit or checkout date cannot follow the invoice issue date.");
}
export function veterinaryInvoiceItems(lines,hasDiscount){
 return [[...veterinaryHeaders,...(hasDiscount?["Line discount"]:[])],...lines.map(l=>[
  l.description,l.category==="service"?"Service":"Product",l.quantity,l.price,l.taxRate,l.gross,...(hasDiscount?[l.discountAmount]:[])
 ])];
}
export const veterinaryBillingNotice="Clinic billing only. Not a prescription, medical record, insurance form, or coverage decision.";
export function veterinaryInvoiceExample(){
 return {
  path:veterinaryInvoiceRoute.path,mode:"items",number:"EX-VET-016",business:"Example Clinic",customer:"Example Pet Account",
  date:"2026-12-06",target:"2026-12-16",currency:"USD",discount:"0",inclusive:false,scope:"",
  fields:{petRef:"PET-016",visitDate:"2026-12-05",visitRef:"EX-VISIT-16"},
  notes:"Fictional checkout. No payment is recorded in the example.",
  lines:[
   {category:"service",description:"Completed clinic visit service",quantity:"1",price:"80.00",taxRate:"0",source:"manual"},
   {category:"product",description:"Take-home grooming brushes",quantity:"2",price:"30.00",taxRate:"0",source:"manual"}
  ]
 };
}

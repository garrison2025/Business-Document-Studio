// The operator supplies commercial/customer details. None is a classification or filing decision.
export const commercialInvoiceRoute=Object.freeze({path:"/invoice/commercial-invoice/",kind:"invoice",industry:"commercial-invoice"});
export const commercialInvoiceProfile={
 name:"Commercial",
 fields:[
  ["shipmentRef","Shipment or order reference (optional)"],
  ["destination","Ship-to location (optional)"],
  ["incoterms","Agreed Incoterms text"],
  ["packageCount","Number of packages (optional)","decimal"],
  ["netKg","Total net weight (kg, optional)","decimal"],
  ["grossKg","Total gross weight (kg, optional)","decimal"]
 ],
 charges:[["goods","Goods","unit"],["freight","Freight charge","charge"]]
};
export const commercialGoodsFields=Object.freeze([
 ["origin","Country of origin (as supplied)",90],["hsCode","HS or tariff code (as supplied)",32]
]);
export const commercialInvoiceHeaders=Object.freeze(["Item / charge","Country of origin","HS code","Qty","Unit price","Gross","Tax %"]);
const invalidControls=/[\u0000-\u001f\u007f-\u009f]/;
export function commercialInvoiceText(input,max,label){
 if(input===undefined||input==="")return "";
 if(typeof input!=="string"||input.length>max||invalidControls.test(input))throw Error("Enter "+label+" as one line of text (up to "+max+" characters).");
 return input.trim()?input:"";
}
export function commercialGoodsDetails(line){
 const inputs=Object.fromEntries(commercialGoodsFields.map(([key,label,max])=>[key,commercialInvoiceText(line[key],max,label)]));
 if(line.category==="freight"){
  if(inputs.origin||inputs.hsCode)throw Error("Country of origin and HS code belong to goods lines, not freight.");
  return {};
 }
 return inputs;
}
function kg(s){
 if(!/^\d{1,9}(?:\.\d{1,6})?$/.test(s))throw Error("Enter nonnegative weights in kilograms, up to six decimal places.");
 const [whole,part=""]=s.split(".");return BigInt(whole)*1000000n+BigInt(part.padEnd(6,"0"));
}
export function validateCommercialInvoice(fields,lines){
 if(!lines.some(l=>l.category==="goods"))throw Error("Add at least one goods line to the commercial invoice.");
 for(const l of lines)if(l.category==="freight"&&!/^(?:0*)1(?:\.0{1,6})?$/.test(l.quantity))throw Error("Enter each agreed freight amount as one charge.");
 if(fields.packageCount&&!/^[1-9]\d{0,8}$/.test(fields.packageCount))throw Error("Enter a positive whole number of packages.");
 if(Boolean(fields.netKg)!==Boolean(fields.grossKg))throw Error("Enter both net and gross weights or leave both blank.");
 if(fields.netKg&&kg(fields.grossKg)<kg(fields.netKg))throw Error("Gross weight cannot be below net weight.");
}
export function commercialInvoiceItems(lines,hasDiscount){
 return [[...commercialInvoiceHeaders,...(hasDiscount?["Line discount"]:[])],...lines.map(l=>[
  l.category==="freight"&&!/^freight\b/i.test(l.description)?"Freight: "+l.description:l.description,
  l.origin??"",l.hsCode??"",l.quantity,l.price,l.gross,l.taxRate,...(hasDiscount?[l.discountAmount]:[])
 ])];
}
export const commercialInvoiceNotice="Goods quantities are in the seller's stated units; freight is separate. Shipment details are entered by the operator. No customs filing, code or origin verification, or duties calculation.";
export function commercialInvoiceExample(){
 return {
  path:commercialInvoiceRoute.path,mode:"items",number:"EX-CI-025",business:"Example Export Supplies",customer:"Example Import Supplies",
  currency:"USD",date:"2026-12-05",target:"2026-12-18",discount:"0",inclusive:false,scope:"",
  fields:{shipmentRef:"EX-PACK-25",destination:"Example receiving dock",incoterms:"FCA Example Hub, Incoterms 2020",packageCount:"2",netKg:"8.50",grossKg:"10.00"},
  notes:"Demonstration only. The values and classification entry are fictional and must not be used for shipping.",
  lines:[
   {category:"goods",description:"Packing trays, 10 individual units",origin:"Example Origin",hsCode:"0000.00",quantity:"10",price:"20.00",taxRate:"0",source:"manual"},
   {category:"freight",description:"Agreed shipment freight",quantity:"1",price:"25.00",taxRate:"0",source:"manual"}
  ]
 };
}

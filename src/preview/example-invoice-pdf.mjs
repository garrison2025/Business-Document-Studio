import {invoice} from "../core/calculations.mjs";
import {makePdf} from "./pdf.mjs";
// Immutable fictional public sample. Never accepts user data or bypasses the editor export gate.
export function makeExampleInvoicePdf(paper="letter"){
 const d={kind:"invoice",number:"FICTIONAL-EXAMPLE-NOT-FOR-ISSUE",business:"Fictional Example Studio",customer:"Fictional Example Client",issueDate:"2026-12-01",dueDate:"2026-12-31",currency:"USD",discount:"5",shipping:"0",shippingRate:"0",inclusive:false,notes:"FICTIONAL EXAMPLE - NOT A REAL INVOICE. No goods, services, payment or obligation recorded. For illustration only.",lines:[{description:"Illustrative service",quantity:"2",price:"50",taxRate:"10"},{description:"Illustrative materials",quantity:"1",price:"25",taxRate:"0"}]};
 const s=invoice({lines:d.lines,discount:d.discount,shipping:d.shipping,shipping_rate:d.shippingRate,inclusive:d.inclusive,dp:2,details:true});
 return {document:d,snapshot:s,bytes:makePdf(d,s,{paper})};
}

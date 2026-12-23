import {cleanDocument} from "./documents.mjs";
import {invoice,dueDate} from "./calculations.mjs";
import {documentLanguage} from "./document-language.mjs";
export function newSpanishInvoice(date){
 return {kind:"invoice",currency:"USD",style:"classic",language:"es-US",business:"",customer:"",number:"",issueDate:date,dueDate:dueDate({date,net_days:30}),discount:"0",shipping:"0",shippingRate:"0",notes:"",inclusive:false,example:false,lines:[{description:"",quantity:"1",price:"0",taxRate:"0"}]};
}
export function spanishInvoiceExample(){
 return {...newSpanishInvoice("2026-12-20"),business:"Taller Ejemplo (ficticio)",customer:"Cliente de demostración",number:"DEMO-ES-081",notes:"EJEMPLO FICTICIO — NO EMITIR. No es un cobro ni una tasa de impuesto recomendada.",lines:[{description:"Revisión y ajuste",quantity:"3",price:"19.99",taxRate:"8.25"}]};
}
export function invoiceSnapshot(input){
 const d=cleanDocument(input);if(d.kind!=="invoice")throw Error("Invalid invoice");
 const dp=d.currency==="JPY"?0:d.currency==="KWD"?3:2;
 return invoice({lines:d.lines,discount:d.discount,shipping:d.shipping,shipping_rate:d.shippingRate,inclusive:d.inclusive,dp,details:true});
}
export function changeInvoiceLanguage(input,language){
 if(!["es-US","en-US"].includes(language))throw Error("Invalid document language");
 const d=cleanDocument(input); if(d.kind!=="invoice")throw Error("Invalid invoice");return {...d,language};
}
export function localInvoiceRecord(record){
 return record?.kind==="invoice"&&record.status==="draft"&&!record.industryInput&&!record.workOrderId&&!record.advancePayment&&!record.priorProgressId&&!record.document?.allocationMode&&!record.sourceId&&!record.quoteId&&!record.depositApplication;
}

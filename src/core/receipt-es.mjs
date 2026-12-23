import {compileSettlement} from "./settlements.mjs";
import {receiptFor} from "./tracker.mjs";

export function manualReceipt(input,asOf){
 const r=compileSettlement({...input,kind:"receipt",currency:"USD",notes:""},asOf);
 return {id:r.number,business:r.from,customer:r.to,paymentDate:r.date,receivedAmount:r.amount,method:r.method,reference:r.reference,purpose:r.purpose,currency:r.currency};
}
export function paymentLabel(value,currency){
 // receiptFor already validated currency precision. Preserve the ledger string.
 const [whole,fraction=""]=value.split(".");
 const dp=currency==="JPY"?0:currency==="KWD"?3:2;
 return BigInt(whole).toString()+(dp?"."+fraction.padEnd(dp,"0"):"");
}
export function trackedReceipt(record,id,asOf){
 const r=receiptFor(record,id,asOf);
 return {...r,asOf,receivedAmount:paymentLabel(r.receivedAmount,r.currency)};
}
export function receiptDocument(r,language="es-US"){
 if(!["en-US","es-US"].includes(language))throw Error("Unsupported receipt language");
 const es=language==="es-US",pick=(a,b)=>es?a:b;
 const rows=[["",pick("RECIBO DE PAGO","PAYMENT RECEIPT")],[pick("Número de recibo","Receipt number"),r.id],
 [pick("Recibido por","Received by"),r.business],[pick("Recibido de","Received from"),r.customer],
 [pick("Fecha de pago","Payment date"),r.paymentDate],[pick("Importe recibido","Amount received"),r.currency+" "+r.receivedAmount],
 [pick("Método de pago","Payment method"),r.method||"—"]];
 if(r.reference)rows.push([pick("Referencia","Reference"),r.reference]);
 if(r.purpose)rows.push([pick("Concepto","Purpose"),r.purpose]);
 if(r.invoiceNumber)rows.push([pick("Factura","Invoice"),r.invoiceNumber],[pick("Reembolsos hasta el ","Refunds through ")+r.asOf,r.currency+" "+r.refundedAmount]);
 return {language,rows,items:[],totals:[],notes:"",notice:pick("Este recibo acredita el pago indicado. No confirma la liquidación de toda la factura.","This receipt acknowledges the specified payment. It does not establish that the invoice is paid in full.")};
}

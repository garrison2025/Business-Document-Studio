// Read-only projection of an existing BDS payment; no new invoice, event, or amount.
import {receiptFor} from '../../src/core/tracker.mjs';
import {choose,locale,labels,title} from './receipt.mjs';
export const known=id=>typeof id==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(id);
const fail=code=>{throw Error(code);};
export function selectPayment(record,paymentId,asOf){
 if(!record)fail('MISSING_LINK');
 if(record.status!=='issued'||record.voidInfo)fail('VOID_LINK');
 if(!known(record.id)||!known(paymentId)||!Number.isSafeInteger(record.revision)||!Array.isArray(record.events))fail('STALE_LINK');
 if(!record.events.some(x=>x.id===paymentId&&x.kind==='payment'&&x.confirmed===true))fail('MISSING_LINK');
 if(record.events.some(x=>x.kind==='refund'&&x.reversesId===paymentId))fail('REVERSED_LINK');
 let p;try{p=receiptFor(record,paymentId,asOf)}catch{fail('STALE_LINK');}
 return Object.freeze({invoiceId:p.invoiceId,paymentId:p.paymentId,invoiceRevision:record.revision,receiptId:p.id,invoiceNumber:p.invoiceNumber,from:p.business,to:p.customer,currency:p.currency,amount:p.receivedAmount,date:p.paymentDate,method:p.method,reference:p.reference});
}
export const snapshot=x=>JSON.stringify(x);
export function linkedView(p,l){
 const label=(es,en)=>choose(l,[en,es]),time=new Intl.DateTimeFormat(locale(l),{timeZone:'UTC',year:'numeric',month:'long',day:'numeric'}).format(new Date(p.date+'T00:00:00Z')),money=new Intl.NumberFormat(locale(l),{style:'currency',currency:p.currency,currencyDisplay:p.currency==='USD'?'symbol':'code'}).format(Number(p.amount));
 return {rows:[['Document',title(l)],[label('Origen','Source'),label('Pago confirmado en el registro local','Confirmed payment in the local tracker')],[label('Identificador del recibo','Receipt identifier'),p.receiptId],[label('Factura relacionada','Related invoice'),p.invoiceNumber],[choose(l,labels.from),p.from],[choose(l,labels.to),p.to],[choose(l,labels.date),time],[choose(l,labels.currency),p.currency],[choose(l,labels.amount),money],[choose(l,labels.method),p.method],[choose(l,labels.reference),p.reference]],items:[],totals:[],notes:'',amount:p.amount,currency:p.currency,notice:label('Reproduce un pago ya registrado. No vuelve a registrar ni enviar dinero. No es una confirmación bancaria.','Reflects one existing payment. Does not record or send money. Not bank verification.')};
}

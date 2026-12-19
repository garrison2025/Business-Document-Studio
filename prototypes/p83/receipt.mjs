import {compileSettlement} from '../../src/core/settlements.mjs';
export const locale=l=>l==='es-US'?'es-US':'en-US';
export const labels={number:['Receipt number','Número de recibo'],from:['Received by','Recibido por'],to:['Received from','Recibido de'],date:['Payment date','Fecha de pago'],currency:['Currency','Moneda'],amount:['Amount received','Importe recibido'],reference:['Payment reference','Referencia del pago'],method:['Payment method','Forma de pago'],purpose:['Payment for','Concepto'],notes:['Notes','Notas']};
const types={card:['Card','Tarjeta'],cash:['Cash','Efectivo'],ach:['Transfer','Transferencia'],check:['Check','Cheque'],other:['Other','Otro']};
export const choose=(l,pair)=>pair[locale(l)==='es-US'?1:0];
const fail=code=>{throw Error(code)};
export function day(){const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')}
export function blank(){return {number:'',from:'',to:'',date:day(),currency:'USD',amount:'',reference:'',method:'card',purpose:'',notes:'',confirmed:false,fictional:false}}
export const fixture={...blank(),number:'R-ES-083',from:'Edición y Diseño, LLC',to:'Paola Núñez',date:'2026-12-19',amount:'125.00',reference:'REF-R83-TRAINING',method:'card',purpose:'Anticipo por la edición de imágenes',notes:'¿Revisión? ¡Sí! Atención bilingüe.',confirmed:false,fictional:true};
export function check(raw,asOf=day()){
 if(!raw||Array.isArray(raw)||typeof raw!=='object'||Object.keys(raw).length!==12||![...Object.keys(labels),'confirmed','fictional'].every(k=>Object.hasOwn(raw,k))||typeof raw.fictional!=='boolean'||!Object.hasOwn(types,raw.method))fail('FIELDS');
 if(!raw.confirmed||raw.confirmed!==true)fail('CONFIRM');
 if(!/^\d{4}-\d{2}-\d{2}$/.test(raw.date)||!Date.parse(raw.date)&&raw.date!=='1970-01-01'||raw.date>asOf)fail('DATE');
 if(typeof raw.amount!=='string'||!/^\d+(?:\.\d+)?$/.test(raw.amount)||!/[1-9]/.test(raw.amount))fail('AMOUNT');
 for(const k of Object.keys(labels))if(typeof raw[k]!=='string'||/[\u0000-\u0008\u000b-\u001f\u007f]/.test(raw[k])||(k!=='notes'&&/[\n]/.test(raw[k])))fail('FIELDS');
 let r;try{r=compileSettlement({...raw,kind:'receipt'},asOf)}catch{fail('FIELDS');}
 return Object.fromEntries(Object.keys(blank()).map(k=>[k,k==='confirmed'?true:k==='fictional'?raw.fictional:r[k]]));
}
export const title=l=>choose(l,['PAYMENT RECEIPT','RECIBO DE PAGO']);
export function receiptView(doc,l,asOf){const a=check(doc,asOf),date=new Intl.DateTimeFormat(locale(l),{timeZone:'UTC',year:'numeric',month:'long',day:'numeric'}).format(new Date(a.date+'T00:00:00Z')),money=new Intl.NumberFormat(locale(l),{style:'currency',currency:a.currency,currencyDisplay:a.currency==='USD'?'symbol':'code'}).format(Number(a.amount));
 const rows=[['Document',title(l)],...Object.entries(labels).filter(([k])=>k!=='notes').map(([k,v])=>[choose(l,v),k==='amount'?money:k==='date'?date:k==='method'?choose(l,types[a.method]):a[k]])];
 if(a.fictional)rows.splice(1,0,[choose(l,['Sample','Ejemplo']),choose(l,['Fictional practice only','Datos ficticios para practicar'])]);
 return {rows,items:[],totals:[],amount:a.amount,currency:a.currency,notes:a.notes,notice:choose(l,['User-confirmed receipt only. Does not process a payment, change a balance, or verify a bank transaction.','Constancia confirmada por el usuario. No procesa pagos, modifica saldos ni verifica transacciones bancarias.'])};}

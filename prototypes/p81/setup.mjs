import {locale} from './runtime/p81-locale.mjs';
const KEY='bds:presentation:invoice-file-language:1';
export function readSetting(kv,id,whenMissing='en-US'){if(!id)return locale(whenMissing);try{const v=kv.getItem(KEY+':'+id);return v===null?locale(whenMissing):locale(v)}catch{return locale(whenMissing)}}
export function writeSetting(kv,id,l){if(!id||!['en-US','es-US'].includes(l))return false;try{kv.setItem(KEY+':'+id,l);return true;}catch{return false}}
export const fixture={kind:'invoice',currency:'USD',style:'classic',business:'Edición y Diseño, LLC',customer:'Paola Núñez',number:'F-ES-081',issueDate:'2026-12-19',dueDate:'2027-01-18',discount:'0',shipping:'0',shippingRate:'0',notes:'¿Revisión? Línea de atención. Ejemplo ficticio.',inclusive:false,example:false,lines:[{description:'Edición de imágenes',quantity:'3',price:'19.99',taxRate:'8.25'}]};
export const emptyLine=()=>({description:'',quantity:'1',price:'0',taxRate:'0'});
export const empty=()=>({...fixture,business:'',customer:'',number:'',notes:'',issueDate:new Date().toISOString().slice(0,10),dueDate:new Date().toISOString().slice(0,10),lines:[emptyLine()]});

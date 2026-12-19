// The shared tracker DB is only opened at its existing version; opening on an
// empty origin aborts the initial upgrade rather than creating a tracker.
import {selectPayment,snapshot,known} from './link-core.mjs';
import {day,locale} from './receipt.mjs';
const liveKey='bds-private-tracker',prefs='bds:p83-linked-bookmarks:1';
const err=code=>{throw Error(code);};
async function connected(){
 if(!['localhost','127.0.0.1','[::1]'].includes(location.hostname))err('LOCAL_ONLY');
 return new Promise((resolve,reject)=>{const r=indexedDB.open(liveKey);r.onupgradeneeded=e=>{e.target.transaction.abort();reject(Error('NO_TRACKER'));};r.onerror=()=>reject(r.error);r.onblocked=()=>reject(Error('NO_TRACKER'));r.onsuccess=()=>{if(r.result.version!==4||!r.result.objectStoreNames.contains('invoices')){r.result.close();reject(Error('NO_TRACKER'));}else resolve(r.result);};});
}
async function readOnly(read,apply){
 const db=await connected();try{return await new Promise((resolve,reject)=>{const t=db.transaction('invoices','readonly'),s=t.objectStore('invoices');let output,failure;
 const r=read(s);r.onsuccess=()=>{try{output=apply(r.result);}catch(e){failure=e;}};
 t.oncomplete=()=>failure?reject(failure):resolve(output);t.onabort=()=>reject(t.error||Error('STALE_LINK'));});}finally{db.close();}
}
export async function choices(){
 return readOnly(s=>s.getAll(),records=>records.filter(r=>r&&r.status==='issued'&&!r.voidInfo&&known(r.id)&&Array.isArray(r.events)).flatMap(r=>{
 const payments=r.events.flatMap(e=>{try{return [selectPayment(r,e.id,day())]}catch{return [];}});
 return payments.length?[{id:r.id,number:r.number,from:r.business,payments}]:[];
 }));
}
export async function confirmSelection(identity,expectedView,operation=x=>x){
 if(!identity||!known(identity.invoiceId)||!known(identity.paymentId))err('MISSING_LINK');
 // Every action uses a new readonly transaction; no cached listing is authority.
 return readOnly(s=>s.get(identity.invoiceId),r=>{const current=selectPayment(r,identity.paymentId,day());
  if(expectedView!==undefined&&snapshot(current)!==expectedView)err('STALE_LINK');
  return operation(current);
 });
}
async function sha(s){const bytes=new TextEncoder().encode(s);return [...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(v=>v.toString(16).padStart(2,'0')).join('');}
export const key=v=>JSON.stringify([v.invoiceId,v.paymentId]);
export function readBookmarks(){
 try{const all=JSON.parse(localStorage.getItem(prefs)||'[]');if(Array.isArray(all))return all.filter(x=>x&&known(x.invoiceId)&&known(x.paymentId)&&/^[0-9a-f]{64}$/.test(x.fingerprint)&&locale(x.output)===x.output);}catch{}return [];
}
export async function saveBookmark(view,output){
 const before=snapshot(view),fingerprint=await sha(before);
 // Write only the tiny local display preference. No receipt amount or payer details are copied.
 return confirmSelection(view,before,now=>{const r={invoiceId:now.invoiceId,paymentId:now.paymentId,fingerprint,output:locale(output)},all=readBookmarks(),n=all.findIndex(x=>key(x)===key(r));
  if(n>=0&&JSON.stringify(all[n])===JSON.stringify(r))return r;
  if(n>=0)all[n]=r;else if(all.length<250)all.push(r);else err('BOOKMARK_LIMIT');
  localStorage.setItem(prefs,JSON.stringify(all));return r;
 });
}
export async function reopenBookmark(r){
 const a=await confirmSelection(r),raw=snapshot(a);if(await sha(raw)!==r.fingerprint)err('STALE_LINK');
 return confirmSelection(r,raw);
}

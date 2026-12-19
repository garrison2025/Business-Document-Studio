// Separate receipt archive v1. Never opens the invoice or financial workspace.
import {check,day,locale} from './receipt.mjs';
import {requireReceiptES} from './route.mjs';
export const cap=12*1024*1024;
const name='bds-standalone-receipts-v1',store='receipts',format='bds-p83-receipt-trial-1';
const strict=(a,keys)=>a&&typeof a==='object'&&!Array.isArray(a)&&Object.keys(a).length===keys.length&&keys.every(k=>Object.hasOwn(a,k));
const bad=m=>{throw Error(m)};
const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const canonicalKey=d=>JSON.stringify([d.from.normalize('NFKC').trim().toLowerCase(),d.number.normalize('NFKC').trim().toLowerCase()]);
const validLoc=l=>l==='en-US'||l==='es-US';
function checkedRecord(r,asOf){
 if(!strict(r,['id','key','revisions'])||typeof r.id!=='string'||!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(r.id)||!Array.isArray(r.revisions)||!r.revisions.length||r.revisions.length>100)bad('FORMAT');
 const revisions=r.revisions.map((rev,i)=>{if(!strict(rev,['revision','output','doc'])||rev.revision!==i+1||!validLoc(rev.output))bad('FORMAT');let doc;try{doc=check(rev.doc,asOf)}catch{bad('FORMAT')}if(canonicalKey(doc)!==r.key)bad('IDENTITY');return {revision:i+1,output:rev.output,doc};});
 return {id:r.id,key:r.key,revisions};
}
export function encode(records,asOf=day()){
 if(!Array.isArray(records)||records.length>1500)bad('LIMIT');const packed={format,version:1,records:records.map(r=>checkedRecord(r,asOf))};
 if(new Set(packed.records.map(r=>r.id)).size!==records.length||new Set(packed.records.map(r=>r.key)).size!==records.length)bad('DUPLICATE');
 const t=JSON.stringify(packed);if(new TextEncoder().encode(t).byteLength>cap)bad('LIMIT');return t;
}
export function decode(text,asOf=day()){
 if(typeof text!=='string'||text.length>cap||new TextEncoder().encode(text).byteLength>cap)bad('LIMIT');
 let input;try{input=JSON.parse(text)}catch{bad('FORMAT');}if(!strict(input,['format','version','records'])||input.format!==format||input.version!==1)bad('FORMAT');
 return JSON.parse(encode(input.records,asOf)).records;
}
async function connect(create=false){
 requireReceiptES();
 return new Promise((yes,no)=>{
  let absent=false;
  const request=indexedDB.open(name,1);
  request.onupgradeneeded=e=>{
   if(!create||e.oldVersion!==0){absent=!create&&e.oldVersion===0;request.transaction.abort();return;}
   request.result.createObjectStore(store,{keyPath:'id'}).createIndex('numberIssuer','key',{unique:true});
  };
  request.onerror=()=>absent?yes(null):no(request.error);
  request.onblocked=()=>no(Error('BLOCKED'));
  request.onsuccess=()=>{const db=request.result;if(!db.objectStoreNames.contains(store)){db.close();no(Error('FORMAT'));return;}db.onversionchange=()=>db.close();yes(db);};
 });
}
async function transact(mode,work,missing=()=>bad('MISSING'),create=false){const db=await connect(create);if(!db)return missing();try{return await new Promise((yes,no)=>{const tx=db.transaction(store,mode),s=tx.objectStore(store);let result,reason;const fail=e=>{reason=e;try{tx.abort()}catch{no(e)}};const track=(r,f)=>{r.onsuccess=()=>{try{f(r.result)}catch(e){fail(e)}};r.onerror=()=>fail(r.error);};const done=r=>{result=r};tx.oncomplete=()=>yes(result);tx.onabort=()=>no(reason||tx.error||Error('STORAGE'));try{work(s,track,done)}catch(e){fail(e)}});}finally{db.close();}}
export function list(){return transact('readonly',(s,q,done)=>q(s.getAll(),done),()=>[]);}
export function read(id){return transact('readonly',(s,q,done)=>q(s.get(id),r=>{if(!r)bad('MISSING');done(checkedRecord(r,day()));}));}
export function save(raw,output,active=null){const asOf=day(),doc=check(raw,asOf),key=canonicalKey(doc);if(!validLoc(output))bad('FORMAT');return transact('readwrite',(s,q,done)=>q(s.getAll(),all=>{
 const match=all.find(r=>r.key===key),prior=active?all.find(r=>r.id===active.id):null;
 if(active&&(!prior||active.revision!==prior.revisions.length))bad('STALE');
 if(prior&&prior.key!==key)bad('IDENTITY');
 const r=prior||match,latest=r?.revisions.at(-1);
 const info=r=>({id:r.id,revision:r.revisions.length});
 if(latest&&eq(latest.doc,doc)&&latest.output===output){done(info(r));return;}
 if(match&&!active)bad('DUPLICATE');
 const next={id:r?.id??crypto.randomUUID(),key,revisions:[...(r?.revisions||[]),{revision:(r?.revisions.length||0)+1,output,doc}]};
 encode([...all.filter(x=>x.id!==next.id),next],asOf);q(r?s.put(next):s.add(next),()=>done(info(next)));
}),undefined,!active);}
export const backup=async()=>encode(await list());
export async function restore(text){const incoming=decode(text);if(!incoming.length)return {added:0,unchanged:0};return transact('readwrite',(s,q,done)=>q(s.getAll(),all=>{const additions=[];for(const r of incoming){const match=all.find(x=>x.id===r.id||x.key===r.key);if(match&&!eq(r,match))bad('DUPLICATE');if(!match)additions.push(r);}encode([...all,...additions]);for(const r of additions)q(s.add(r),()=>{});done({added:additions.length,unchanged:incoming.length-additions.length});}),undefined,true);}

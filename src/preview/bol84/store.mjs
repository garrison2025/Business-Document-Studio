// Independent version-1 shipment library. Never opens or migrates the BDS financial workspace.
import {fresh,line,metadata,packages,freightTerms} from './model.mjs';
export const DB='bds-transport-bol-v1', LIMIT=12*1024*1024;
const shape=(o,ks)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===ks.length&&ks.every(k=>Object.hasOwn(o,k)),str=(v,m)=>typeof v==='string'&&v.length<=m&&!/[\u0000-\u001f\u007f]/.test(v),idok=id=>typeof id==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id);
function err(msg){throw Error(msg)}
function draft(d){if(!shape(d,Object.keys(fresh()))||d.kind!=='bol'||!Number.isSafeInteger(d.revision)||d.revision<1||typeof d.example!=='boolean'||!['short','detailed'].includes(d.mode)||!freightTerms.includes(d.freight))err('Unsupported draft fields or revision; nothing was imported.');
 for(const k of Object.keys(metadata))if(!str(d[k],k==='notes'?900:180))err('Invalid shipment field: '+k);
 if(!Array.isArray(d.cargoLines)||d.cargoLines.length<1||d.cargoLines.length>200)err('Invalid draft line count.');
 for(const x of d.cargoLines)if(!shape(x,Object.keys(line()))||!str(x.description,400)||!str(x.detail,180)||!packages.includes(x.pack)||!['lb','kg'].includes(x.unit)||!['each','line'].includes(x.basis)||!str(x.count,30)||!str(x.weight,30))err('Unsupported cargo, attachment, or field in draft.');
 return structuredClone(d);}
function validateRecord(r){
 if(!shape(r,['id','revisions'])||!idok(r.id)||!Array.isArray(r.revisions)||!r.revisions.length||r.revisions.length>500)err('Invalid record history.');
 return {id:r.id,revisions:r.revisions.map((d,i)=>{if(d.revision!==i+1)err('Revision sequence is incomplete.');return draft(d);})};
}
const keySort=x=>Array.isArray(x)?x.map(keySort):x&&typeof x==='object'?Object.fromEntries(Object.keys(x).sort().map(k=>[k,keySort(x[k])])):x;
const stable=x=>JSON.stringify(keySort(x));
const bytes=s=>new TextEncoder().encode(s).length;
export function encode(records){if(!Array.isArray(records)||records.length>1500)err('Portable backup exceeds 1,500 transport drafts; nothing was written.');const data={format:'BDS/bol84-prototype',version:1,records:records.map(validateRecord)};const text=JSON.stringify(data);if(bytes(text)>LIMIT)err('Portable backup exceeds 12 MiB. Nothing was written.');return text;}
export function decode(text){if(typeof text!=='string'||bytes(text)>LIMIT)err('Backup must be at most 12 MiB.');const obj=JSON.parse(text);
 if(!shape(obj,['format','version','records'])||obj.format!=='BDS/bol84-prototype'||obj.version!==1||!Array.isArray(obj.records)||obj.records.length>1500)err('Only a P84 shipment backup is supported here. No existing data was replaced.');
 const out=obj.records.map(validateRecord);if(new Set(out.map(r=>r.id)).size!==out.length)err('Duplicate record IDs in backup.');return out;}
function open(create=false){
 if(globalThis.location?.pathname!=="/workspace/bill-of-lading-generator/"||!globalThis.isSecureContext)err("Open the BDS shipment workbench in a secure context.");
 return new Promise((resolve,reject)=>{
  let absent=false;
  const r=indexedDB.open(DB,1);
  r.onupgradeneeded=e=>{
   if(!create||e.oldVersion!==0){
    absent=!create&&e.oldVersion===0;
    r.transaction.abort();
    return;
   }
   r.result.createObjectStore('bolDrafts',{keyPath:'id'});
  };
  r.onsuccess=()=>{const db=r.result;if(!db.objectStoreNames.contains('bolDrafts')){db.close();reject(Error('Unsupported shipment library. No data changed.'));return;}db.onversionchange=()=>db.close();resolve(db);};
  r.onerror=()=>absent?resolve(null):reject(r.error);
  r.onblocked=()=>reject(Error('Close the other shipment tab and retry.'));
 });
}
async function tx(mode,fn,missing=()=>err('Draft not found.'),create=false){
 const db=await open(create);if(!db)return missing();try{return await new Promise((ok,no)=>{const t=db.transaction('bolDrafts',mode),s=t.objectStore('bolDrafts');let result,error;
 const fail=e=>{error=e;try{t.abort()}catch{no(e)}};const req=(r,f)=>{r.onsuccess=()=>{try{f(r.result)}catch(e){fail(e)}};r.onerror=()=>fail(r.error)};t.oncomplete=()=>ok(result);t.onabort=()=>no(error||t.error||Error('Transaction aborted.'));try{fn(s,req,v=>{result=v})}catch(e){fail(e)};});}finally{db.close();}}
export const list=()=>tx('readonly',(s,q,done)=>q(s.getAll(),done),()=>[]);
export const read=id=>tx('readonly',(s,q,done)=>q(s.get(id),r=>{if(!r)err('Draft not found.');done(validateRecord(r));}));
export async function save(input,active=null){const value=draft(input);return tx('readwrite',(s,q,done)=>q(s.getAll(),all=>{
 const old=active?all.find(r=>r.id===active.id):null;if(active&&(!old||old.revisions.length!==active.revision))err('The draft changed in another tab. Reopen it before saving.');
 const id=old?.id||crypto.randomUUID(),revision=(old?.revisions.length||0)+1;value.revision=revision;
 if(old&&stable({...old.revisions.at(-1),revision})===stable(value)){done({id,revision:revision-1});return;}
 const record={id,revisions:[...(old?.revisions||[]),value]};encode([...all.filter(r=>r.id!==id),record]);q(old?s.put(record):s.add(record),()=>done({id,revision}));}),undefined,!active);}
export async function restore(active,revision){const r=await read(active.id);if(r.revisions.length!==active.revision)err('The draft changed before restore.');if(!Number.isInteger(revision)||!r.revisions[revision-1])err('Unknown history revision.');return save(r.revisions[revision-1],active);}
export async function duplicate(active){const r=await read(active.id);if(r.revisions.length!==active.revision)err('The draft changed before copying.');const d=structuredClone(r.revisions.at(-1));d.revision=1;d.reference='';return save(d);}
export async function backup(){return encode(await list());}
// Review only reads. Its one-use handle is consumed before any write is scheduled.
const decodedReviews=new WeakMap();
let importGeneration=0;
const snapshotKey=all=>stable(all.slice().sort((a,b)=>a.id.localeCompare(b.id)));
const staleImport=()=>Error('Saved shipment drafts changed after this review or the review expired. Nothing was restored. Choose the file again and review it.');
function planBackupImport(incoming,all){
 const existing=new Map(all.map(r=>[r.id,r])),add=[];
 for(const r of incoming){
  const old=existing.get(r.id);
  if(old&&stable(old)!==stable(r))err('Conflicting draft ID; nothing was restored. Export the existing library first.');
  if(!old)add.push(r);
 }
 encode([...all,...add]);
 return {add,added:add.length,unchanged:incoming.length-add.length};
}
export async function previewBackupImport(raw){
 const generation=++importGeneration,incoming=decode(raw);let present=true;
 const all=await tx('readonly',(s,q,done)=>q(s.getAll(),done),()=>{present=false;return [];});
 const {added,unchanged}=planBackupImport(incoming,all);
 if(generation!==importGeneration)throw staleImport();
 const review=Object.freeze({added,unchanged});
 decodedReviews.set(review,{incoming,generation,before:snapshotKey(all),present,added});
 return review;
}
export function cancelBackupImport(review){
 const previous=decodedReviews.get(review);
 decodedReviews.delete(review);
 if(previous?.generation===importGeneration)importGeneration++;
}
export function confirmBackupImport(review){
 const approved=decodedReviews.get(review);
 decodedReviews.delete(review);
 if(!approved||approved.generation!==importGeneration)throw staleImport();
 if(!approved.present&&!approved.added)return Promise.resolve({added:0,unchanged:0});
 return tx('readwrite',(s,q,done)=>q(s.getAll(),all=>{
  if(approved.generation!==importGeneration||snapshotKey(all)!==approved.before)throw staleImport();
  const {add,added,unchanged}=planBackupImport(approved.incoming,all);
  for(const r of add)q(s.add(r),()=>{});
  done({added,unchanged});
 }),()=>{throw staleImport();},!approved.present);
}

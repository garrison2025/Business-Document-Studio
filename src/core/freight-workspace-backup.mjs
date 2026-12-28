import {dueDate} from "./calculations.mjs";
import {nextDate} from "./receivables.mjs";
// Freight is not a financial document. Never project it through cleanDocument or the tracker.
// Preserve the old financial archive, including its exact V1–V6 compatibility checks.
import {assertDocumentBackupSize,parseDocumentBackup,makeDocumentBackup,mergeDocumentBackup} from './document-backup.mjs';
import {bolBackup,mergeBolBackup} from './bol-drafts.mjs';

export const freightKey='bol-library:v1',freightRecoveryKey='freight-last-full-preimport:v1';
const type='bds-workspace-with-freight';
const invalid=()=>Error('Invalid or unsupported full workspace backup. Nothing was imported.');
const same=(a,b)=>a===b||a!==null&&b!==null&&typeof a==='object'&&typeof b==='object'&&Array.isArray(a)===Array.isArray(b)&&Object.keys(a).length===Object.keys(b).length&&Object.keys(a).every(k=>Object.hasOwn(b,k)&&same(a[k],b[k]));
function freight(rows){
 const canonical=bolBackup(rows).records;
 if(!same(canonical,rows))throw invalid(); // no dropped future fields, revisions, or financial payload
 return canonical;
}
function disjoint(rows,d,i){
 const used=new Set([...d,...i].flatMap(x=>[x.id,x.rootId,x.sourceRoot,x.sourceDocumentId]).filter(Boolean));
 if(rows.some(x=>used.has(x.id)))throw Error('A freight ID conflicts with a financial record. Nothing was imported.');
}
// Detect accidental file corruption, not authenticity. No secret / signature is implied.
function integrity(s){
 let h=0x811c9dc5;for(const b of new TextEncoder().encode(s)){h=Math.imul(h^b,0x01000193)}
 return (h>>>0).toString(16).padStart(8,'0');
}
export const scheduleKey="billing-schedules:v1";
const scheduleType="bds-workspace-with-schedules";
function validateSchedules(rows,documents){
 const sources=new Map(documents.map(r=>[r.id,r])),seen=new Set();
 if(!Array.isArray(rows))throw invalid();
 for(const rule of rows){
  const r=sources.get(rule?.id);
  if(!r||r.kind!=="invoice"||r.industryInput||seen.has(rule.id)||
     Object.keys(rule).some(k=>!["id","anchor","frequency","period","stopped"].includes(k))||
     !["weekly","monthly","quarterly"].includes(rule.frequency)||
     !Number.isSafeInteger(rule.period)||rule.period<1||rule.period>500000||
     typeof rule.anchor!=="string"||dueDate({date:rule.anchor,net_days:0})!==rule.anchor||
     ("stopped" in rule&&typeof rule.stopped!=="boolean"))throw Error("Invalid recurring invoice schedule or missing source.");
  dueDate({date:nextDate(rule.anchor,rule.frequency,rule.period),net_days:0});
  seen.add(rule.id);
 }
 return rows;
}
export function makeFullBackup(documents,invoices,day,operations,workspace){
 const raw=baseBackup(documents,invoices,day,operations,workspace);
 const schedules=validateSchedules(workspace.schedules??[],documents);
 if(!schedules.length)return raw;
 const payload={archive:JSON.parse(raw),schedules};
 const out=JSON.stringify({type:scheduleType,schemaVersion:1,payload,integrity:integrity(JSON.stringify(payload))});
 assertDocumentBackupSize(new TextEncoder().encode(out).length);
 return out;
}
function baseBackup(documents,invoices,day,operations,workspace){
 const raw=makeDocumentBackup(documents,invoices,day,operations,workspace);
 const rows=freight(workspace.freight===undefined?[]:workspace.freight);
 if(!rows.length)return raw;
 disjoint(rows,documents,invoices);
 const payload={business:JSON.parse(raw),freight:bolBackup(rows)};
 const out=JSON.stringify({type,schemaVersion:1,payload,integrity:integrity(JSON.stringify(payload))});
 assertDocumentBackupSize(new TextEncoder().encode(out).length);return out;
}
export function parseFullBackup(raw,day){
 if(typeof raw!=='string')throw invalid();
 assertDocumentBackupSize(raw.length);assertDocumentBackupSize(new TextEncoder().encode(raw).length);
 const data=JSON.parse(raw);
 if(data?.type===scheduleType){
  if(data.schemaVersion!==1||!same(Object.keys(data).sort(),["integrity","payload","schemaVersion","type"])||
    !data.payload||!same(Object.keys(data.payload).sort(),["archive","schedules"])||
    ![type,"bds-document-library"].includes(data.payload.archive?.type)||
    data.integrity!==integrity(JSON.stringify(data.payload)))throw invalid();
  const base=parseFullBackup(JSON.stringify(data.payload.archive),day);
  return {...base,schedules:validateSchedules(data.payload.schedules,base.documents)};
 }
 if(data&&Object.hasOwn(data,"schedules"))throw invalid();
 if(data?.type!==type){
  if(!data||['schedules','freight','bol','bolDrafts','payload','integrity'].some(k=>Object.hasOwn(data,k)))throw invalid();
  return {...parseDocumentBackup(raw,day),freight:[]};
 }
 if(data.schemaVersion!==1||!same(Object.keys(data).sort(),['integrity','payload','schemaVersion','type'])||
  !data.payload||!same(Object.keys(data.payload).sort(),['business','freight'])||data.integrity!==integrity(JSON.stringify(data.payload)))throw invalid();
 const {business,freight:f}=data.payload;
 if(business?.type!=='bds-document-library'||['schedules','freight','bol','bolDrafts','payload','integrity'].some(k=>Object.hasOwn(business,k))||
  f?.format!=='bds-bol-library'||f.schema!==1||!same(Object.keys(f).sort(),['format','records','schema']))throw invalid();
 const rows=freight(f.records);
 if(!rows.length)throw invalid();
 const parsed=parseDocumentBackup(JSON.stringify(business),day);
 disjoint(rows,parsed.documents,parsed.invoices);
 return {...parsed,freight:rows};
}
export function mergeFullBackup(documents,invoices,incoming,operations,day,workspace){
 const old=freight(workspace.freight===undefined?[]:workspace.freight),next=freight(incoming.freight);
 const rows=mergeDocumentBackup(documents,invoices,incoming,operations,day,workspace);
 const combined=mergeBolBackup(old,next),allDocs=[...documents,...rows.documents],allInvoices=[...invoices,...rows.invoices];
 disjoint(combined,allDocs,allInvoices);
 const added=validateSchedules(incoming.schedules??[],incoming.documents);
 const schedules=validateSchedules([...(workspace.schedules??[]),...added],allDocs);
 if(combined.length||schedules.length)makeFullBackup(allDocs,allInvoices,day,[...operations,...rows.operations],{library:[...workspace.library,...rows.library],quickDraft:workspace.quickDraft??rows.quickDraft,settings:workspace.settings??rows.settings,freight:combined,schedules});
 return {...rows,schedules,addedSchedules:added.length,freight:combined,addedFreight:combined.length-old.length};
}

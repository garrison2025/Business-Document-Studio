import {tx} from "./document-store.mjs";
import {archiveRevision} from "./core/documents.mjs";
import {createTrackedInvoice} from "./core/tracker.mjs";
import {createReplacementDraft,previewReplacementIssue} from "./core/formal-replacement.mjs";

export const replacementWritesEnabled=true; // A paused build keeps V5 reads/backups and rejects new replacement writes.
const allowWrite=()=>{if(!replacementWritesEnabled)throw Error("Formal replacement creation and issuance are temporarily paused. Your saved records and backups remain available.");};
const stores=["documents","invoices"];
function withRows(mode,fn,enableFormal=false){return tx(stores,mode,(t,q,done)=>{
 const documents=t.objectStore("documents"),invoices=t.objectStore("invoices");
 q(documents.getAll(),docs=>q(invoices.getAll(),rows=>fn({documents,invoices,docs,rows,q,done})));
},enableFormal)}
export async function saveReplacementDraft(opened,asOf,acknowledged){
 allowWrite();
 await withRows("readonly",({docs,rows,done})=>{
  const source=docs.find(d=>d.id===opened?.id),ledger=rows.find(r=>r.id===source?.trackerId);
  createReplacementDraft(opened,source,ledger,docs,crypto.randomUUID(),asOf,acknowledged);
  done(true);
 });
 return withRows("readwrite",({documents,docs,rows,q,done})=>{
 allowWrite();
 const source=docs.find(d=>d.id===opened?.id),ledger=rows.find(r=>r.id===source?.trackerId);
 const draft=createReplacementDraft(opened,source,ledger,docs,crypto.randomUUID(),asOf,acknowledged);
 q(documents.add(draft),()=>done(draft));
},true)}
export function reviewReplacementIssue(opened,input,asOf){return withRows("readonly",({docs,rows,done})=>{
 const {data,source,ledger}=previewReplacementIssue(opened,docs.find(d=>d.id===opened.id),input,docs,rows,asOf);
 done({input:data,source,ledger,reviewDate:asOf});
})}
export function issueReplacement(opened,input,review,asOf,attested){return withRows("readwrite",({documents,invoices,docs,rows,q,done})=>{
 allowWrite();
 if(attested!==true)throw Error("Confirm the external history before issuing a replacement.");
 const old=docs.find(d=>d.id===opened?.id),{data,source,ledger}=previewReplacementIssue(opened,old,input,docs,rows,asOf);
 if(!review||review.reviewDate!==asOf||JSON.stringify({input:data,source,ledger})!==JSON.stringify({input:review.input,source:review.source,ledger:review.ledger}))
  throw Error("The preview is no longer current. Review the replacement again.");
 const formalReplacement={...old.formalReplacement,issueAttestationDate:asOf};
 const entry=createTrackedInvoice(data,crypto.randomUUID(),asOf);
 Object.assign(entry,{businessKey:entry.business.normalize("NFKC").toLowerCase(),numberKey:entry.number.normalize("NFKC").toLowerCase(),
  sourceDocumentId:old.id,sourceRoot:old.rootId,formalReplacement});
 const issued={...old,status:"issued",revision:old.revision+1,trackerId:entry.id,history:archiveRevision(old),formalReplacement};
 // Only the new records are changed, in a single transaction. The voided source is never written.
 q(invoices.add(entry),()=>q(documents.put(issued),()=>done(issued)));
})}

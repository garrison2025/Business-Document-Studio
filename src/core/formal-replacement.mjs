import {dueDate} from "./calculations.mjs";
import {duplicateDocument,prepareIssue} from "./documents.mjs";
import {validateVoidInfo} from "./tracker.mjs";

const currentId=x=>typeof x==="string"&&/^[A-Za-z0-9_-]{1,100}$/.test(x);
const day=x=>dueDate({date:x,net_days:0});
const invalid="This invoice is not an ordinary voided original with an empty, matching local tracker.";
const later="The original or replacement changed. Reopen the document and review again.";
export const numberKey=value=>value.trim().normalize("NFKC").toLowerCase();

export function ordinaryRoot(doc){
 return doc?.kind==="invoice"&&doc.rootId===doc.id&&doc.sourceDocumentId===null&&doc.sourceRevision===null&&
  doc.workflowKey===JSON.stringify([doc.id,"invoice"])&&
  ["industryInput","industryHistory","priorProgressId","workOrder","workOrderId","workRevision","advancePayment","quoteLifecycle"].every(k=>doc[k]===undefined);
}
export function canStartReplacement(doc){
 return ordinaryRoot(doc)&&doc.formalReplacement===undefined&&doc.status==="issued"&&!!doc.voidInfo&&
  currentId(doc.id)&&currentId(doc.trackerId)&&Number.isSafeInteger(doc.revision)&&doc.revision>0;
}
export function replacementLink(link,issued){
 const keys=["originalId","originalRevision","originalTrackerId","originalNumber","draftAttestationDate",...(issued?["issueAttestationDate"]:[])];
 if(!link||typeof link!=="object"||Array.isArray(link)||Object.keys(link).length!==keys.length||
    !keys.every(k=>Object.hasOwn(link,k))||!currentId(link.originalId)||!currentId(link.originalTrackerId)||
    !Number.isSafeInteger(link.originalRevision)||link.originalRevision<1||link.originalRevision>=Number.MAX_SAFE_INTEGER||
    typeof link.originalNumber!=="string"||!link.originalNumber.trim()||link.originalNumber.trim()!==link.originalNumber||link.originalNumber.length>64)
  throw Error("Invalid formal replacement link or attestation.");
 const r={originalId:link.originalId,originalRevision:link.originalRevision,originalTrackerId:link.originalTrackerId,
  originalNumber:link.originalNumber,draftAttestationDate:day(link.draftAttestationDate)};
 if(issued){r.issueAttestationDate=day(link.issueAttestationDate);if(r.issueAttestationDate<r.draftAttestationDate)throw Error("Invalid replacement attestation order.")}
 return r;
}
export function validateOriginal(source,ledger,asOf){
 if(!canStartReplacement(source)||ledger?.status!=="void"||ledger.formalReplacement!==undefined||
    ledger.id!==source.trackerId||ledger.sourceDocumentId!==source.id||ledger.sourceRoot!==source.rootId||
    !Array.isArray(ledger.events)||ledger.events.length!==0||ledger.revision!==1||!ledger.voidInfo||
    ["number","business","customer","currency","issueDate","dueDate"].some(k=>!source.document?.[k]||ledger[k]!==source.document[k].trim()))
  throw Error(invalid);
 const a=validateVoidInfo(ledger,source.voidInfo,asOf),b=validateVoidInfo(ledger,ledger.voidInfo,asOf);
 if(JSON.stringify(a)!==JSON.stringify(b))throw Error(invalid);
 return a;
}
export function createReplacementDraft(opened,source,ledger,docs,newId,asOf,acknowledged){
 if(acknowledged!==true)throw Error("Confirm that the original has no external payment, credit, offset or reconciliation.");
 if(!opened||JSON.stringify(opened)!==JSON.stringify(source))throw Error(later);
 validateOriginal(source,ledger,asOf);
 if(docs.some(d=>d.formalReplacement?.originalId===source.id))throw Error("A replacement already exists. Reopen it in the document library.");
 if(docs.some(d=>d.sourceDocumentId===source.id||d.priorProgressId===source.id))throw Error("This invoice has another linked workflow. It cannot be replaced here.");
 if(!currentId(newId)||newId===source.id||newId===ledger.id)throw Error("Invalid replacement identity.");
 return {...duplicateDocument(source,newId,asOf),formalReplacement:{originalId:source.id,originalRevision:source.revision,
  originalTrackerId:ledger.id,originalNumber:ledger.number,draftAttestationDate:day(asOf)}};
}
export function validateReplacement(doc,source,ledger,docs,asOf){
 if(!ordinaryRoot(doc)||doc.id===source?.id||doc.id===ledger?.id||
    !["draft","issued"].includes(doc.status))throw Error("Invalid formal replacement workflow.");
 const issued=doc.status==="issued",link=replacementLink(doc.formalReplacement,issued);
 const voidInfo=validateOriginal(source,ledger,asOf);
 if(link.originalId!==source.id||link.originalRevision!==source.revision||link.originalTrackerId!==ledger.id||
    link.originalNumber!==ledger.number||link.draftAttestationDate<voidInfo.date||link.draftAttestationDate>asOf||
    issued&&(link.issueAttestationDate>asOf||doc.document.issueDate>link.issueAttestationDate||
      doc.document.issueDate<voidInfo.date||numberKey(doc.document.number)===numberKey(link.originalNumber))||
    docs.some(d=>d.id!==doc.id&&(d.formalReplacement?.originalId===source.id||d.sourceDocumentId===source.id||d.priorProgressId===source.id)))
  throw Error("Invalid or duplicate formal replacement relationship.");
 return {link,voidInfo};
}
export function previewReplacementIssue(opened,doc,input,docs,invoices,asOf){
 if(!opened?.formalReplacement||JSON.stringify(opened)!==JSON.stringify(doc))throw Error(later);
 const f=replacementLink(doc.formalReplacement,false),source=docs.find(d=>d.id===f.originalId),ledger=invoices.find(r=>r.id===f.originalTrackerId);
 const {voidInfo}=validateReplacement(doc,source,ledger,docs,asOf);
 const data=prepareIssue(doc,opened.revision,input);
 if(data.issueDate<voidInfo.date)throw Error("The replacement issue date cannot precede the recorded void date.");
 if(data.issueDate>asOf)throw Error("Issue date cannot be in the future.");
 if(invoices.some(r=>numberKey(r.number)===numberKey(data.number)))throw Error("This invoice number has already been used. Save a fresh number before reviewing.");
 return {data,source,ledger};
}

export function protectReplacementNumbers(existing,incoming){
 const numbers=new Map();
 for(const r of [...existing,...incoming]){
  const key=numberKey(r.number),found=numbers.get(key);
  if(found&&(found.formalReplacement!==undefined||r.formalReplacement!==undefined))
   throw Error("This invoice number is reserved by a formal replacement. Use a different number; nothing was written.");
  numbers.set(key,r);
 }
}

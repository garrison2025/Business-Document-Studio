import {invoice,dueDate} from "./calculations.mjs";
const kinds=["estimate","quote","invoice"],prec={USD:2,EUR:2,GBP:2,CAD:2,AUD:2,JPY:0,KWD:3};
const fields={kind:12,currency:3,style:16,business:160,customer:160,number:64,issueDate:10,dueDate:10,discount:25,shipping:25,shippingRate:25,notes:5000};
const value=(v,max)=>{if(typeof v!=="string"||v.length>max)throw Error("Invalid document field");return v};
function id(v){if(typeof v!=="string"||!/^[a-zA-Z0-9_-]{1,100}$/.test(v))throw Error("Invalid document ID");return v}
function cleanDocument(input){
 if(!input||input.example||typeof input.inclusive!=="boolean"||!Array.isArray(input.lines)||!input.lines.length||input.lines.length>1000)throw Error("Invalid document or fictional example");
 const d=Object.fromEntries(Object.entries(fields).map(([k,max])=>[k,value(input[k],max)]));
 if(!kinds.includes(d.kind)||!Object.hasOwn(prec,d.currency)||!["classic","modern","minimal"].includes(d.style))throw Error("Invalid document type, style or currency");
 dueDate({date:d.issueDate,net_days:0});dueDate({date:d.dueDate,net_days:0});if(d.dueDate<d.issueDate)throw Error("Due date precedes issue date");
 d.inclusive=input.inclusive;d.example=false;d.lines=input.lines.map(l=>({description:value(l?.description,500),quantity:value(l?.quantity,25),price:value(l?.price,25),taxRate:value(l?.taxRate,25)}));
 calculate(d);return d;
}
function calculate(d){return invoice({lines:d.lines,discount:d.discount,shipping:d.shipping,shipping_rate:d.shippingRate,inclusive:d.inclusive,dp:prec[d.currency]})}
function complete(d){if(!d.business.trim()||!d.customer.trim()||!d.number.trim()||d.lines.some(l=>!l.description.trim()))throw Error("Enter both parties, a document number and every line description.");return d}
const key=(root,kind)=>JSON.stringify([root,kind]);
function newDocument(input,newId){const d=cleanDocument(input);id(newId);return {id:newId,rootId:newId,kind:d.kind,workflowKey:key(newId,d.kind),sourceDocumentId:null,sourceRevision:null,status:"draft",revision:0,document:d}}
function reviseDocument(record,revision,input){if(!record||record.revision!==revision)throw Error("Document changed in another tab. Reopen it before saving.");if(record.status!=="draft")throw Error("Issued documents are read-only.");const d=cleanDocument(input);if(d.kind!==record.kind)throw Error("Use conversion or a new document to change type.");return {...record,revision:revision+1,document:d}}
function conversionTargets(kind){return kind==="estimate"?["quote","invoice"]:kind==="quote"?["invoice"]:[]}
function convertDocument(source,target,newId,date){if(!source||!conversionTargets(source.kind).includes(target))throw Error("Unsupported document conversion");const d=complete(cleanDocument(source.document));const next=newDocument({...d,kind:target,number:"",issueDate:date,dueDate:dueDate({date,net_days:30})},newId);return {...next,rootId:id(source.rootId),workflowKey:key(source.rootId,target),sourceDocumentId:id(source.id),sourceRevision:source.revision}}
function duplicateDocument(source,newId,date){const d=cleanDocument(source.document);return newDocument({...d,number:"",issueDate:date,dueDate:dueDate({date,net_days:30})},newId)}
function prepareIssue(record,revision,input){
 if(!record||record.revision!==revision||record.status!=="draft"||record.kind!=="invoice")throw Error("Reopen the current invoice draft before issuing.");
 const d=complete(cleanDocument(input));if(JSON.stringify(d)!==JSON.stringify(record.document))throw Error("Save changes to the invoice in the document library before issuing.");
 return {...d,total:calculate(d).total,confirmed:true,sourceDocumentId:record.id,sourceRoot:record.rootId};
}
export {cleanDocument,calculate,newDocument,reviseDocument,convertDocument,duplicateDocument,conversionTargets,prepareIssue};

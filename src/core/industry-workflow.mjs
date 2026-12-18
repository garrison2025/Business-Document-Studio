import {logoData} from "./document-logo.mjs";
import {checkDepositEdit} from "./advance-payment.mjs";
import {quoteLocked,assertQuoteConversion} from "./quote-lifecycle.mjs";
import {compileIndustry} from "./industry.mjs";
import {profiles,industryRoutes} from "./industry-config.mjs";
import {newDocument,cleanDocument,calculate,conversionTargets} from "./documents.mjs";
import {dueDate} from "./calculations.mjs";
const val=(v,n)=>{if(typeof v!=="string"||v.length>n)throw Error("Invalid industry input");return v};
const progressKeys=["contract","approved_change","completion_percent","prior_gross","retainage_percent","prior_held","release","taxRate"];
function canonicalIndustry(input){
 if(!input||!["items","progress"].includes(input.mode)||typeof input.inclusive!=="boolean")throw Error("Invalid industry draft");
 const route=industryRoutes.find(r=>r.path===input.path);if(!route)throw Error("Invalid industry route");
 const p=profiles[route.industry],d={path:route.path,mode:input.mode,inclusive:input.inclusive};
 for(const [k,n] of Object.entries({number:64,business:160,customer:160,date:10,target:10,currency:3,scope:5000,notes:5000,discount:25,progressTax:25}))d[k]=val(input[k],n);
 d.fields=Object.fromEntries(p.fields.map(([k])=>[k,val(input.fields?.[k]??"",500)]));
 d.progress=Object.fromEntries(progressKeys.map(k=>[k,val(input.progress?.[k]??"0",25)]));
 if(!Array.isArray(input.lines)||!input.lines.length||input.lines.length>500)throw Error("Invalid industry lines");
 d.lines=input.lines.map(x=>{
  const line=Object.fromEntries(Object.entries({category:64,description:500,quantity:25,price:25,taxRate:25}).map(([k,n])=>[k,val(x?.[k],n)]));
  if(!p.charges.some(c=>c[0]===line.category))throw Error("Invalid industry category");
  if(x.id!==undefined){if(typeof x.id!=="string"||!/^[A-Za-z0-9_-]{1,100}$/.test(x.id))throw Error("Invalid line ID");line.id=x.id;}
  if(x.lineDiscount!==undefined&&x.lineDiscount!=="0")line.lineDiscount=val(x.lineDiscount,25);
  line.source=val(x.source||"manual",20);
  if(!["manual","profile","roof-area"].includes(line.source))throw Error("Invalid quantity source");
  if(line.source==="profile"&&!p.sources||line.source==="roof-area"&&route.industry!=="roofing")throw Error("Quantity source unavailable");
  return line;
 });
 if(d.progressTax!==d.progress.taxRate)throw Error("Progress tax mismatch");
 if(input.logo!==undefined){logoData(input.logo);d.logo=input.logo}
 const compiled=compileIndustry({...d,number:d.number.trim()?d.number:"UNNUMBERED DRAFT"});
 // Canonical projection retains exact computed amounts, not arbitrary metadata.
 const projection=cleanDocument({kind:compiled.kind,currency:compiled.currency,style:"classic",business:compiled.business,customer:compiled.customer,number:d.number.trim(),issueDate:compiled.date,dueDate:compiled.target,discount:compiled.discount,shipping:"0",shippingRate:"0",notes:compiled.notes,inclusive:compiled.inclusive,example:false,...(d.logo?{logo:d.logo}:{}),lines:compiled.lines.map(({description,quantity,price,taxRate,lineDiscount,id})=>({description,quantity,price,taxRate,...(id!==undefined?{id}:{}),...(lineDiscount!==undefined?{lineDiscount}:{})}))});
 if(calculate(projection).total!==compiled.totals.total)throw Error("Industry total differs from tracker projection");
 return {input:d,projection,compiled};
}
function newIndustry(input,id){const x=canonicalIndustry(input);return {...newDocument(x.projection,id),industryInput:x.input}}
const historyLimit=10,historyBytes=256000;
function cleanIndustryHistory(record){
 const history=record.industryHistory;
 if(!Array.isArray(history)||history.length>historyLimit||new TextEncoder().encode(JSON.stringify(history)).length>historyBytes)throw Error("Invalid industry history");
 let previous=-1;
 return history.map(h=>{
  if(!Number.isInteger(h?.revision)||h.revision<=previous||h.revision>=record.revision)throw Error("Invalid industry revision");
  const x=canonicalIndustry(h.input);
  if(x.input.path!==record.industryInput.path)throw Error("Invalid industry history route");
  previous=h.revision;return {revision:h.revision,input:x.input};
 });
}
function reviseIndustry(old,revision,input){
 if(!old?.industryInput||old.revision!==revision)throw Error("Document changed in another tab. Reopen it first.");
 if(old.status!=="draft"||quoteLocked(old))throw Error("Issued documents are read-only.");
 const x=canonicalIndustry(input);if(x.input.path!==old.industryInput.path)throw Error("Start a new draft or use linked conversion to change type.");
 checkDepositEdit(old,{document:x.projection});if(JSON.stringify(x.input)===JSON.stringify(old.industryInput))return old;
 const industryHistory=[...(old.industryHistory||[]),{revision:old.revision,input:old.industryInput}].slice(-historyLimit);
 while(new TextEncoder().encode(JSON.stringify(industryHistory)).length>historyBytes)industryHistory.shift();
 return {...old,revision:old.revision+1,document:x.projection,industryInput:x.input,industryHistory};
}
function industryTargets(path){
 const source=industryRoutes.find(r=>r.path===path);if(!source)return [];
 return industryRoutes.filter(r=>r.industry===source.industry&&conversionTargets(source.kind).includes(r.kind));
}
function deriveIndustry(old,target,id,date){
 if(!old?.industryInput)throw Error("Not an industry document");
 const d=old.industryInput;
 if(target==="copy")return newIndustry({...d,number:"",date,target:dueDate({date,net_days:30})},id);
 assertQuoteConversion(old,date);const route=industryTargets(d.path).find(r=>r.path===target);
 if(!route||!old.document.number.trim())throw Error("Choose an available conversion and save a source document number.");
 const n=newIndustry({...d,path:route.path,number:"",date,target:dueDate({date,net_days:30})},id);
 return {...n,rootId:old.rootId,workflowKey:JSON.stringify([old.rootId,n.kind]),sourceDocumentId:old.id,sourceRevision:old.revision};
}
function buildProgressContinuation(prior,id,date,allowVoidedHistory=false){
 const d=prior?.industryInput;
 if(prior?.status!=="issued"||prior.voidInfo&&!allowVoidedHistory||d?.path!=="/invoice/construction/"||d.mode!=="progress")throw Error("Select an active issued construction progress invoice.");
 if(date<d.date)throw Error("The next billing date cannot precede the prior invoice.");
 const {progress:p}=canonicalIndustry(d).compiled;
 return {...newIndustry({...d,number:"",date,target:dueDate({date,net_days:30}),progress:{...d.progress,prior_gross:p.cumulative_gross,prior_held:p.held,release:"0"}},id),priorProgressId:prior.id};
}
function progressContinuation(prior,id,date){return buildProgressContinuation(prior,id,date)}
function checkProgressContinuation(prior,next){
 const d=next.industryInput;
 if(!d||prior?.id!==next.priorProgressId||prior.id===next.id)throw Error("Missing prior progress invoice.");
 const historical=!!next.voidInfo;
 if(prior.voidInfo&&(!historical||next.voidInfo.date>prior.voidInfo.date))throw Error("A voided prior invoice cannot support an active or later-voided billing period.");
 const expected=buildProgressContinuation(prior,next.id,d.date,historical).industryInput;
 if(["path","mode","business","customer","currency"].some(key=>d[key]!==expected[key])||["site","contract"].some(key=>d.fields[key]!==expected.fields[key])||["contract","prior_gross","prior_held"].some(key=>d.progress[key]!==expected.progress[key]))throw Error("Linked progress invoices must retain the project and prior billed balances.");
}
// Historical voids are retained; only non-void successors reserve the next period.
function hasActiveProgressSuccessor(records,priorId,exceptId=null){
 return records.some(r=>r.id!==exceptId&&r.priorProgressId===priorId&&!r.voidInfo);
}
function assertProgressVoid(records,priorId,voidDate){
 if(hasActiveProgressSuccessor(records,priorId))throw Error("Resolve the linked later billing period before voiding its prior invoice.");
 if(records.some(r=>r.priorProgressId===priorId&&r.voidInfo?.date>voidDate))throw Error("The prior invoice cannot be voided before its later billing period was voided.");
}
export {hasActiveProgressSuccessor,assertProgressVoid,progressContinuation,checkProgressContinuation,cleanIndustryHistory,canonicalIndustry,newIndustry,reviseIndustry,industryTargets,deriveIndustry};

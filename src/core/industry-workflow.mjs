import {logoData} from "./document-logo.mjs";
import {checkDepositEdit} from "./advance-payment.mjs";
import {quoteLocked,assertQuoteConversion} from "./quote-lifecycle.mjs";
import {compileIndustry,stableCleaningMode,stableIndustryLineId} from "./industry.mjs";
import {profiles,industryRoutes,industryDocumentRoute,cleaningEstimatePath,cleaningLinkedQuotePath,isCleaningLinkedQuote} from "./industry-config.mjs";
import {newDocument,cleanDocument,calculate,conversionTargets} from "./documents.mjs";
import {dueDate} from "./calculations.mjs";
const val=(v,n)=>{if(typeof v!=="string"||v.length>n)throw Error("Invalid industry input");return v};
const progressKeys=["contract","approved_change","completion_percent","prior_gross","retainage_percent","prior_held","release","taxRate"];
function canonicalIndustry(input){
 if(!input||!["items","progress"].includes(input.mode)||typeof input.inclusive!=="boolean")throw Error("Invalid industry draft");
 const route=industryDocumentRoute(input.path);if(!route)throw Error("Invalid industry route");
 const p=profiles[route.industry],d={path:route.path,mode:input.mode,inclusive:input.inclusive},stable=stableCleaningMode(input,route);
 if(stable)d.allocationMode=stable;
 for(const [k,n] of Object.entries({number:64,business:160,customer:160,date:10,target:10,currency:3,scope:5000,notes:5000,discount:25,progressTax:25}))d[k]=val(input[k],n);
 d.fields=Object.fromEntries(p.fields.map(([k])=>[k,val(input.fields?.[k]??"",500)]));
 d.progress=Object.fromEntries(progressKeys.map(k=>[k,val(input.progress?.[k]??"0",25)]));
 if(d.mode==="progress"&&input.progress?.rounding){
  for(const k of ["rounding","carry","align"])d.progress[k]=val(input.progress[k]??"0",25);
 }
 if(!Array.isArray(input.lines)||!input.lines.length||input.lines.length>500)throw Error("Invalid industry lines");
 d.lines=input.lines.map(x=>{
  const line=Object.fromEntries(Object.entries({category:64,description:500,quantity:25,price:25,taxRate:25}).map(([k,n])=>[k,val(x?.[k],n)]));
  if(stable)line.id=stableIndustryLineId(x.id);
  if(!p.charges.some(c=>c[0]===line.category))throw Error("Invalid industry category");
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
 const projection=cleanDocument({kind:compiled.kind,currency:compiled.currency,style:"classic",business:compiled.business,customer:compiled.customer,number:d.number.trim(),issueDate:compiled.date,dueDate:compiled.target,discount:compiled.discount,shipping:"0",shippingRate:"0",notes:compiled.notes,inclusive:compiled.inclusive,example:false,...(d.logo?{logo:d.logo}:{}),...(stable?{allocationMode:stable}:{}),lines:compiled.lines.map(({id,description,quantity,price,taxRate,lineDiscount})=>({description,quantity,price,taxRate,...(stable?{id}:{}),...(lineDiscount!==undefined?{lineDiscount}:{})}))});
 if(calculate(projection).total!==compiled.totals.total)throw Error("Industry total differs from tracker projection");
 return {input:d,projection,compiled};
}
function createIndustryRecord(input,id){const x=canonicalIndustry(input);return {...newDocument(x.projection,id),industryInput:x.input}}
function newIndustry(input,id){
 if(isCleaningLinkedQuote(input))throw Error("Start a cleaning quote from its saved cleaning estimate.");
 return createIndustryRecord(input,id);
}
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
 if(x.input.allocationMode!==old.industryInput.allocationMode)throw Error("Allocation mode requires a separately reviewed quote revision.");
 checkDepositEdit(old,{document:x.projection});if(JSON.stringify(x.input)===JSON.stringify(old.industryInput))return old;
 const industryHistory=[...(old.industryHistory||[]),{revision:old.revision,input:old.industryInput}].slice(-historyLimit);
 while(new TextEncoder().encode(JSON.stringify(industryHistory)).length>historyBytes)industryHistory.shift();
 return {...old,revision:old.revision+1,document:x.projection,industryInput:x.input,industryHistory};
}
function industryTargets(path){
 const source=industryDocumentRoute(path);
 if(!source||path===cleaningLinkedQuotePath)return [];
 const targets=industryRoutes.filter(r=>r.industry===source.industry&&conversionTargets(source.kind).includes(r.kind));
 if(path===cleaningEstimatePath)targets.push(industryDocumentRoute(cleaningLinkedQuotePath));
 return targets;
}
function deriveIndustry(old,target,id,date,review){
 if(!old?.industryInput)throw Error("Not an industry document");
 const d=old.industryInput;
 if(target==="copy")return newIndustry({...d,number:"",date,target:dueDate({date,net_days:30})},id);
 assertQuoteConversion(old,date,review);const route=industryTargets(d.path).find(r=>r.path===target);
 if(!route||!old.document.number.trim())throw Error("Choose an available conversion and save a source document number.");
 const n=createIndustryRecord({...d,path:route.path,number:"",date,target:dueDate({date,net_days:30})},id);
 return {...n,rootId:old.rootId,workflowKey:JSON.stringify([old.rootId,n.kind]),sourceDocumentId:old.id,sourceRevision:old.revision};
}
function progressContinuation(prior,id,date){
 const d=prior?.industryInput;
 if(prior?.status!=="issued"||prior.voidInfo||d?.path!=="/invoice/construction/"||d.mode!=="progress")throw Error("Select an active issued construction progress invoice.");
 if(date<d.date)throw Error("The next billing date cannot precede the prior invoice.");
 const {progress:p}=canonicalIndustry(d).compiled;
 return {...newIndustry({...d,number:"",date,target:dueDate({date,net_days:30}),progress:{...d.progress,prior_gross:p.cumulative_gross,prior_held:p.held,release:"0",...(p.rounding?{carry:p.carry,align:"0"}:{})}},id),priorProgressId:prior.id};
}
function checkProgressContinuation(prior,next){
 const d=next.industryInput;
 if(!d||prior?.id!==next.priorProgressId||prior.id===next.id)throw Error("Missing prior progress invoice.");
 const expected=progressContinuation(prior,next.id,d.date).industryInput;
 if(["path","mode","business","customer","currency"].some(key=>d[key]!==expected[key])||["site","contract"].some(key=>d.fields[key]!==expected.fields[key])||["contract","prior_gross","prior_held","rounding","carry"].some(key=>d.progress[key]!==expected.progress[key]))throw Error("Linked progress invoices must retain the project and prior billed balances.");
}
export function linkedStableReviewLogic({canonicalIndustry,quoteLocked,makeId}){
 const pending=new WeakMap(),confirmed=new WeakSet();
 const key=x=>JSON.stringify(x);
 const fail=msg=>{throw Error(msg);};
 const mode="stable-line-id-v1";
 const financialKeys=["subtotal","tax","total","gross","discount_allocations","line_discounts","line_net","line_tax","document_discount","shipping"];
 const money=t=>Object.fromEntries(financialKeys.map(k=>[k,t[k]]));
 function current(quote,source,dependents){
  if(quote?.kind!=="quote"||quote.status!=="draft"||quoteLocked(quote)||quote.industryInput?.path!=="/quote/cleaning/"||quote.industryInput.mode!=="items"||quote.industryInput.allocationMode!==undefined||quote.document?.allocationMode!==undefined||quote.workOrder||quote.workOrderId||quote.advancePayment||quote.trackerId||quote.voidInfo||quote.priorProgressId)fail("Only an unissued linked cleaning quote draft can be reviewed.");
  if(!Number.isSafeInteger(quote.revision)||quote.revision<0||quote.revision>=Number.MAX_SAFE_INTEGER-1||!Array.isArray(dependents)||dependents.length)fail("Reopen a current draft with no dependent documents.");
  if(source?.id!==quote.sourceDocumentId||source.rootId!==quote.rootId||source.kind!=="estimate"||source.industryInput?.path!=="/estimate/cleaning/"||!Number.isSafeInteger(quote.sourceRevision)||quote.sourceRevision<0||(source.revision!==quote.sourceRevision&&!source.industryHistory?.some(x=>x.revision===quote.sourceRevision)))fail("The pinned cleaning estimate revision is no longer available.");
  const before=canonicalIndustry(quote.industryInput);
  if(key(before.input)!==key(quote.industryInput)||key(before.projection)!==key(quote.document))fail("The current quote snapshot could not be verified.");
  const archived=[...(quote.industryHistory??[]),{revision:quote.revision,input:quote.industryInput}];
  if(archived.length>10||new TextEncoder().encode(key(archived)).length>256000)fail("The previous quote revision cannot be preserved without losing history; no change was made.");
  return {before,archived};
 }
 function prepare(quote,source,dependents){
  const {before}=current(quote,source,dependents);
  const stable=canonicalIndustry({...before.input,allocationMode:mode,lines:before.input.lines.map((l,i)=>({...l,id:"row-"+String(i).padStart(4,"0")+"-"+makeId()}))});
  const oldMoney=money(before.compiled.totals),newMoney=money(stable.compiled.totals);
  const token=Object.freeze({});
  pending.set(token,{quote:key(quote),source:key(source),expected:stable.input,original:oldMoney,proposal:newMoney});
  return {token,before:oldMoney,proposed:newMoney,applicable:key(oldMoney)===key(newMoney),input:structuredClone(stable.input)};
 }
 function confirm(token,accept){
  if(!accept){pending.delete(token);return false;}
  const t=pending.get(token);
  if(!t||key(t.original)!==key(t.proposal))fail("Amounts changed or the review expired. Nothing was saved.");
  confirmed.add(token);return true;
 }
 function commit(token,quote,source,dependents,input){
  const t=pending.get(token);
  if(!t||!confirmed.has(token))fail("Explicit quote review is required before saving.");
  pending.delete(token);confirmed.delete(token);
  const {before,archived}=current(quote,source,dependents);
  if(key(quote)!==t.quote||key(source)!==t.source)fail("The quote or source changed. Review again. Nothing was saved.");
  const stable=canonicalIndustry(input);
  if(key(stable.input)!==key(t.expected)||key(money(before.compiled.totals))!==key(t.original)||key(money(stable.compiled.totals))!==key(t.proposal))fail("The quote changed after review. Nothing was saved.");
  return {...quote,revision:quote.revision+1,document:stable.projection,industryInput:stable.input,industryHistory:archived};
 }
 return {prepare,confirm,commit};
}
export {progressContinuation,checkProgressContinuation,cleanIndustryHistory,canonicalIndustry,newIndustry,reviseIndustry,industryTargets,deriveIndustry};

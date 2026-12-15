import {dueDate} from "./calculations.mjs";
const states=["issued","accepted","declined","expired"];
const text=(v,max)=>{if(typeof v!=="string"||!v.trim()||v.length>max)throw Error("Enter a valid confirmation detail.");return v.trim()};
const date=v=>dueDate({date:v,net_days:0});
function quoteLocked(record){return record?.kind==="quote"&&!!record.quoteLifecycle}
function quoteState(record){return record?.quoteLifecycle?.state||"draft"}
function quoteTargets(record,asOf){if(record?.kind!=="quote")return [];const state=quoteState(record);if(state==="draft")return ["issued"];if(state!=="issued")return [];return ["accepted","declined",...(asOf>record.document.dueDate?["expired"]:[])]}
function validateQuoteLifecycle(record,asOf){
 const q=record.quoteLifecycle;if(q===undefined)return undefined;
 if(record.kind!=="quote"||record.status!=="draft"||!q||!states.includes(q.state)||!Array.isArray(q.events)||q.events.length<1||q.events.length>2||record.revision<q.events.length)throw Error("Invalid quote lifecycle");
 const d=record.document;if(!d.business.trim()||!d.customer.trim()||!d.number.trim()||d.lines.some(l=>!l.description.trim()))throw Error("Complete quote required");
 let previous=d.issueDate;const events=q.events.map((e,i)=>{
  if(!e||!states.includes(e.state)||i===0&&e.state!=="issued"||i===1&&e.state==="issued")throw Error("Invalid quote event sequence");
  const when=date(e.date);if(when<previous||when>asOf)throw Error("Invalid quote confirmation date");
  if(e.state==="issued"&&when>d.dueDate||e.state==="accepted"&&when>d.dueDate||e.state==="expired"&&when<=d.dueDate)throw Error("Quote confirmation outside validity");
  previous=when;return {state:e.state,date:when,by:text(e.by,160),reference:text(e.reference,500)};
 });
 if(events.at(-1).state!==q.state||!Number.isSafeInteger(q.issuedRevision)||q.issuedRevision<1||q.issuedRevision!==record.revision-events.length+1)throw Error("Invalid issued quote revision");
 return {state:q.state,issuedRevision:q.issuedRevision,events};
}
function transitionQuote(record,revision,next,details,asOf){
 if(!record||record.revision!==revision||record.kind!=="quote"||record.status!=="draft")throw Error("Reopen the current quote before changing status.");
 if(!quoteTargets(record,asOf).includes(next))throw Error("Quote transition not allowed.");
 const event={state:next,date:date(details.date),by:text(details.by,160),reference:text(details.reference,500)};
 const result={...record,revision:record.revision+1,quoteLifecycle:{state:next,issuedRevision:record.quoteLifecycle?.issuedRevision||record.revision+1,events:[...(record.quoteLifecycle?.events||[]),event]}};
 result.quoteLifecycle=validateQuoteLifecycle(result,asOf);return result;
}
function assertQuoteConversion(record,asOf){
 if(record?.kind==="quote"&&record.quoteLifecycle&&record.quoteLifecycle.state!=="accepted")throw Error("Only an explicitly accepted issued quote may be converted. Draft quotes remain drafts.");
}
export {quoteLocked,quoteState,quoteTargets,validateQuoteLifecycle,transitionQuote,assertQuoteConversion};

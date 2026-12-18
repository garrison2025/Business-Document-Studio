// Allocate credits against the immutable original invoice, not new prices or
// current tax rates. Every cumulative allocation is rounded to currency minor
// units; the final credited quantity therefore consumes exactly the original
// line net and tax, including its share of the original document discount.
import {invoice} from "./calculations.mjs";
const precisions={USD:2,EUR:2,GBP:2,CAD:2,AUD:2,JPY:0,KWD:3};
const scale=1000000n;
function quantity(v){
 if(typeof v!=="string"||v.length>25||!/^(?:\d+\.?\d{0,6}|\.\d{1,6})$/.test(v))throw Error("Invalid credit quantity");
 const [a,b=""]=v.split(".");return BigInt(a||"0")*scale+BigInt(b.padEnd(6,"0"));
}
function minor(v,p){const [a,b=""]=v.split(".");return BigInt(a)*10n**BigInt(p)+BigInt(b.padEnd(p,"0")||"0")}
function fmt(n,p){const f=10n**BigInt(p);return String(n/f)+(p?"."+String(n%f).padStart(p,"0"):"")}
function qty(n){return fmt(n,6).replace(/\.?0+$/,"")||"0"}
const share=(value,q,full)=>(value*q*2n+full)/(full*2n);
export function originalCreditLines(record){
 if(!record||record.status!=="issued"||record.voidInfo||record.kind!=="invoice"||record.industryInput?.mode==="progress")throw Error("An issued non-void itemized invoice is required");
 const d=record.document,p=precisions[d?.currency];
 if(p===undefined||!Array.isArray(d.lines)||!d.lines.length)throw Error("Invalid invoice currency or lines");
 const t=invoice({lines:d.lines,discount:d.discount,shipping:d.shipping,shipping_rate:d.shippingRate,inclusive:d.inclusive,dp:p,details:true});
 // Shipping is not an invoice item and is not included in quantity credits.
 return {currency:d.currency,precision:p,inclusive:d.inclusive,total:t.total,lines:d.lines.map((l,i)=>({id:l.id??String(i).padStart(4,"0"),description:l.description,quantity:l.quantity,price:l.price,taxRate:l.taxRate,net:t.line_net[i],tax:t.line_tax[i]}))};
}
// prior is a replayed quantity balance (not arbitrary user-supplied credit
// amounts). Persistence must obtain it from validated confirmed events.
export function planLinkedCredit(record,requests,prior=[]){
 const original=originalCreditLines(record),p=original.precision,zero=0n;
 if(!Array.isArray(requests)||!requests.length||requests.length>original.lines.length||!Array.isArray(prior)||prior.length>original.lines.length)throw Error("Select original invoice items");
 const byId=new Map(original.lines.map(l=>[l.id,l])),used=new Map(),seen=new Set();
 for(const v of prior){const l=byId.get(v?.id),q=quantity(v?.quantity);if(!l||used.has(v.id)||q>quantity(l.quantity))throw Error("Invalid prior credit quantities");used.set(v.id,q)}
 let net=zero,tax=zero,total=zero;
 const items=requests.map(v=>{
  const l=byId.get(v?.id),q=quantity(v?.quantity);
  if(!l||seen.has(v.id)||q<=zero)throw Error("Select each original item once with a positive quantity");
  seen.add(v.id);
  const full=quantity(l.quantity),before=used.get(v.id)||zero,after=before+q;
  if(after>full)throw Error("Credit quantity exceeds the remaining original quantity");
  const n=share(minor(l.net,p),after,full)-share(minor(l.net,p),before,full);
  const t=share(minor(l.tax,p),after,full)-share(minor(l.tax,p),before,full);
  const a=n+(original.inclusive?zero:t);
  net+=n;tax+=t;total+=a;used.set(v.id,after);
  return {id:l.id,description:l.description,quantity:qty(q),unitPrice:l.price,taxRate:l.taxRate,net:fmt(n,p),tax:fmt(t,p),amount:fmt(a,p)};
 });
 if(total<=zero)throw Error("Selected items have no creditable monetary value");
 return {sourceDocumentId:record.id,currency:original.currency,inclusive:original.inclusive,items,net:fmt(net,p),tax:fmt(tax,p),amount:fmt(total,p),prior:[...used].map(([id,q])=>({id,quantity:qty(q)}))};
}
// Replay immutable ledger order to derive available quantities. Until quantity-
// specific reversals exist, reverse only the latest active item credit in full.
// Mixing legacy amount credits with line credits would make the original line
// balances unknowable and is deliberately prohibited.
export function replayLinkedCredits(record,events){
 if(!Array.isArray(events)||events.length>10000)throw Error("Invalid credit history");
 let prior=[],active=[],history=[],itemized=false,manual=false;
 const all=new Set();
 for(const e of events){
  if(e.kind!=="credit"&&e.linkedItems!==undefined)throw Error("Only credit events may contain linked items");
  if(e.kind==="credit"){
   if(all.has(e.id))throw Error("Duplicate credit identity");all.add(e.id);
   if(e.linkedItems===undefined){manual=true;if(itemized)throw Error("Cannot mix amount and linked item credits");continue}
   if(manual)throw Error("Cannot mix amount and linked item credits");
   if(e.confirmed!==true||e.currency!==record.document.currency)throw Error("Invalid linked credit event");
   const plan=planLinkedCredit(record,e.linkedItems,prior);
   const p=precisions[plan.currency];
   if(typeof e.amount!=="string"||!/^\d+(?:\.\d+)?$/.test(e.amount)||minor(e.amount,p)!==minor(plan.amount,p)||e.amount!==plan.amount)throw Error("Linked credit amount differs from original invoice allocation");
   active.push({id:e.id,amount:plan.amount,prior,plan});history.push({id:e.id,plan});prior=plan.prior;itemized=true;
  }else if(e.kind==="credit-reversal"&&itemized){
   const latest=active.at(-1);
   const p=precisions[record.document.currency],valid=typeof e.amount==="string"&&/^\d+(?:\.\d+)?$/.test(e.amount)&&(e.amount.split(".")[1]||"").length<=p;
   if(e.confirmed!==true||!latest||e.reversesId!==latest.id||!valid||minor(e.amount,p)!==minor(latest.amount,p))throw Error("Reverse the latest linked item credit in full");
   prior=latest.prior;active.pop();
  }
 }
 return {prior,active:active.map(x=>({id:x.id,plan:x.plan})),history,itemized,manual};
}


// Bind to the actual issued tracker entry, not just an arbitrary invoice with
// the same amount. All callers must use the current document in the same tx.
export function assertLinkedSource(tracker,record){
 const {total,currency}=originalCreditLines(record),d=record.document;
 if(tracker.status!=="issued"||tracker.sourceDocumentId!==record.id||tracker.sourceRoot!==record.rootId||record.trackerId!==tracker.id||tracker.total!==total||tracker.currency!==currency||tracker.number!==d.number.trim()||tracker.business!==d.business.trim()||tracker.customer!==d.customer.trim()||tracker.issueDate!==d.issueDate||tracker.dueDate!==d.dueDate)throw Error("Linked credit original invoice does not match its tracker record");
}
export function hasLinkedCredits(record){return record.events.some(e=>e.linkedItems!==undefined)}
export function linkedCreditRequests(values){
 if(!Array.isArray(values)||!values.length||values.length>1000)throw Error("Select original credit items");
 return values.map(v=>{
  if(!v||typeof v!=="object"||Array.isArray(v)||Object.keys(v).length!==2||!Object.hasOwn(v,"id")||!Object.hasOwn(v,"quantity")||typeof v.id!=="string"||!v.id||v.id.length>100||quantity(v.quantity)<=0n)throw Error("Invalid linked credit item");
  return {id:v.id,quantity:qty(quantity(v.quantity))};
 });
}

export function availableLinkedLines(tracker,record){
 assertLinkedSource(tracker,record);
 const original=originalCreditLines(record),history=replayLinkedCredits(record,tracker.events);
 if(history.manual)throw Error("Existing amount-only credits prevent linked item credits");
 const used=new Map(history.prior.map(x=>[x.id,quantity(x.quantity)]));
 return original.lines.map(l=>({...l,remaining:qty(quantity(l.quantity)-(used.get(l.id)||0n))}));
}

import {logoData} from "./document-logo.mjs";
import {compileOperation,units,fmt} from "./operations.mjs";
import {dueDate} from "./calculations.mjs";
const id=v=>{if(typeof v!=="string"||!/^[A-Za-z0-9_-]{1,100}$/.test(v))throw Error("Invalid operation ID");return v};
const str=(v,n)=>{if(typeof v!=="string"||v.length>n)throw Error("Invalid operation field");return v.trim()};
function canonicalInput(input,asOf,status="draft"){
 if(!input||!["purchase","proforma","delivery"].includes(input.kind)||typeof input.inclusive!=="boolean"||!Array.isArray(input.lines)||!input.lines.length||input.lines.length>500)throw Error("Invalid operation input");
 const d={kind:input.kind};
 for(const [k,n] of Object.entries({number:64,from:160,to:160,date:10,reference:120,address:500,notes:5000}))d[k]=str(input[k],n);
 d.approver=str(input.approver??"",160);d.deliveryTerms=str(input.deliveryTerms??"",500);
 d.target=d.kind==="delivery"?d.date:str(input.target,10);d.currency=d.kind==="delivery"?"USD":str(input.currency,3);
 for(const k of ["discount","shipping","shippingRate"])d[k]=d.kind==="delivery"?"0":str(input[k],25);
 d.inclusive=d.kind==="delivery"?false:input.inclusive;
 d.confirmed=d.kind==="delivery"&&status==="dispatched";
 if(input.logo!==undefined){logoData(input.logo);d.logo=input.logo}
 d.lines=input.lines.map(l=>Object.fromEntries([["description",500],...(d.kind==="delivery"?[["ordered",25],["prior",25],["delivered",25]]:[["quantity",25],["price",25],["taxRate",25]])].map(([k,n])=>[k,str(l?.[k],n)])));
 if(status!=="draft"&&!d.number)throw Error("Assign a document number before confirming.");
 if(status==="approved"&&(!d.approver||d.kind!=="purchase"||d.date>asOf))throw Error("Enter the approving person and confirm an actual purchase order on or before today.");
 if(status==="dispatched"&&d.kind!=="delivery")throw Error("Invalid dispatch state");
 const c=compileOperation({...d,number:d.number||"UNNUMBERED DRAFT"},asOf,{draft:d.kind==="delivery"&&status==="draft"});
 return {input:d,compiled:c};
}
const numberKey=d=>d.number?JSON.stringify([d.kind,d.from.normalize("NFKC").toLowerCase(),d.number.normalize("NFKC").toLowerCase()]):null;
function canonicalRecord(raw,asOf){
 if(!raw||!["draft","approved","dispatched"].includes(raw.status)||!Number.isSafeInteger(raw.revision)||raw.revision<0||raw.revision>=Number.MAX_SAFE_INTEGER-1)throw Error("Invalid operation state");
 const input=canonicalInput(raw.input,asOf,raw.status).input;
 const r={id:id(raw.id),status:raw.status,revision:raw.revision,input,sourceId:raw.sourceId===null?null:id(raw.sourceId),sequence:raw.sequence};
 if(r.sourceId===null){if(r.sequence!==null)throw Error("Invalid standalone operation sequence")}else if(r.sourceId===r.id||input.kind!=="delivery"||!Number.isSafeInteger(r.sequence)||r.sequence<1)throw Error("Invalid linked delivery identity");
 if(r.status!=="draft"&&r.revision<1)throw Error("Invalid confirmed operation revision");
 return r;
}
function validateOperations(records,asOf){
 if(!Array.isArray(records)||records.length>5000)throw Error("Too many operation records");
 const rows=records.map(r=>canonicalRecord(r,asOf)),byId=new Map(),numbers=new Set(),groups=new Map();
 for(const r of rows){
  const key=numberKey(r.input);if(byId.has(r.id)||key&&numbers.has(key))throw Error("Operation ID or document number already exists");byId.set(r.id,r);if(key)numbers.add(key);
  if(r.sourceId){if(!groups.has(r.sourceId))groups.set(r.sourceId,[]);groups.get(r.sourceId).push(r)}
 }
 for(const [sourceId,deliveries] of groups){
  const source=byId.get(sourceId);
  if(!source||source.status!=="approved"||source.input.kind!=="purchase")throw Error("Missing approved purchase order");
  const s=source.input,prior=s.lines.map(()=>0n);let previousDate=s.date,unfinished=false;
  deliveries.sort((a,b)=>a.sequence-b.sequence);
  for(let i=0;i<deliveries.length;i++){
   const r=deliveries[i],d=r.input;
   if(unfinished||r.sequence!==i+1||d.from!==s.to||d.to!==s.from||d.reference!==s.number||d.address!==s.address||d.lines.length!==s.lines.length||d.date<previousDate)throw Error("Invalid linked delivery sequence or purchase order details");
   for(let j=0;j<d.lines.length;j++){
    const x=d.lines[j],o=s.lines[j];
    if(x.description!==o.description||units(x.ordered)!==units(o.quantity)||units(x.prior)!==prior[j])throw Error("Linked quantities differ from purchase order or dispatch history");
    if(r.status==="dispatched")prior[j]+=units(x.delivered);
   }
   if(r.status==="draft")unfinished=true;
   else if(r.status!=="dispatched")throw Error("Invalid linked delivery state");
   previousDate=d.date;
  }
 }
 return rows;
}
function saveOperationRecord(records,active,input,asOf,newId){
 const rows=validateOperations(records,asOf);
 let next;
 if(active){
  const old=rows.find(r=>r.id===active.id);if(!old||old.revision!==active.revision)throw Error("Operation changed in another tab. Reopen it first.");
  if(old.status!=="draft")throw Error("Confirmed operations are read-only.");
  const d=canonicalInput(input,asOf).input;if(d.kind!==old.input.kind)throw Error("Start a new document to change type.");
  next={...old,input:d,revision:old.revision+1};
 }else{if(rows.some(r=>r.id===newId))throw Error("Operation ID already exists");next={id:id(newId),status:"draft",revision:0,input:canonicalInput(input,asOf).input,sourceId:null,sequence:null}}
 validateOperations([...rows.filter(r=>r.id!==next.id),next],asOf);return next;
}
function confirmOperation(records,active,asOf){
 const rows=validateOperations(records,asOf),old=rows.find(r=>r.id===active.id);
 if(!old||old.revision!==active.revision||old.status!=="draft")throw Error("Reopen the current draft before confirming.");
 const status=old.input.kind==="purchase"?"approved":old.input.kind==="delivery"?"dispatched":null;
 if(!status)throw Error("Proforma invoices are provisional only.");
 const next={...old,status,revision:old.revision+1,input:canonicalInput(old.input,asOf,status).input};
 validateOperations([...rows.filter(r=>r.id!==next.id),next],asOf);return next;
}
function newLinkedDelivery(records,active,newId,asOf){
 const rows=validateOperations(records,asOf),source=rows.find(r=>r.id===active.id);
 if(!source||source.revision!==active.revision||source.status!=="approved"||source.input.kind!=="purchase")throw Error("Approve and reopen the purchase order first.");
 const existing=rows.filter(r=>r.sourceId===source.id).sort((a,b)=>a.sequence-b.sequence);
 if(existing.some(r=>r.status==="draft"))throw Error("An unconfirmed delivery draft already exists. Open it first.");
 const s=source.input,prior=s.lines.map((_,j)=>existing.reduce((n,r)=>n+units(r.input.lines[j].delivered),0n));
 if(s.lines.every((l,j)=>units(l.quantity)===prior[j]))throw Error("All ordered quantities are already dispatched.");
 const date=asOf, d={...s,kind:"delivery",number:"",from:s.to,to:s.from,reference:s.number,date,target:date,notes:"",approver:"",confirmed:false,lines:s.lines.map((l,j)=>({description:l.description,ordered:l.quantity,prior:fmt(prior[j]),delivered:"0"}))};
 delete d.logo; // Delivery reverses the parties; do not reuse the purchaser logo.
 const next={id:id(newId),status:"draft",revision:0,input:canonicalInput(d,asOf).input,sourceId:source.id,sequence:existing.length+1};
 validateOperations([...rows,next],asOf);return next;
}
function copyOperation(records,active,newId,asOf){
 const rows=validateOperations(records,asOf),old=rows.find(r=>r.id===active.id);if(!old||old.revision!==active.revision)throw Error("Operation changed in another tab.");
 if(old.input.kind==="delivery")throw Error("Delivery records cannot be copied as actual dispatches.");
 const d={...old.input,number:"",date:asOf,target:dueDate({date:asOf,net_days:30}),approver:""};
 return saveOperationRecord(rows,null,d,asOf,newId);
}
function deleteOperationRecord(records,active,asOf){
 const rows=validateOperations(records,asOf),old=rows.find(r=>r.id===active.id);if(!old||old.revision!==active.revision||old.status!=="draft")throw Error("Only the current unconfirmed draft can be deleted.");
 return validateOperations(rows.filter(r=>r.id!==old.id),asOf);
}
export {canonicalInput,validateOperations,saveOperationRecord,confirmOperation,newLinkedDelivery,copyOperation,deleteOperationRecord};

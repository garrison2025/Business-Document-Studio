import {quantityShare,accepted,available,buildInvoice,sameAccount,usesQuote} from "./core/billing.mjs";
import {amount,format} from "./core/ledger.mjs";
import {calculate} from "./core/documents.mjs";
import {quoteUseSelection} from "./core/quote-lifecycle.mjs";
import {postBilling} from "./document-store.mjs";

function element(tag,text,parent){
 const e=document.createElement(tag);
 if(text)e.textContent=text;
 parent.append(e);
 return e;
}
function button(parent,label,fn){
 const e=element("button",label,parent);
 e.type="button";e.onclick=fn;return e;
}
function field(parent,title,type="text"){
 const label=element("label",title,parent),input=element("input",null,label);
 input.type=type;
 if(type==="text")input.inputMode="decimal";
 return input;
}
export function mountBilling(anchor,{today,run,refresh,open,go,message}){
 const panel=document.createElement("details");
 panel.id="splitBilling";panel.hidden=true;anchor.before(panel);
 const summary=element("summary","Split or combine invoices",panel);
 const body=element("section",null,panel);
 let last,library;
 return (record,docs,dirty,busy)=>{
  const source=record&&accepted(record);
  panel.hidden=!record?.billing&&(!source||record.workOrder&&record.workOrder.status!=="completed"||
   docs.some(r=>r.kind==="invoice"&&r.rootId===record.rootId));
  body.inert=busy||dirty;
  if(panel.hidden){last=null;return}
  if(last===record&&library===docs)return;
  last=record;library=docs;body.replaceChildren();
  summary.textContent=source?"Split or combine invoices · Deposits":"Source quotes & allocations";
  if(!source){
   for(const b of record.billing){
    const q=docs.find(x=>x.id===b.source);
    if(!q)continue;
    const {rows,dp}=available(q,docs);
    button(body,"Open "+q.document.number+" · Revision "+b.revision,()=>go(q.id));
    for(const e of b.entries)element("p",rows.find(x=>x.key===e.key).description+" · "+q.document.currency+" "+format(amount(e.value,dp),dp),body);
    if(amount(b.deposit,dp))element("p","Deposit "+q.fund.reference+" · "+b.deposit,body);
   }
   return;
  }
  const choices=[],currency=record.document.currency;
  const eligible=q=>accepted(q)&&q.id!==record.id&&sameAccount(record.document,q.document)&&
    q.document.inclusive===record.document.inclusive&&(!q.workOrder||q.workOrder.status==="completed")&&
    !docs.some(r=>r.kind==="invoice"&&r.rootId===q.rootId);
  element("p","Enter amounts after discounts and before tax. Shipping is separate. Tax is recalculated on this invoice. A saved draft reserves its amounts until issued or discarded.",body);
  const sources=element("div",null,body);
  function add(q){
   const {rows,dp,funds}=available(q,docs),money=n=>format(n,dp);
   const box=element("section",null,sources);
   element("strong",q.document.number+" · "+q.document.customer+" · "+currency+(q.workOrder?" · "+q.workOrder.number:""),box);
   const sum=k=>money(rows.reduce((n,r)=>n+r[k],0n));
   element("p","Issued "+sum("issued")+" · Drafts "+sum("draft")+" · Cancelled "+sum("cancelled")+" · Available "+sum("left"),box);
   for(const r of docs.filter(r=>usesQuote(r,q.id))){
    const b=r.billing.find(b=>b.source===q.id);
    button(box,(r.document.number||"Unnumbered")+" · "+(r.voidInfo?"Void":r.status)+" · "+money(b.entries.reduce((n,e)=>n+amount(e.value,dp),0n)),()=>go(r.id));
   }
   const inputs=rows.map(r=>{
    const input=field(box,r.description+" · "+r.rate+"% tax · "+money(r.left)+" left");
    input.placeholder="0";input.disabled=!r.left;input.dataset.line=r.key;
    if(r.left&&r.key!=="@shipping"&&Number(r.quantity)>1){
     const qty=field(box,"Calculate by quantity (original "+r.quantity+")");
     qty.placeholder="Optional";
     qty.oninput=()=>{
      try{input.value=qty.value?quantityShare(r,qty.value.trim(),dp):"";qty.setCustomValidity("")}
      catch(e){input.value="";qty.setCustomValidity(e.message);qty.reportValidity()}
     };
     input.oninput=()=>{qty.value="";qty.setCustomValidity("")};
     return {r,input,qty};
    }
    return {r,input};
   });
   button(box,"Use remaining amounts",()=>{for(const {input,r,qty} of inputs){input.value=r.left?money(r.left):"";if(qty){qty.value="";qty.setCustomValidity("")}}preview()});
   let payment;
   if(q.fund){
    payment=field(box,"Apply deposit "+q.fund.reference+" · "+money(funds)+" available");
    payment.disabled=!funds;payment.placeholder="0";payment.dataset.deposit="true";
   }
   const choice={q,read(){
    if(inputs.some(x=>x.qty&&!x.qty.validity.valid))throw Error("Review the quantity.");
    const entries=inputs.filter(({input})=>input.value.trim()&&amount(input.value.trim(),dp)>0n)
     .map(({r,input,qty})=>({key:r.key,value:money(amount(input.value.trim(),dp)),...(qty?.value?{quantity:qty.value.trim()}:{})}));
    return {source:q.id,revision:q.revision,workRevision:q.workOrder?.revision??null,entries,
     deposit:money(amount(payment?.value.trim()||"0",dp)),fundId:q.fund?.id??null};
   }};
   choices.push(choice);
   if(q!==record)button(box,"Remove quote",()=>{choices.splice(choices.indexOf(choice),1);box.remove();preview()});
  }
  add(record);
  const other=docs.filter(eligible);
  if(other.length){
   const select=element("select",null,body);select.setAttribute("aria-label","Add another accepted quote");
   select.add(new Option("Combine another quote…",""));
   for(const q of other)select.add(new Option(q.document.number+" · "+q.document.customer,q.id));
   select.onchange=()=>{const q=other.find(r=>r.id===select.value);if(q&&!choices.some(c=>c.q===q))add(q);select.value="";preview()};
  }
  const status=element("p",null,body);status.setAttribute("role","status");
  const operation=crypto.randomUUID();
  function review(){
   const links=choices.map(c=>c.read()),day=today(),draft=buildInvoice(docs,links,operation,day);
   for(const {q} of choices)available(q,[...docs,draft]);
   const totals=calculate(draft.document),{dp}=available(record,docs);
   const paid=links.reduce((n,b)=>n+amount(b.deposit,dp),0n);
   return {links,day,label:currency+" · Tax "+totals.tax+" · Total "+totals.total+" · Deposit "+format(paid,dp)+" · Due "+format(amount(totals.total,dp)-paid,dp)};
  }
  const save=button(body,"Reserve invoice draft",()=>run(async()=>{
   const {links,day,label}=review(),reviews=new Map();
   if(!confirm(label+"\nReserve these amounts? This does not issue an invoice."))return;
   for(const {q} of choices)if(q.document.dueDate<day){
    const selection=quoteUseSelection(q,"direct-invoice","Confirm quote "+q.document.number,confirm,today);
    if(!selection)return;
    reviews.set(q.id,selection.review);
   }
   const invoice=await postBilling({action:"reserve",links,id:operation,reviews},day);
   await refresh();open(invoice);message("Invoice reserved. Add a number, check the dates and save before issuing.");
  },e=>{if(e)status.textContent=e}));
  save.id="reserveBilling";
  function preview(){
   try{status.textContent=review().label;save.disabled=false}
   catch(e){status.textContent=e.message;save.disabled=true}
  }
  sources.oninput=preview;preview();
  const actions=element("details",null,body);
  element("summary","Manage "+record.document.number,actions);
  const feedback=element("p",null,actions);feedback.setAttribute("role","status");
  function update(getRequest){
   run(async()=>{
    const request=getRequest();if(!request)return;
    const saved=await postBilling({...request,id:record.id,revision:record.revision,workRevision:record.workOrder?.revision},today());
    await refresh();open(saved);message("Saved. Review the updated balances.");
   },e=>feedback.textContent=e);
  }
  if(!record.fund){
   const value=field(actions,"Deposit received ("+currency+")"),ref=field(actions,"Payment reference"),method=field(actions,"Payment method"),date=field(actions,"Received on","date");
   ref.inputMode=method.inputMode="text";date.value=today();
   button(actions,"Record confirmed deposit",()=>update(()=>confirm("Record this received payment once? Do not also enter it in the tracker.")?
    {action:"fund",fund:{amount:value.value.trim(),reference:ref.value.trim(),method:method.value.trim(),date:date.value}}:null));
  }
  if(record.fund){
   for(const r of record.fund.refunds||[])element("p",r.date+" · Refunded "+r.value+" · "+r.reference,actions);
   const value=field(actions,"Refund from unallocated deposit"),reference=field(actions,"Refund reference");
   reference.inputMode="text";
   button(actions,"Record confirmed refund",()=>update(()=>confirm("Record an actual refund from the unallocated balance? For payments on issued invoices, use the tracker.")?
    {action:"refund",value:value.value.trim(),reference:reference.value.trim(),fundId:record.fund.id}:null));
  }
  for(const r of record.cancellations||[])element("p",r.date+" · Cancelled "+r.value+" · "+r.reason,actions);
  const reason=field(actions,"Reason for cancelling unbilled amounts");reason.inputMode="text";
  button(actions,"Cancel selected amounts",()=>update(()=>{
   const entries=choices[0].read().entries;
   if(!entries.length)throw Error("Enter the amounts to cancel above.");
   return confirm("Permanently cancel "+currency+" "+entries.map(e=>e.value).join(" + ")+" on "+record.document.number+" only?")?{action:"cancel",entries,reason:reason.value.trim()}:null;
  }));
 };
}

import {quoteBillingOverview,quoteComparison} from "./core/documents.mjs";

function element(tag,text){
 const node=document.createElement(tag);
 if(text!==undefined)node.textContent=text;
 return node;
}
function comparisonRow(item){
 const row=element("div");
 row.className="quote-amount-row";
 const label=element("strong",item.name);
 const delta=element("span",item.direction+(item.direction==="Equal"?"":" "+item.difference));
 if(item.direction==="Over")delta.className="quote-over";
 row.append(label,delta,element("span","Quote "+item.quote),element("span","Invoice "+item.invoice));
 return row;
}
function usageRow(item){
 const row=element("div");
 row.className="quote-amount-row";
 const over=/[1-9]/.test(item.excess);
 const difference=element("strong",over?"Over "+item.excess:"Unbilled "+item.remaining);
 if(over)difference.className="quote-over";
 row.append(element("strong",item.name),difference,element("span","Quoted "+item.quoted),
  element("span","Issued "+item.issued),element("span","Draft reserved "+item.reserved));
 return row;
}
function showUsage(title,body,overview,link){
 const {state,currency,number,id,over,summary,lines}=overview;
 title.textContent=(over?"Check billing limits":"Quote billing")+" · "+currency;
 if(id)link(id,state==="void"?"void invoice":state==="draft"?"invoice draft":"issued invoice",number);
 if(state==="void"){
  body.append(element("p","The linked invoice was voided. Review the original record. This workflow cannot issue a replacement automatically."));
  return;
 }
 body.append(element("p","Saved amounts after discounts, before tax. Payments and credits do not change the billed amounts."),
  ...summary.map(usageRow));
 if(id)body.append(element("p","Only one linked invoice is supported. Unbilled amounts cannot be invoiced separately in this workflow."));
 if(over)body.append(element("p","Check each limit separately. Unused amounts cannot offset an excess on a different line or shipping."));
 if(lines.length)body.append(element("strong","Original quote lines"),...lines.map(usageRow));
 else body.append(element("p","Totals only. Individual lines cannot be matched without stable line IDs."));
}
export function mountQuoteReview(anchor,select,open,openSavedById){
 const panel=element("details"),title=element("summary"),warning=element("p"),body=element("div");
 panel.id="quoteAmountReview";panel.className="quote-amount-review";panel.hidden=true;
 warning.textContent="Unsaved edits are excluded. Save this draft to update the comparison.";
 warning.className="quote-over";
 panel.append(title,warning,body);anchor.after(panel);
 function link(id,label,number){
  const button=element("button","Open "+label+(number?" · "+number:""));
  button.type="button";
  button.onclick=()=>{
   if(open.disabled||select.disabled)return;
   if(!Array.from(select.options).some(o=>o.value===id)){
    button.textContent="Reopen the current document to refresh this link";button.disabled=true;return;
   }
   // Only the editor changes the selection after confirmation and a fresh read.
   openSavedById(id);
  };
  body.append(button);
 }
 let previous,original;
 return (record,records,dirty)=>{
  const isQuote=record?.kind==="quote";
  const source=isQuote?records:record?.kind==="invoice"&&record.sourceDocumentId?
   records.find(r=>r.id===record.sourceDocumentId):null;
  warning.hidden=!dirty;
  if(record===previous&&source===original)return;
  if(record?.id!==previous?.id)panel.open=false;
  previous=record;original=source;
  panel.hidden=true;body.replaceChildren();
  if(!source||record.voidInfo)return;
  try{
   if(isQuote){
    const overview=quoteBillingOverview(record,records);
    if(!overview)return;
    showUsage(title,body,overview,link);panel.hidden=false;return;
   }
   const review=quoteComparison(record,source);
   if(!review)return;
   title.textContent=(review.over?"Over quote limit":"Compare with quote")+" · "+(review.number||"Unnumbered")+" · "+review.currency;
   link(source.id,"accepted quote",review.number);
   body.append(element("p",record.status==="issued"?"Issued invoice compared with the accepted quote.":"Saved draft compared with the accepted quote."),
    ...review.summary.map(comparisonRow),
    element("p","Net amounts exclude tax and include discounts. A lower amount does not authorize a second invoice."));
   if(review.stable){
    body.append(element("strong","Net charges by original line"),...review.lines.map(comparisonRow));
   }else body.append(element("p","Totals only. This quote has no stable line IDs to verify individual charges."));
  }catch(error){
   title.textContent="Quote comparison unavailable";
   body.append(element("p",error.message));
  }
  panel.hidden=false;
 };
}

import {quoteComparison} from "./core/documents.mjs";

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
export function mountQuoteReview(anchor){
 const panel=element("details"),title=element("summary"),warning=element("p"),body=element("div");
 panel.id="quoteAmountReview";panel.className="quote-amount-review";panel.hidden=true;
 warning.textContent="Unsaved edits are excluded. Save this draft to update the comparison.";
 warning.className="quote-over";
 panel.append(title,warning,body);anchor.after(panel);
 let previous,original;
 return (record,records,dirty)=>{
  const source=record?.kind==="invoice"&&record.sourceDocumentId?
   records.find(r=>r.id===record.sourceDocumentId):null;
  warning.hidden=!dirty;
  if(record===previous&&source===original)return;
  if(record?.id!==previous?.id)panel.open=false;
  previous=record;original=source;
  panel.hidden=true;body.replaceChildren();
  if(!source||record.voidInfo)return;
  try{
   const review=quoteComparison(record,source);
   if(!review)return;
   title.textContent=(review.over?"Over quote limit":"Compare with quote")+" · "+(review.number||"Unnumbered")+" · "+review.currency;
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

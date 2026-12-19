import {formulaCompatible,makeFormulaXlsx} from './exports.mjs';
import {industryRows} from './core/industry.mjs';

const eligible=new Set(['/invoice/landscaping/','/quote/landscaping/']);
const unavailable='Quantity sources, line discounts, or precision are not supported by the landscaping formula workbook. Use Excel snapshot.';
export const offersLandscapingFormula=path=>eligible.has(path);

function chunked(rows){return rows.flatMap(([label,input])=>{
 const raw=String(input??'');
 const lines=raw.split(/\r?\n/).flatMap(part=>part.match(/[\s\S]{1,110}/gu)??['']);
 return lines.map((value,i)=>[i?label+' (continued)':label,value]);
});}
export function landscapingWorkbook(current,logo){
 if(!offersLandscapingFormula(current?.path)||current.industry!=='landscaping'||current.progress||current.status==='void'||!Array.isArray(current.lines)||
    current.lines.some(x=>x.source!=='manual'||Number(x.lineDiscount||'0')!==0))throw Error(unavailable);
 const d={
  kind:current.kind,currency:current.currency,style:'classic',
  business:current.business,customer:current.customer,number:current.number,issueDate:current.date,dueDate:current.target,
  discount:current.discount,shipping:'0',shippingRate:'0',inclusive:current.inclusive,notes:'',
  ...(logo?{logo}:{}),lines:current.lines.map(({description,quantity,price,taxRate,unit,category})=>({
   description:description+' ['+category+' · '+unit+']',quantity,price,taxRate
  }))
 };
 if(!formulaCompatible(d))throw Error(unavailable);
 const r=industryRows(current),detail=chunked([...r.rows.slice(7),
  ...(r.notes?[['Original notes',r.notes]]:[]),
  ['Source notice',r.notice],['File purpose','Editable local working copy. Changes do not update any issued invoice, quote acceptance, or payment record.']
 ]);
 return makeFormulaXlsx(d,current.totals,{landscaping:{title:current.title.toUpperCase(),details:detail}});
}

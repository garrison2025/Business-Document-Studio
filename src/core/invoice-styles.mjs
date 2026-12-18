import {templates} from "./templates.mjs";

// The twelve original invoice designs. Quote/estimate retain the three
// existing shared styles; template example fields are not document data.
const sharedIds=["classic","modern","minimal"];
const classicLines={classic:"D9E1EA",modern:"D4E8E4",minimal:"E2E8F0"};
const advanced={
 corporate:{line:"B9CADC",border:9,titleSize:38,band:"F2F6FB"},
 elegant:{line:"D5C5B4",border:5,titleSize:42,band:"F6F0E8"},
 professional:{line:"BCD0DF",border:5,titleSize:35,band:"E8EEF4"},
 contractor:{line:"D7BB92",border:10,titleSize:37,band:"FAF1DF"},
 service:{line:"A4CBB9",border:8,titleSize:35,band:"E5F2EC"},
 compact:{line:"B8C6D6",border:5,titleSize:32,band:"E8EDF2"},
 letterhead:{line:"8EA6BF",border:12,titleSize:40,band:"EDF2F7"},
 itemized:{line:"86A4BC",border:11,titleSize:34,band:"E8F0F6"},
 "print-friendly":{line:"9B9B9B",border:2,titleSize:33,band:"FFFFFF"}
};
const known=new Map(templates.map(({id,name,ink,fill,align,density})=>[id,Object.freeze({
 id,name,ink,fill,align,density,...(advanced[id]||{line:classicLines[id],border:6,titleSize:36,band:fill})
})]));
export const invoiceStyles=Object.freeze([...known.values()]);
const shared=Object.freeze(sharedIds.map(id=>known.get(id)));
const none=Object.freeze([]);
export function stylesForDocument(kind){return kind==="invoice"?invoiceStyles:kind==="estimate"||kind==="quote"?shared:none}
export function isDocumentStyle(kind,id){return stylesForDocument(kind).some(style=>style.id===id)}
export function documentStyle(kind,id){return (isDocumentStyle(kind,id)?known.get(id):known.get("classic"))}
export function isAdvancedStyle(id){return Object.hasOwn(advanced,id)}

export function makeInvoiceStyleCss(){
 return invoiceStyles.filter(s=>isAdvancedStyle(s.id)).map(s=>{
  const css='#paper[data-invoice-design="'+s.id+'"]',pad=s.density==="compact"?"5px":s.density==="airy"?"11px":"8px";
  return [
   css+' {color:#182438;background:#fff;border-color:#'+s.line+'}',
   css+' .paperhead {text-align:'+s.align+';border-bottom:'+s.border/4+'px solid #'+s.ink+'}',
   css+' .paperhead .right {text-align:'+s.align+'}',
   css+' .paperhead #pvKind {color:#'+s.ink+';font-size:'+s.titleSize/2+'px}',
   css+' table {border-color:#'+s.line+'}',
   css+' th {color:#'+s.ink+';background:#'+s.fill+';border-color:#'+s.line+'}',
   css+' :is(th,td) {padding-block:'+pad+'}',
   css+' #totals div:last-child {color:#'+s.ink+';background:#'+s.band+';border-top:1px solid #'+s.line+'}',
  ].join('\n');
 }).join('\n');
}

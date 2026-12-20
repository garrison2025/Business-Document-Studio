// Road-freight document only. No ledger, payment, inventory or carrier issuance side effects.
const PACKAGING=["box","pallet","crate","drum","bag","bundle","piece","other"];
const UNITS=["lb","kg"], MODES=["per-unit","line-total"];
const partyKeys=["name","address","contact"];
const fields=["reference","origin","destination","instructions","shipperSignature","carrierSignature","receiverSignature"];
const fail=(field,message)=>{throw new Error(field+": "+message)};
function clean(v,field,max=300,required=false){
 if(typeof v!=="string"||v.length>max||/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(v))fail(field,"invalid text");
 const t=v.trim();if(required&&!t)fail(field,"required");return t;
}
function date(v,field,required=false){
 const t=clean(v,field,10,required);
 if(t&&(!/^\d{4}-\d{2}-\d{2}$/.test(t)||Number.isNaN(Date.parse(t))||new Date(t).toISOString().slice(0,10)!==t))fail(field,"invalid date");
 return t;
}
function enumValue(v,choices,field){if(!choices.includes(v))fail(field,"choose a valid option");return v}
function party(v,field){if(!v||typeof v!=="object"||Array.isArray(v))fail(field,"required");return Object.fromEntries(partyKeys.map(k=>[k,clean(v[k]??"",field+"."+k,k==="address"?500:160,k==="name")]))}
function quantity(v,field){
 if(typeof v!=="string"||!/^\d{1,6}$/.test(v)||BigInt(v)<=0n)fail(field,"enter a positive whole number up to 999999");
 return BigInt(v);
}
function weight(v,field){
 if(typeof v!=="string"||!/^\d{1,7}(?:\.\d{1,3})?$/.test(v))fail(field,"enter positive weight with up to 3 decimals");
 const [whole,fraction=""]=v.split("."),n=BigInt(whole)*1000n+BigInt(fraction.padEnd(3,"0"));
 if(n<=0n)fail(field,"weight must be positive");return n;
}
export function formatWeight(n){const s=n.toString().padStart(4,"0");return s.slice(0,-3)+(s.slice(-3).replace(/0+$/,"")?"."+s.slice(-3).replace(/0+$/,""):"")}
export function normalizeBol(input){
 if(!input||input.kind!=="bol"||input.schema!==1)fail("document","invalid BOL schema");
 const {cargoLines}=input;
 if(!Array.isArray(cargoLines)||cargoLines.length<1||cargoLines.length>250)fail("cargoLines","enter between 1 and 250 cargo lines");
 const out={kind:"bol",schema:1,number:clean(input.number,"number",80,true),date:date(input.date,"date",true),shipperSnapshot:party(input.shipperSnapshot,"shipper"),consigneeSnapshot:party(input.consigneeSnapshot,"consignee"),carrierSnapshot:party(input.carrierSnapshot,"carrier"),freightTerms:enumValue(input.freightTerms,["prepaid","collect","unspecified"],"freightTerms"),layout:enumValue(input.layout,["short","detailed"],"layout"),shipDate:date(input.shipDate??"","shipDate"),receiveDate:date(input.receiveDate??"","receiveDate")};
 for(const f of fields)out[f]=clean(input[f]??"",f,f==="instructions"?1200:300);
 out.cargoLines=cargoLines.map((r,i)=>{
  const p="cargoLines["+i+"]";if(!r||typeof r!=="object")fail(p,"invalid row");
  const qty=quantity(r.quantity,p+".quantity"),w=weight(r.weight,p+".weight");
  const packaging=enumValue(r.packaging,PACKAGING,p+".packaging");
  return {description:clean(r.description,p+".description",240,true),packaging,customPackaging:packaging==="other"?clean(r.customPackaging??"",p+".customPackaging",40,true):"",quantity:qty.toString(),weight:formatWeight(w),weightUnit:enumValue(r.weightUnit,UNITS,p+".weightUnit"),weightMode:enumValue(r.weightMode,MODES,p+".weightMode"),dimensions:clean(r.dimensions??"",p+".dimensions",100),reference:clean(r.reference??"",p+".reference",100)};
 });
 return out;
}
export function calculateBol(input){
 const doc=normalizeBol(input),packages=new Map(),weights=new Map();
 const lines=doc.cargoLines.map(r=>{
  const q=BigInt(r.quantity),w=weight(r.weight,"weight"),total=r.weightMode==="per-unit"?q*w:w;
  const key=r.packaging==="other"?"other: "+r.customPackaging:r.packaging;
  packages.set(key,(packages.get(key)??0n)+q);weights.set(r.weightUnit,(weights.get(r.weightUnit)??0n)+total);
  return {...r,lineWeight:formatWeight(total)};
 });
 return {doc,lines,packageTotals:[...packages].map(([packaging,count])=>({packaging,count:count.toString()})),weightTotals:[...weights].map(([unit,n])=>({unit,weight:formatWeight(n)})),mixedWeightUnits:weights.size>1};
}
export const bolExample=()=>({kind:"bol",schema:1,number:"DEMO-BOL-084",date:"2026-12-20",shipperSnapshot:{name:"Example Supply",address:"100 Sample Street"},consigneeSnapshot:{name:"Example Receiving",address:"200 Sample Avenue"},carrierSnapshot:{name:"Example Road Freight"},freightTerms:"prepaid",layout:"detailed",reference:"DEMO-PO-42",instructions:"Keep cartons dry. Confirm carton count at pickup.",cargoLines:[{description:"Fictional hardware cartons",packaging:"box",quantity:"4",weight:"50",weightUnit:"lb",weightMode:"per-unit"},{description:"Fictional fixture cartons",packaging:"box",quantity:"3",weight:"30",weightUnit:"lb",weightMode:"per-unit"}]});
export function bolDocument(input){
 const {doc:d,lines,packageTotals,weightTotals,mixedWeightUnits}=calculateBol(input);
 const rows=[["Title","STRAIGHT BILL OF LADING"],["BOL number (user supplied)",d.number],["Document date",d.date]];
 for(const [name,p] of [["Shipper",d.shipperSnapshot],["Consignee",d.consigneeSnapshot],["Carrier",d.carrierSnapshot]]){rows.push([name,p.name]);if(p.address)rows.push([name+" address",p.address]);if(p.contact)rows.push([name+" contact",p.contact])}
 for(const [label,value] of [["Reference",d.reference],["Origin",d.origin],["Destination",d.destination],["Ship date",d.shipDate],["Receive date",d.receiveDate]])if(value)rows.push([label,value]);
 rows.push(["Freight terms",d.freightTerms==="unspecified"?"Not specified":d.freightTerms]);
 const items=[["Cargo description","Package","Qty","Weight basis","Weight input","Unit","Line weight"],...lines.map(r=>[r.description+(r.dimensions?"\nDimensions: "+r.dimensions:"")+(r.reference?"\nRef: "+r.reference:""),r.packaging==="other"?"other: "+r.customPackaging:r.packaging,r.quantity,r.weightMode,r.weight,r.weightUnit,r.lineWeight])];
 const totals=[...packageTotals.map(r=>["Package total: "+r.packaging,r.count]),...weightTotals.map(r=>["Weight total ("+r.unit+")",r.weight])];
 const notes=[d.instructions,mixedWeightUnits?"Mixed weight units are reported separately; no conversion applied.":"",...([["Shipper signature",d.shipperSignature],["Carrier signature",d.carrierSignature],["Receiver signature",d.receiverSignature]].map(([label,value])=>label+": "+(value||"________________")))].filter(Boolean).join("\n");
 return {rows,items,totals,notes,notice:"Freight terms are an agreement, not proof of payment. User-prepared road freight document; confirm carrier requirements. No signature certification or carrier issuance."};
}

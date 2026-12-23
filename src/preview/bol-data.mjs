// All weights are thousandths. Preserve packaging and mass units independently.
export const packs=["Box","Pallet","Crate","Bag","Drum","Bundle","Piece"];
export const fields=[
 ["number","BOL number"],["date","Shipment date","date"],["shipper","Shipper"],["consignee","Consignee"],["carrier","Carrier"],
 ["freight","Freight terms",["Prepaid","Collect","Other / see instructions"]],
 ["origin","Pickup address"],["destination","Delivery address"],["reference","Order or pickup reference"],
 ["instructions","Handling instructions"],["shipperContact","Pickup contact"],["consigneeContact","Delivery contact"],
 ["carrierContact","Carrier contact"],["received","Received date","date"]
];
export const columns=[["description","Goods / reference"],["count","Count"],["pack","Packaging",packs],["basis","Weight basis",["Each","Line total"]],["weight","Weight"],["unit","Unit",["lb","kg"]]];
export const blankLine=()=>({description:"",count:"",pack:"Box",basis:"Each",weight:"",unit:"lb"});
export const empty=()=>({kind:"bol",layout:"Simple",...Object.fromEntries(fields.map(([k])=>[k,""])),cargoLines:[blankLine()]});
export const example={...empty(),number:"EXAMPLE-007",date:"2026-12-01",shipper:"Sample Mill",consignee:"Example Workshop",carrier:"Fictional Road Co.",freight:"Prepaid",origin:"Example Dock A",destination:"Sample Bay 3",instructions:"Fictional example only. Keep cartons dry.",cargoLines:[{...blankLine(),description:"Cotton rolls",count:"4",weight:"50"},{...blankLine(),description:"Fabric samples",count:"3",weight:"30"}]};
const fail=msg=>{throw Error(msg)};
function read(obj,spec,required,where){
 return Object.fromEntries(spec.map(([key,label,type],i)=>{
  const v=obj?.[key];
  if(typeof v!=="string"||v.length>(key==="instructions"?400:120)||/[\x00-\x1f\ufffe\uffff]/.test(v))fail(where+label+" is invalid.");
  const value=v.trim();
  if(!value&&i<required)fail(where+"Enter "+label.toLowerCase()+".");
  if(value&&Array.isArray(type)&&!type.includes(value))fail(where+"Check "+label+".");
  if(value&&type==="date"&&(!/^[1-9]\d{3}-\d\d-\d\d$/.test(value)||!Number.isFinite(Date.parse(value))||new Date(value).toISOString().slice(0,10)!==value))fail("Check "+label+".");
  return [key,value];
 }));
}
function decimal(n){return String(n/1000n)+(n%1000n?"."+String(n%1000n).padStart(3,"0").replace(/0+$/,""):"")}
export function calculate(d,draft=false,cargoOnly=false){
 if(d?.kind!=="bol"||!["Simple","Detailed"].includes(d.layout)||!Array.isArray(d.cargoLines)||!d.cargoLines.length||d.cargoLines.length>100)fail("Use 1 to 100 cargo rows.");
 const details=cargoOnly?{}:read(d,fields,draft?0:6,"");
 if(details.received&&details.date&&details.received<details.date)fail("Receipt cannot precede shipment.");
 const counts={},weights={},amounts=[];
 const cargoLines=Array.from(d.cargoLines,(x,i)=>{
  const prefix="Row "+(i+1)+": ",l=read(x,columns,draft?0:6,prefix);
  if(!packs.includes(l.pack)||!["Each","Line total"].includes(l.basis)||!["kg","lb"].includes(l.unit))fail(prefix+"Check the units.");
  if(draft&&(!l.count||!l.weight))return l;
  if(!/^[1-9]\d{0,4}$/.test(l.count))fail(prefix+"Count must be a whole number from 1 to 99,999.");
  if(!/^\d{1,5}(\.\d{1,3})?$/.test(l.weight))fail(prefix+"Use up to five digits and three decimal places for weight.");
  const [a,b=""]=l.weight.split("."),mass=BigInt(a+b.padEnd(3,"0"));
  if(!mass)fail(prefix+"Weight must be positive.");
  const n=Number(l.count),value=mass*BigInt(l.basis==="Each"?n:1);
  counts[l.pack]=(counts[l.pack]||0)+n;
  weights[l.unit]=(weights[l.unit]||0n)+value;
  amounts.push(decimal(value));
  return l;
 });
 const groups=Object.entries(counts).map(([p,n])=>[p,String(n)]);
 const totals=Object.entries(weights).map(([u,n])=>[u,decimal(n)]);
 return {data:{kind:"bol",layout:d.layout,...details,cargoLines},groups,totals,amounts};
}
export function documentData(input,mode="draft"){
 const blank=mode==="blank",sample=mode==="sample";
 const {data,groups,totals,amounts}=calculate(blank?example:input);
 const title=(sample?"FICTIONAL EXAMPLE | ":blank?"BLANK | ":"DRAFT | ")+"Straight Bill of Lading";
 const rows=[["Document",title],...fields.filter(([k],i)=>blank||i<6||data[k]||data.layout==="Detailed").map(([k,label])=>[label,blank?"":data[k]])];
 const items=[["Goods / reference","Count","Pack","Basis","Weight","Unit","Line weight"],...(blank?Array.from({length:6},()=>Array(7).fill("")):data.cargoLines.map((l,i)=>[...columns.map(([k])=>l[k]),amounts[i]]))];
 const summary=blank?[["Packages by type",""],["Weight by unit",""]]:[...groups.map(([k,v])=>["Count ("+k+")",v]),...totals.map(([k,v])=>["Weight ("+k+")",v])];
 return {rows,items,totals:[...summary,["Shipper signature / date","________________________"],["Carrier signature / date","________________________"],["Received by / date","________________________"]],notes:"",notice:"User-prepared form. Freight terms do not prove payment. No carrier approval or signature is implied."};
}

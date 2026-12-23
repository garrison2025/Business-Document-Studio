// BOL drafts deliberately preserve incomplete text while exports use normalizeBol.
// The separate key in the shared IndexedDB workspace store cannot affect financial records.
const parties=["shipperSnapshot","consigneeSnapshot","carrierSnapshot"];
const details={number:80,date:10,shipDate:10,receiveDate:10,reference:300,origin:300,destination:300,instructions:1200,shipperSignature:300,carrierSignature:300,receiverSignature:300};
const lineFields={description:240,customPackaging:40,quantity:16,weight:20,dimensions:100,reference:100};
const select=(v,choices)=>{if(!choices.includes(v))throw Error("Invalid draft option");return v};
const str=(v,max)=>{if(typeof v!=="string"||v.length>max||/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(v))throw Error("Invalid draft text");return v};
const mapFields=(v,spec)=>Object.fromEntries(Object.entries(spec).map(([k,max])=>[k,str(v?.[k]??"",max)]));
export const packagingOptions=["box","pallet","crate","drum","bag","bundle","piece","other"];
export function emptyCargo(){return {description:"",packaging:"box",customPackaging:"",quantity:"",weight:"",weightUnit:"lb",weightMode:"per-unit",dimensions:"",reference:""}}
export function emptyBol(date=""){return {kind:"bol",schema:1,...mapFields({date},details),...Object.fromEntries(parties.map(p=>[p,{name:"",address:"",contact:""}])),layout:"detailed",freightTerms:"unspecified",cargoLines:[emptyCargo()]}}
export function validateBolDraft(d){
 if(!d||d.kind!=="bol"||d.schema!==1||!Array.isArray(d.cargoLines)||d.cargoLines.length<1||d.cargoLines.length>250)throw Error("Invalid BOL draft");
 return {kind:"bol",schema:1,...mapFields(d,details),...Object.fromEntries(parties.map(p=>[p,mapFields(d[p],{name:160,address:500,contact:160})])),layout:select(d.layout,["short","detailed"]),freightTerms:select(d.freightTerms,["unspecified","prepaid","collect"]),cargoLines:d.cargoLines.map(l=>{
  if(!l||typeof l!=="object")throw Error("Invalid cargo row");
  return {...mapFields(l,lineFields),packaging:select(l.packaging,packagingOptions),weightUnit:select(l.weightUnit,["lb","kg"]),weightMode:select(l.weightMode,["per-unit","line-total"])}
 })};
}
const MAX_RECORDS=50,MAX_HISTORY=10,MAX_BYTES=8*1024*1024;
function identifier(v){if(typeof v!=="string"||!/^[A-Za-z0-9_-]{1,80}$/.test(v))throw Error("Invalid draft ID");return v}
function revision(v){if(!Number.isSafeInteger(v)||v<0||v>=Number.MAX_SAFE_INTEGER-1)throw Error("Invalid draft revision");return v}
function checked(rows){
 if(!Array.isArray(rows)||rows.length>MAX_RECORDS)throw Error("Draft library limit: 50 records");
 const ids=new Set();
 const result=rows.map(r=>{
  const id=identifier(r?.id),rev=revision(r.revision);
  if(ids.has(id)||!Array.isArray(r.history)||r.history.length>MAX_HISTORY||r.history.length!==Math.min(rev,MAX_HISTORY))throw Error("Invalid draft history or duplicate ID");
  ids.add(id);
  return {id,revision:rev,input:validateBolDraft(r.input),history:r.history.map((h,i)=>{
   if(revision(h.revision)!==rev-r.history.length+i)throw Error("Invalid history sequence");
   return {revision:h.revision,input:validateBolDraft(h.input)};
  })};
 });
 if(new TextEncoder().encode(JSON.stringify(result)).length>MAX_BYTES)throw Error("BOL library exceeds 8 MB; export a backup and reduce stored records.");
 return result;
}
export function saveBolDraft(rows,active,input,newId){
 const current=checked(rows),data=validateBolDraft(input);
 let next;
 if(active){
  const old=current.find(r=>r.id===active.id);
  if(!old||old.revision!==active.revision)throw Error("Draft changed in another tab. Reopen it before saving.");
  if(JSON.stringify(old.input)===JSON.stringify(data))return {rows:current,record:old};
  next={id:old.id,revision:old.revision+1,input:data,history:[...old.history,{revision:old.revision,input:old.input}].slice(-MAX_HISTORY)};
 }else{
  const id=identifier(newId);
  if(current.some(r=>r.id===id))throw Error("Draft ID already exists");
  next={id,revision:0,input:data,history:[]};
 }
 return {rows:checked([...current.filter(r=>r.id!==next.id),next]),record:next};
}
export function deleteBolDraft(rows,active){
 const current=checked(rows),old=current.find(r=>r.id===active?.id);
 if(!old||old.revision!==active.revision)throw Error("Draft changed in another tab. Reopen it before deleting.");
 return current.filter(r=>r.id!==old.id);
}
export const bolBackup=rows=>({format:"bds-bol-library",schema:1,records:checked(rows)});
// Compact wire form: indentation can push a valid library over its own UTF-8 import limit.
export const serializeBolBackup=rows=>JSON.stringify(bolBackup(rows));
export function parseBolBackup(raw){
 if(typeof raw!=="string"||new TextEncoder().encode(raw).length>MAX_BYTES+1024)throw Error("Invalid or oversized BOL backup");
 const d=JSON.parse(raw);
 if(d?.format!=="bds-bol-library"||d.schema!==1)throw Error("Not a BOL library backup");
 return checked(d.records);
}
export function mergeBolBackup(rows,incoming){
 const current=checked(rows),additions=checked(incoming),byId=new Map(current.map(r=>[r.id,r]));
 for(const r of additions){
  if(byId.has(r.id)&&JSON.stringify(byId.get(r.id))!==JSON.stringify(r))throw Error("Conflicting draft ID; no records were imported.");
  byId.set(r.id,r);
 }
 return checked([...byId.values()]);
}

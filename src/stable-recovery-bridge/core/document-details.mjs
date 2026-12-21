// Optional document-scoped metadata. Empty fields are omitted so existing
// saved documents, histories, fingerprints and backups remain compatible.
export const detailFields = Object.freeze([
 ["businessAddress","Business address",240],
 ["businessContact","Business contact",160],
 ["customerAddress","Customer address",240],
 ["customerContact","Customer contact",160],
 ["purchaseOrderNumber","Purchase order / reference",64]
]);
export function cleanDetails(input){
 const result={};
 for(const [key,label,max] of detailFields){
  const v=input[key];
  if(v===undefined)continue;
  if(typeof v!=="string"||v.length>max||/[\u0000-\u001f\u007f]/.test(v))throw Error("Invalid "+label.toLowerCase());
  if(v.trim())result[key]=v.trim();
 }
 return result;
}
export function detailRows(input){const d=cleanDetails(input);return detailFields.filter(([key])=>d[key]).map(([key,label])=>[label,d[key]])}

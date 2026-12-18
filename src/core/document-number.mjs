// Number allocation is local to a normalized business and document type.
// The caller must save the returned number in the same readwrite transaction
// that read both the document library and invoice register.
const prefixes={invoice:"INV",estimate:"EST",quote:"QUO"};
const key=v=>String(v??"").trim().normalize("NFKC").toLowerCase();
export function nextDocumentNumber({business,kind,number},documents,invoices){
 if(!Object.hasOwn(prefixes,kind)||typeof business!=="string"||!key(business))throw Error("Enter a business name before assigning a number.");
 if(typeof number!=="string"||number.trim())throw Error("Clear the existing number before assigning a new one.");
 const prefix=prefixes[kind],pattern=new RegExp("^"+prefix.toLowerCase()+"-([0-9]{1,15})$"),same=key(business);
 let highest=0n;
 const inspect=(d,force=false)=>{if(!d||(!force&&key(d.business)!==same))return;const m=pattern.exec(key(d.number));if(m){const n=BigInt(m[1]);if(n>highest)highest=n}};
 for(const r of documents){
  if(r.kind!==kind)continue;
  inspect(r.document);
  for(const h of r.history??[])inspect(h.document);
  for(const h of r.industryHistory??[])inspect(h.input);
 }
 if(kind==="invoice")for(const r of invoices)inspect(r,!!r.formalReplacement);
 if(highest>=999999999999999n)throw Error("Number sequence limit reached. Enter a different number manually.");
 return prefix+"-"+String(highest+1n).padStart(3,"0");
}

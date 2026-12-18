import {contactFields} from "./documents.mjs";
import {invoice} from "./calculations.mjs";
const dp={USD:2,EUR:2,GBP:2,CAD:2,AUD:2,JPY:0,KWD:3};
function normalized(v,max){if(typeof v!=="string"||!v.trim()||v.trim().length>max)throw Error("Enter a valid name or description");return v.trim()}
function party(kind,name,details={}){if(!["business","customer"].includes(kind))throw Error("Invalid party type");const value=normalized(name,160);return {key:JSON.stringify([kind,value.normalize("NFKC").toLowerCase()]),kind,name:value,...Object.fromEntries(Object.entries(contactFields).filter(([k])=>k.startsWith(kind)&&details[k]!==undefined&&details[k]!=="").map(([k,max])=>[k,normalized(details[k],max)]))}}
function catalog(input,currency){if(!Object.hasOwn(dp,currency))throw Error("Unsupported currency");const description=normalized(input.description,500);invoice({lines:[["1",input.price,input.taxRate]],dp:dp[currency]});return {key:JSON.stringify(["catalog",currency,description.normalize("NFKC").toLowerCase()]),kind:"catalog",description,currency,price:input.price,taxRate:input.taxRate}}
export {party,catalog};
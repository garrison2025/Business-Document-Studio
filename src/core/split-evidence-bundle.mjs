// Isolated split-evidence bundle. Detect accidental corruption or omission
// relative to a recorded manifest. This is NOT authentication, encryption,
// a full workspace backup, or permission to write or migrate data.
import {parseSplitEvidenceArchive,readSplitEvidenceArchive} from "./split-reservation-transaction.mjs";
const scope="bds-split-evidence-bundle";
const collections=["documents","invoices","allocations","cancellations","discards"];
const maxPayloadBytes=8*1024*1024;
const maxBundleChars=24*1024*1024;
const exactKeys=(v,keys)=>v!==null&&typeof v==="object"&&!Array.isArray(v)&&
 Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
const counts=a=>Object.fromEntries(collections.map(k=>[k,a[k].length]));
function bytesOf(payload){
 if(typeof payload!=="string"||payload.length>maxPayloadBytes)
  throw Error("Invalid or oversized split evidence payload.");
 // TextEncoder substitutes isolated surrogate code units. Refuse them
 // so distinct raw payloads cannot collapse to identical UTF-8 bytes.
 if(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/.test(payload))
  throw Error("Split evidence payload is not well-formed Unicode.");
 const bytes=new TextEncoder().encode(payload);
 if(bytes.length>maxPayloadBytes)throw Error("Split evidence payload exceeds byte limit.");
 return bytes;
}
async function sha256(bytes){
 if(!globalThis.crypto?.subtle)throw Error("SHA-256 is unavailable; split evidence cannot be verified.");
 const digest=await globalThis.crypto.subtle.digest("SHA-256",bytes);
 return Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,"0")).join("");
}
// Wrap the exact original serialized payload; never normalize, rebuild, or
// infer allocation evidence during bundling. The manifest detects even a
// complete receipt+row omission if the previously recorded checksum remains.
export async function createSplitEvidenceBundle(payload){
 const bytes=bytesOf(payload),archive=parseSplitEvidenceArchive(payload);
 const manifest={algorithm:"SHA-256",sha256:await sha256(bytes),payloadBytes:bytes.length,counts:counts(archive)};
 return JSON.stringify({type:scope,version:1,manifest,payload});
}
export async function verifySplitEvidenceBundle(raw){
 if(typeof raw!=="string"||raw.length>maxBundleChars)throw Error("Invalid or oversized split evidence bundle.");
 const bundle=JSON.parse(raw);
 if(!exactKeys(bundle,["type","version","manifest","payload"])||bundle.type!==scope||bundle.version!==1)
  throw Error("A version 1 split evidence bundle is required.");
 const m=bundle.manifest;
 if(!exactKeys(m,["algorithm","sha256","payloadBytes","counts"])||m.algorithm!=="SHA-256"||
    typeof m.sha256!=="string"||!/^[a-f0-9]{64}$/.test(m.sha256)||
    !Number.isSafeInteger(m.payloadBytes)||m.payloadBytes<1||m.payloadBytes>maxPayloadBytes||
    !exactKeys(m.counts,collections)||collections.some(k=>!Number.isSafeInteger(m.counts[k])||m.counts[k]<0))
  throw Error("Invalid split evidence manifest.");
 const bytes=bytesOf(bundle.payload);
 if(bytes.length!==m.payloadBytes||await sha256(bytes)!==m.sha256)
  throw Error("Split evidence checksum or byte count differs.");
 const archive=parseSplitEvidenceArchive(bundle.payload),actual=counts(archive);
 if(collections.some(k=>m.counts[k]!==actual[k]))throw Error("Split evidence collection counts differ.");
 return {archive,manifest:m};
}
// One consistent storage read, then calculate the manifest outside the
// native transaction; no second read or write is needed.
export async function readSplitEvidenceBundle(db,options){
 return createSplitEvidenceBundle(await readSplitEvidenceArchive(db,options));
}

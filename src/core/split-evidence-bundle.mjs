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

// Restore ONLY into a pre-created, marker-only, isolated candidate V7 graph.
// No opening, upgrading, clearing, replacing or merging databases is allowed.
// The caller must explicitly confirm the exact reviewed manifest checksum.
export async function restoreSplitEvidenceBundle(db,raw,{confirmed=false,expectedSha256}={}){
 if(confirmed!==true||typeof expectedSha256!=="string"||!/^[a-f0-9]{64}$/.test(expectedSha256))
  throw Error("Explicit confirmation of the reviewed split evidence checksum is required.");
 const {archive,manifest}=await verifySplitEvidenceBundle(raw);
 if(manifest.sha256!==expectedSha256)throw Error("The reviewed split evidence checksum changed.");
 const names=["documents","invoices","quoteAllocations","workspace"],markerKey="splitAllocationGeneration";
 if(db?.version!==7||!db.objectStoreNames||db.objectStoreNames.length!==names.length||
    names.some(name=>!db.objectStoreNames.contains(name)))
  throw Error("A compatible isolated split evidence workspace is required.");
 return new Promise((resolve,reject)=>{
  let t,error,writesQueued=false;
  try{t=db.transaction(names,"readwrite")}catch(e){reject(e);return}
  const fail=e=>{if(error)return;error=e||Error("Split evidence restore failed.");try{t.abort()}catch{reject(error)}};
  const req=(r,fn)=>{r.onsuccess=()=>{try{fn(r.result)}catch(e){fail(e)}};r.onerror=()=>fail(r.error)};
  t.onabort=()=>reject(error||t.error||Error("Split evidence restore aborted."));
  t.oncomplete=()=>{
   if(error||!writesQueued){reject(error||Error("Split evidence restore did not complete."));return}
   resolve({sha256:manifest.sha256,counts:{...manifest.counts}});
  };
  try{
   const docs=t.objectStore("documents"),ledger=t.objectStore("invoices"),allocations=t.objectStore("quoteAllocations"),workspace=t.objectStore("workspace");
   const checkStore=(store,keyPath,indexes)=>{
    if(store.keyPath!==keyPath||store.autoIncrement!==false||store.indexNames.length!==indexes.length)
     throw Error("Incompatible isolated restore store schema.");
    for(const [name,path,unique] of indexes){
     if(!store.indexNames.contains(name))throw Error("Missing isolated restore index.");
     const i=store.index(name);
     if(i.unique!==unique||i.multiEntry||JSON.stringify(i.keyPath)!==JSON.stringify(path))
      throw Error("Incompatible isolated restore index.");
    }
   };
   checkStore(docs,"id",[["workflowKey","workflowKey",true]]);
   checkStore(ledger,"id",[["sourceRoot","sourceRoot",false],["sourceDocumentId","sourceDocumentId",true],["businessNumber",["businessKey","numberKey"],true]]);
   checkStore(allocations,"id",[]);checkStore(workspace,null,[]);
   // All emptiness checks and adds share the same readwrite lock, protecting
   // against another tab restoring or inserting records between check and add.
   let remaining=5;
   const ready=()=>{
    if(--remaining!==0)return;
    for(const v of archive.documents)req(docs.add(v),()=>{});
    for(const v of archive.invoices)req(ledger.add(v),()=>{});
    for(const v of archive.allocations)req(allocations.add(v),()=>{});
    for(const v of archive.cancellations)req(workspace.add(v,"splitCancellation:"+v.operationId),()=>{});
    for(const v of archive.discards)req(workspace.add(v,"splitDiscardedDraft:"+v.draftId),()=>{});
    writesQueued=true;
   };
   req(workspace.get(markerKey),m=>{
    if(!exactKeys(m,["generation","scope","ledgerMode"])||m.generation!==7||m.scope!=="bds-split-allocation"||m.ledgerMode!=="split-v1")
     throw Error("Isolated split allocation activation is not verified.");
    ready();
   });
   for(const store of [docs,ledger,allocations,workspace]){
    req(store.count(),n=>{
     if(n!==(store===workspace?1:0))throw Error("Restore target is not empty; no existing data can be overwritten.");
     ready();
    });
   }
  }catch(e){fail(e)}
 });
}

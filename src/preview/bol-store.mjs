import {tx,noteSave} from "./document-store.mjs";
import {bolBackup,saveBolDraft,deleteBolDraft,mergeBolBackup,serializeBolBackup} from "../core/bol-drafts.mjs";
const key="bol-library:v1";
export const listBolDrafts=()=>tx(["workspace"],"readonly",(t,q,done)=>q(t.objectStore("workspace").get(key),v=>done(bolBackup(v??[]).records)));
function change(fn){
 return tx(["workspace"],"readwrite",(t,q,done)=>{const s=t.objectStore("workspace");q(s.get(key),existing=>{const result=fn(existing??[]);q(s.put(result.rows,key),()=>done(result.value))})});
}
export const saveDraft=(active,input)=>change(rows=>{const v=saveBolDraft(rows,active,input,crypto.randomUUID());return {rows:v.rows,value:v.record}}).then(record=>noteSave(record,"bol"));
export const removeDraft=active=>change(rows=>({rows:deleteBolDraft(rows,active),value:true}));
// The preflight is read-only. A one-use review binds consent to the exact on-device snapshot.
const reviews=new WeakMap();
export async function reviewDraftImport(incoming){
 const rows=await listBolDrafts(),copy=bolBackup(incoming).records,merged=mergeBolBackup(rows,copy);
 const review=Object.freeze({incoming:copy.length,added:merged.length-rows.length,unchanged:copy.length-(merged.length-rows.length)});
 reviews.set(review,{before:serializeBolBackup(rows),incoming:copy});return review;
}
export function importDrafts(review){
 const state=reviews.get(review);if(!state)throw Error("Expired freight import review. Select the file again.");reviews.delete(review);
 if(!review.added)return review.unchanged;
 return change(rows=>{if(serializeBolBackup(rows)!==state.before)throw Error("Freight drafts changed after review. Nothing was imported. Select the file again.");const merged=mergeBolBackup(rows,state.incoming);return {rows:merged,value:merged.length}});
}

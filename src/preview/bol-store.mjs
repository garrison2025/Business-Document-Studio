import {tx} from "./document-store.mjs";
import {bolBackup,saveBolDraft,deleteBolDraft,mergeBolBackup} from "../core/bol-drafts.mjs";
const key="bol-library:v1";
export const listBolDrafts=()=>tx(["workspace"],"readonly",(t,q,done)=>q(t.objectStore("workspace").get(key),v=>done(bolBackup(v??[]).records)));
function change(fn){
 return tx(["workspace"],"readwrite",(t,q,done)=>{const s=t.objectStore("workspace");q(s.get(key),existing=>{const result=fn(existing??[]);q(s.put(result.rows,key),()=>done(result.value))})});
}
export const saveDraft=(active,input)=>change(rows=>{const v=saveBolDraft(rows,active,input,crypto.randomUUID());return {rows:v.rows,value:v.record}});
export const removeDraft=active=>change(rows=>({rows:deleteBolDraft(rows,active),value:true}));
export const importDrafts=incoming=>change(rows=>{const merged=mergeBolBackup(rows,incoming);return {rows:merged,value:merged.length}});

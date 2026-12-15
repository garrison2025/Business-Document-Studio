import {tx} from "./document-store.mjs";
import {saveOperationRecord,confirmOperation,newLinkedDelivery,copyOperation,deleteOperationRecord} from "./core/operation-workflow.mjs";
const listOperations=()=>tx(["operations"],"readonly",(t,q,done)=>q(t.objectStore("operations").getAll(),done));
function mutate(fn){return tx(["operations"],"readwrite",(t,q,done)=>{const s=t.objectStore("operations");q(s.getAll(),rows=>{const r=fn(rows);q(s.put(r),()=>done(r))})})}
const saveOperation=(input,active,asOf)=>mutate(rows=>saveOperationRecord(rows,active,input,asOf,crypto.randomUUID()));
const confirmSavedOperation=(active,asOf)=>mutate(rows=>confirmOperation(rows,active,asOf));
const linkDelivery=(active,asOf)=>mutate(rows=>newLinkedDelivery(rows,active,crypto.randomUUID(),asOf));
const copySavedOperation=(active,asOf)=>mutate(rows=>copyOperation(rows,active,crypto.randomUUID(),asOf));
function removeOperation(active,asOf){return tx(["operations"],"readwrite",(t,q,done)=>{const s=t.objectStore("operations");q(s.getAll(),rows=>{deleteOperationRecord(rows,active,asOf);q(s.delete(active.id),()=>done(true))})})}
export {listOperations,saveOperation,confirmSavedOperation,linkDelivery,copySavedOperation,removeOperation};

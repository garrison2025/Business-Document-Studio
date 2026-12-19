import test from "node:test";
import assert from "node:assert/strict";
import {newIndustry,reviseIndustry,progressContinuation,checkProgressContinuation,canonicalIndustry} from "../src/core/industry-workflow.mjs";
import {prepareIssue} from "../src/core/documents.mjs";
import {createTrackedInvoice,addTrackedEvent,trackerSummary} from "../src/core/tracker.mjs";
import {makeDocumentBackup,parseDocumentBackup,mergeDocumentBackup} from "../src/core/document-backup.mjs";
import {industryRows} from "../src/core/industry.mjs";
import {focusedIndustryExample} from "../src/config/focused-industry-content.mjs";

const day="2026-12-15",path="/invoice/construction/";
const first={path,number:"TEST-P1",business:"Synthetic builder",customer:"Synthetic client",date:day,target:day,currency:"USD",scope:"Test project",notes:"",mode:"progress",discount:"0",inclusive:false,progressTax:"0",fields:{contract:"SYN-3",site:"Synthetic site"},lines:[{category:"labor",description:"Synthetic work",quantity:"1",price:"0",taxRate:"0"}],progress:{contract:"10000",completion_percent:"25",retainage_percent:"10"}};
const bill=(draft,number,progress)=>reviseIndustry(draft,draft.revision,{...draft.industryInput,number,progress:{...draft.industryInput.progress,...progress}});
function issue(draft){
 const tObserved=prepareIssue(draft,draft.revision,draft.document),tracker={...createTrackedInvoice(tObserved,"t-"+draft.id,day),sourceRoot:draft.rootId,sourceDocumentId:draft.id};
 return [{...draft,status:"issued",revision:draft.revision+1,trackerId:tracker.id},tracker];
}
test("restored three-period construction series carries gross, not cash, and itemizes retention releases",()=>{
 const [p1,t1]=issue(newIndustry(first,"p1"));
 const paid=addTrackedEvent(t1,{id:"pay-1",kind:"payment",date:day,amount:"700",confirmed:true},day);
 const draft2=progressContinuation(p1,"p2",day);
 const [p2,t2]=issue(bill(draft2,"TEST-P2",{approved_change:"2000",completion_percent:"75",release:"100"}));
 checkProgressContinuation(p1,p2);
 assert.deepEqual([t1.total,t2.total],["2250.00","5950.00"]);
 // Real serializer, parser and import merge; independent empty library and no user data.
 const imported=mergeDocumentBackup([],[],parseDocumentBackup(makeDocumentBackup([p1,p2],[paid,t2],day),day),[],day);
 const restored=imported.documents.find(d=>d.id==="p2"), draft3=progressContinuation(restored,"p3",day);
 assert.deepEqual([draft3.priorProgressId,draft3.industryInput.progress.prior_gross,draft3.industryInput.progress.prior_held,draft3.industryInput.progress.release],["p2","9000.00","800.00","0"]);
 assert.throws(()=>bill(draft3,"TEST-P3",{completion_percent:"70"}),/cannot decrease/);
 assert.throws(()=>bill(draft3,"TEST-P3",{completion_percent:"100",release:"1100.01"}),/Excess retention release/);
 const final=bill(draft3,"TEST-P3",{completion_percent:"100",release:"1100"});
 checkProgressContinuation(restored,final);
 const [p3,t3]=issue(final),snapshot=makeDocumentBackup([...imported.documents,p3],[...imported.invoices,t3],day);
 const checked=parseDocumentBackup(snapshot,day);
 const rows=industryRows(canonicalIndustry(checked.documents.find(d=>d.id==="p3").industryInput).compiled);
 const values=Object.fromEntries(rows.rows);
 assert.deepEqual(["Prior gross billing","Current gross billing","Prior held retention","New retainage","Retention released","Remaining retainage","Current net billing"].map(k=>values[k]),["9000.00","3000.00","800.00","300.00","1100.00","0.00","3800.00"]);
 assert.deepEqual(rows.totals.at(-1),["Total","USD 3800.00"]);
 const summary=trackerSummary(checked.invoices,day)[0];
 assert.deepEqual([summary.total,summary.netPaid,summary.due],["12000.00","700.00","11300.00"]);
 const example=focusedIndustryExample(path,true);
 for(const label of ["Prior gross billing","Prior held retention","Retention released"])assert.equal(example.rows.filter(([name])=>name===label).length,1);
});

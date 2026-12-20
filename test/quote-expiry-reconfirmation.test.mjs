import assert from 'node:assert/strict';
import test from 'node:test';
import {calculate,convertDocument,duplicateDocument,newDocument} from '../src/core/documents.mjs';
import {deriveIndustry,newIndustry} from '../src/core/industry-workflow.mjs';
import {transitionQuote,quoteUseSelection} from '../src/core/quote-lifecycle.mjs';
import {convertWork,updateWork,startWorkOrder} from '../src/core/work-workflow.mjs';
import {makeDocumentBackup,parseDocumentBackup} from '../src/core/document-backup.mjs';

const issue='2026-12-17',until='2026-12-19',after='2026-12-20';
const generic={kind:'quote',currency:'USD',style:'classic',business:'Example business',customer:'Example customer',number:'QUOTE-SYNTH',issueDate:issue,dueDate:until,discount:'0',shipping:'0',shippingRate:'0',notes:'Fictional project',inclusive:false,example:false,lines:[{description:'Original labor',quantity:'1',price:'100',taxRate:'0'}]};
const confirmation={date:issue,by:'Synthetic confirmer',reference:'Synthetic approved version'};
const accepted=q=>transitionQuote(transitionQuote(q,0,'issued',confirmation,issue),1,'accepted',confirmation,issue);
const fresh=()=>accepted(newDocument(generic,'accepted-generic'));
const scope=()=>accepted(newIndustry({path:'/quote/electrical/',number:'QUOTE-SYNTH-ELECTRICAL',business:'Example business',customer:'Example customer',date:issue,target:until,currency:'USD',scope:'Fictional electrical services',notes:'',mode:'items',discount:'0',inclusive:false,progressTax:'0',fields:{site:'Fictional site'},lines:[{category:'labor',description:'Original labor',quantity:'1',price:'100',taxRate:'0',source:'manual'}]},'accepted-electrical'));
const select=(record,action='direct-invoice',now=after,prompt=()=>true)=>quoteUseSelection(record,action,'Create a linked draft with a blank number?',prompt,()=>now);
const convert=(q,review,day=after,id='next-i')=>convertDocument(q,'invoice',id,day,review);
const workInput=day=>({number:'WORK-SYNTH',scope:'Example work',assignee:'Example worker',confirmation:{date:day,by:'Synthetic authorizer',reference:'Synthetic work approval'}});

test('accepted quote on validity boundary or legacy conversion remains eligible; expiry is not applied to archives or unrelated drafts',()=>{
 const q=fresh(),raw=makeDocumentBackup([q],[],until,[],{library:[],quickDraft:null});
 assert.deepEqual(parseDocumentBackup(raw,after).documents,[q]);
 assert.equal(convert(q,undefined,until).sourceDocumentId,q.id);
 assert.equal(select(q,'direct-invoice',until,text=>{assert.doesNotMatch(text,/validity ended/);return true}).review,undefined);
 assert.equal(convert(newDocument(generic,'unissued-legacy'),undefined).sourceDocumentId,'unissued-legacy');
 assert.equal(duplicateDocument(q,'independent-new-quote',after).quoteLifecycle,undefined);
 const closed=transitionQuote(transitionQuote(newDocument(generic,'expired-state'),0,'issued',confirmation,issue),1,'expired',{...confirmation,date:after},after);
 assert.throws(()=>convert(closed,undefined),/explicitly accepted/);
 const declined=transitionQuote(transitionQuote(newDocument(generic,'declined-state'),0,'issued',confirmation,issue),1,'declined',confirmation,issue);
 assert.throws(()=>convert(declined,select(q).review),/explicitly accepted/);
});

test('past accepted quote fails without exact one-use reconfirmation; frozen quote history, amount and blank invoice number survive',()=>{
 const q=fresh(),original=structuredClone(q);assert.throws(()=>convert(q,undefined),/Reconfirm/);
 assert.equal(select(q,'direct-invoice',after,text=>{assert.match(text,/ended on 2026-12-19.*customer reconfirmed/s);return false}),null);
 assert.throws(()=>convert(q,undefined),/Reconfirm/);
 const review=select(q).review;assert.throws(()=>convert(q,{}),/Reconfirm/);
 assert.throws(()=>convert({...q,id:'another-accepted-id'},review),/Reconfirm/);
 assert.throws(()=>convert({...q,revision:q.revision+1},review),/Reconfirm/);
 assert.throws(()=>convert({...q,document:{...q.document,notes:'Different accepted terms'}},review),/Reconfirm/);
 assert.throws(()=>convert(q,review,'2026-12-21'),/Reconfirm/);
 const i=convert(q,review);assert.equal(i.document.number,'');assert.equal(calculate(i.document).total,'100.00');
 assert.equal(i.sourceDocumentId,q.id);assert.equal(i.sourceRevision,q.revision);assert.equal(i.quoteLifecycle,undefined);assert.equal(i.trackerId,undefined);
 assert.deepEqual(q,original);assert.throws(()=>convert(q,review,after,'duplicate-i'),/Reconfirm/);
});

test('industrial conversion enforces the same expired quote check without changing industry fields',()=>{
 const q=scope(),to='/invoice/electrical/';assert.throws(()=>deriveIndustry(q,to,'i-electrical',after),/Reconfirm/);
 const i=deriveIndustry(q,to,'i-electrical',after,select(q).review);
 assert.equal(i.document.number,'');assert.equal(i.industryInput.scope,q.industryInput.scope);assert.deepEqual(i.industryInput.fields,q.industryInput.fields);
 assert.equal(i.sourceRevision,q.revision);assert.equal(calculate(i.document).total,'100.00');assert.equal(i.trackerId,undefined);
});

test('expired quote work start uses its own reconfirmation; existing work is not retrospectively blocked',()=>{
 const q=fresh();const futureWork=workInput(after);
 assert.throws(()=>startWorkOrder(q,futureWork,'work-new',after),/Reconfirm/);
 assert.throws(()=>startWorkOrder(q,futureWork,'work-new',after,select(q).review),/Reconfirm/);
 const tied=select(q,'start-work').review;assert.throws(()=>convert(q,tied),/Reconfirm/);
 const w=startWorkOrder(q,futureWork,'work-new',after,tied);assert.equal(w.sourceRevision,q.revision);
 assert.throws(()=>startWorkOrder(q,futureWork,'work-again',after,tied),/Reconfirm/);
 const old=startWorkOrder(q,workInput(until),'work-started-before-expiry',until);
 const owner={...q,workOrder:old},ready=updateWork(owner,0,'complete',{confirmation:{...confirmation,date:after}},'ignored-change-id',after);
 const completed={...owner,workOrder:ready};const output=convertWork(completed,1,'existing-work-invoice',after);
 assert.equal(output.invoice.document.number,'');assert.equal(output.invoice.sourceRevision,q.revision);assert.equal(calculate(output.invoice.document).total,'100.00');
 assert.deepEqual(parseDocumentBackup(makeDocumentBackup([q],[],until),after).documents,[q]);
});

test('business date changing during confirmation cannot use a prior-day selection',()=>{
 const dates=[until,after];assert.throws(()=>quoteUseSelection(fresh(),'direct-invoice','Create?',()=>true,()=>dates.shift()),/business date changed/i);
});

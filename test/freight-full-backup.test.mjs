import {test} from 'node:test';
import assert from 'node:assert/strict';
import {makeFullBackup,parseFullBackup,mergeFullBackup} from '../src/core/freight-workspace-backup.mjs';
import {makeDocumentBackup,parseDocumentBackup} from '../src/core/document-backup.mjs';
import {saveBolDraft} from '../src/core/bol-drafts.mjs';
import {bolExample,calculateBol} from '../src/core/bill-of-lading.mjs';
import {createTrackedInvoice} from '../src/core/tracker.mjs';
const day='2026-12-20',w={library:[],quickDraft:null},start=saveBolDraft([],null,bolExample(),'syn-freight');
const r=saveBolDraft(start.rows,start.record,{...bolExample(),reference:'synthetic revision'},'unused').rows;
const orig=createTrackedInvoice({kind:'invoice',confirmed:true,business:'Synthetic test',customer:'Customer',number:'TEST-100',currency:'USD',total:'100.00',issueDate:day,dueDate:day},'syn-ledger',day);
test('no BOL preserves previous archive format byte-for-byte, and older files never clear freight history',()=>{
 const raw=makeDocumentBackup([],[orig],day,[],w);
 assert.equal(makeFullBackup([],[orig],day,[],{...w,freight:[]}),raw);
 assert.deepEqual(mergeFullBackup([],[],parseFullBackup(raw,day),[],day,{...w,freight:r}).freight,r);
});
test('full archive keeps exact version/revisions and prepaid freight has no corresponding money event',()=>{
 const raw=makeFullBackup([],[orig],day,[],{...w,freight:r});
 assert.throws(()=>parseDocumentBackup(raw,day),/Unsupported/);const b=parseFullBackup(raw,day);assert.deepEqual(b.freight,r);assert.equal(b.invoices.length,1);assert.equal(b.invoices[0].events.length,0);
 assert.equal(calculateBol(b.freight[0].input).packageTotals[0].count,'7');assert.equal(calculateBol(b.freight[0].input).weightTotals[0].weight,'290');
});
test('invalid history/field, mutated payload, hidden freight in old file and unknown generations are rejected',()=>{
 const raw=makeFullBackup([],[orig],day,[],{...w,freight:r});
 for(const transform of [x=>x.payload.freight.records[0].input.number+='x',x=>x.payload.business.invoices[0].total='101.00',x=>x.schemaVersion=2,x=>x.newFeature={}]){const x=JSON.parse(raw);transform(x);assert.throws(()=>parseFullBackup(JSON.stringify(x),day));}
 const legacy=JSON.parse(makeDocumentBackup([],[orig],day,[],w));legacy.freight=r;assert.throws(()=>parseFullBackup(JSON.stringify(legacy),day));
 for(const change of [x=>x[0].history.pop(),x=>x[0].input.currency='USD',x=>x[0].history[0].input.futureData=1]){
  const x=structuredClone(r);change(x);assert.throws(()=>makeFullBackup([],[],day,[],{...w,freight:x}));
 }
});
test('freight cannot collide with old financial identities and duplicate exact freight never appends twice',()=>{
 assert.throws(()=>makeFullBackup([],[{...orig,id:'syn-freight'}],day,[],{...w,freight:r}),/conflicts/);
 const inB=parseFullBackup(makeFullBackup([],[],day,[],{...w,freight:r}),day);
 assert.throws(()=>mergeFullBackup([],[{...orig,id:'syn-freight'}],inB,[],day,w),/conflicts/);
 const out=mergeFullBackup([],[],inB,[],day,{...w,freight:r});assert.equal(out.addedFreight,0);assert.deepEqual(out.freight,r);
});

import {formatR51RecoverySnapshot,validateR51RecoverySnapshot,r51GenerationStamp} from '../src/core/r51-recovery.mjs';
import {validateR51RecoverySnapshot as frozenV6} from '../src/stable-recovery-bridge/core/r51-recovery.mjs';
import {freightKey,freightRecoveryKey} from '../src/core/freight-workspace-backup.mjs';
test('generation-aware full R51 recovery preserves freight; immutable prior V6 reader rejects this envelope rather than truncating',async()=>{
 const protectedCopy=makeFullBackup([],[orig],day,[],{...w,freight:r});
 for(const generation of [4,5,6]){
  const workspace=[['legacyMigration',1],[freightKey,r],[freightRecoveryKey,protectedCopy],['preImport',protectedCopy]];
  if(generation>=5)workspace.push(['r51Generation',r51GenerationStamp()]);
  if(generation===6)workspace.push(['stableRowGeneration',{scope:'bds-stable-row-allocation',generation:6}]);
  const stores={documents:[],invoices:[[orig.id,orig]],operations:[],entries:[],workspace};
  const raw=formatR51RecoverySnapshot({generation,date:day,stores}),e=JSON.parse(raw);
  assert.equal(e.schemaVersion,3);assert.deepEqual(e.stores.workspace,workspace);
  const proof=await validateR51RecoverySnapshot(raw,day);assert.equal(proof.generation,generation);assert.deepEqual(parseFullBackup(proof.mainBackup,day).freight,r);
  await assert.rejects(frozenV6(raw,day),/Unsupported/);
  const bad=structuredClone(e);bad.stores.workspace.push(['unknown-future-kind',[]]);await assert.rejects(validateR51RecoverySnapshot(JSON.stringify(bad),day),/unrecognized/);
 }
});

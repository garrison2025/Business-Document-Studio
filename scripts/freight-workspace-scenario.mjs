// Only run against an empty, ephemeral test origin/IDB factory. No deletes or store clears.
// Pass imported built production modules; identical assertions can run in a real browser.
export async function scenario({stage,input,legacy,doc,bol,core,freight,factory,tracker,oldBackup,docs,ops,lib,r51,frozen}){
 const day='2026-12-20',ok=(v,s)=>{if(!v)throw Error(s)},eq=(a,b,s)=>ok(JSON.stringify(a)===JSON.stringify(b),s);
 const fails=async(fn,re)=>{let error;try{await fn()}catch(e){error=e}ok(error&&re.test(error.message),'expected rejection '+re+'; '+error?.message)};
 const pack=()=>doc.exportDocumentBackup(day),parsed=raw=>freight.parseFullBackup(raw,day),rows=()=>bol.listBolDrafts();
 const submit=async raw=>doc.importDocumentBackup(await doc.previewDocumentImport(raw,day),day);
 const before=parsed(await pack());ok(!before.documents.length&&!before.invoices.length&&!before.freight.length&&!before.operations.length&&!before.library.length&&!before.quickDraft&&!before.settings,'nonempty test origin: refusing to write');
 const take=async()=>{const r=await rows();const c=core.calculateBol(r[0].input);eq(c.packageTotals,[{packaging:'box',count:'7'}],'package count');eq(c.weightTotals,[{unit:'lb',weight:'290'}],'weight');eq(r[0].input.freightTerms,'prepaid','agreement only');return r};
 if(stage==='seed'){
  let r=await bol.saveDraft(null,core.bolExample());r=await bol.saveDraft(r,{...r.input,reference:'SYNTHETIC REVISION'});ok(r.history.length===1&&r.revision===1,'draft history');
  const old=parsed(await pack());ok(!old.documents.length&&!old.invoices.length&&!old.operations.length,'prepaid became financial');
  const historical=JSON.stringify({type:'bds-document-library',schemaVersion:1,documents:[],invoices:[tracker.createTrackedInvoice({kind:'invoice',confirmed:true,business:'Synthetic test only',customer:'Recipient',number:'SYN-100',currency:'USD',total:'100.00',issueDate:day,dueDate:day},'synthetic-ledger-100',day)]});
  await submit(historical);eq(await take(),old.freight,'legacy import changed BOL');const snap=parsed(await doc.previousWorkspaceBackup());eq(snap.freight,old.freight,'pre-import snapshot lost BOL');ok(!snap.invoices.length,'snapshot timing');const fin={kind:'invoice',currency:'USD',style:'classic',business:'Synthetic original issuer',customer:'Synthetic original buyer',number:'FICT-1',issueDate:day,dueDate:day,discount:'0',shipping:'0',shippingRate:'0',notes:'',inclusive:false,example:false,lines:[{description:'Service',quantity:'1',price:'50',taxRate:'0'}]};
  const d=docs.newDocument(fin,'synthetic-fin-doc');
  const op=ops.saveOperationRecord([],null,{kind:'purchase',number:'PO-syn',from:'Buyer',to:'Supplier',date:day,target:day,address:'Warehouse',reference:'',notes:'',approver:'Manager',deliveryTerms:'',currency:'USD',discount:'0',shipping:'0',shippingRate:'0',inclusive:false,lines:[{description:'Parts',quantity:'1',price:'10',taxRate:'0'}]},day,'synthetic-order');
  await submit(oldBackup.makeDocumentBackup([d],[],day,[op],{library:[lib.party('business','Synthetic original issuer')],quickDraft:fin}));
  const out=await pack();
  if(legacy){
   const existing=await doc.previousFreightWorkspaceBackup();ok(parsed(existing).freight.length===1,'no separately recoverable snapshot');
   const other=JSON.stringify({type:'bds-document-library',schemaVersion:1,documents:[],invoices:[]});
   // Exercise the unmodified pre-freight writer: the financial-only slot can be replaced, the protected slot must stay intact.
   await legacy.importDocumentBackup(await legacy.previewDocumentImport(other,day),day);
   eq(await doc.previousFreightWorkspaceBackup(),existing,'previous client erased the last combined recovery file');
   eq(await take(),old.freight,'previous client erased live freight');
   eq(await pack(),out,'old client changed current business or freight');
  }
  ok(parsed(out).documents.length===1&&parsed(out).operations.length===1&&parsed(out).library.length===1&&parsed(out).quickDraft.number==='FICT-1','original five stores missing');ok(parsed(out).invoices[0].total==='100.00','invoice amount changed');return out;
 }
 if(stage==='restore'){
  const object=JSON.parse(input),bad=structuredClone(object);bad.payload.freight.records[0].input.reference='DAMAGED';await fails(()=>doc.previewDocumentImport(JSON.stringify(bad),day),/Invalid|unsupported/);
  await fails(()=>doc.previewDocumentImport(JSON.stringify({...object,schemaVersion:2}),day),/Invalid|unsupported/);
  const stale=await doc.previewDocumentImport(input,day);
  await doc.saveWorkspaceTheme('dark');await fails(()=>doc.importDocumentBackup(stale,day),/changed after preview/);
  ok((await rows()).length===0&&!await doc.previousWorkspaceBackup(),'review, invalid or stale wrote state');
  const review=await doc.previewDocumentImport(input,day);ok(review.freight===1&&review.invoices===1,'wrong review contents');
  // Opening/canceling a preview has no writes. Confirm only by presenting the one-use review.
  const stored=await pack();await doc.previewDocumentImport(input,day);eq(await pack(),stored,'preview wrote state');
  await doc.importDocumentBackup(review,day);await fails(()=>doc.importDocumentBackup(review,day),/no longer current/);
  eq(await take(),parsed(input).freight,'ID, revision or input history changed');for(const key of ['documents','invoices','operations','library','quickDraft'])eq(parsed(await pack())[key],parsed(input)[key],key+' changed');
  const recovered=parsed(await doc.previousWorkspaceBackup());ok(!recovered.invoices.length&&!recovered.freight.length&&recovered.settings.theme==='dark','recovery snapshot changed');
  const out=await pack();
  if(legacy){
   await fails(()=>legacy.previewDocumentImport(out,day),/Unsupported/);
   const oldRaw=await legacy.exportDocumentBackup(day);ok(oldBackup.parseDocumentBackup(oldRaw,day).invoices.length===1,'previous client cannot read original financial data');
   await legacy.saveWorkspaceTheme('dark');eq(await take(),parsed(input).freight,'previous client changed BOL or history');
   const readAgain=await pack();eq(out,readAgain,'previous financial writer did not preserve BOL');
  }
  return out;
 }
 if(stage==='rollback'){
  const reviewed=await doc.previewDocumentImport(input,day);
  // Inject a synthetic device write failure *after* snapshot, freight, financial document, invoice and operation writes are queued.
  // Isolated test profile only; production functions are untouched.
  const proto=factory,add=proto.add;proto.add=function(){if(this.name==='entries')throw Error('Synthetic storage write failure');return add.apply(this,arguments)};
  try{await fails(()=>doc.importDocumentBackup(reviewed,day),/Synthetic storage write failure/)}finally{proto.add=add}
  ok((await rows()).length===0&&!await doc.previousWorkspaceBackup(),'fault left freight or pre-import snapshot');
  eq(parsed(await pack()),before,'partial financial restore');return true;
 }
 if(stage==='known-v6'){
  const db=await new Promise((resolve,reject)=>{const r=indexedDB.open('bds-private-tracker',6);r.onupgradeneeded=()=>{const w=r.transaction.objectStore('workspace');w.put({scope:'r51-cleaning-linked-quote',generation:5},'r51Generation');w.put({scope:'bds-stable-row-allocation',generation:6},'stableRowGeneration')};r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)});db.close();
  const draft=await bol.saveDraft(null,core.bolExample());await bol.saveDraft(draft,{...draft.input,reference:'P84-V6-ONLY'});
  const original=await take(),rec=await r51.readCompatibleCleaningQuoteRecovery(day);
  ok(JSON.parse(rec.raw).schemaVersion===3,'wrong full V6 recovery format');
  eq(parsed(rec.proof.mainBackup).freight,original,'V6 readback dropped history');
  await fails(()=>frozen.validateR51RecoverySnapshot(rec.raw,day),/Unsupported/);
  eq(await take(),original,'older reader failure changed live freight');return true;
 }
 if(stage==='unknown-generation'){
  const db=await new Promise((resolve,reject)=>{const r=indexedDB.open('bds-private-tracker',8);r.onupgradeneeded=()=>r.transaction.objectStore('workspace').put('SYNTHETIC-SENTINEL','synthetic-check');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)});
  try{
   await fails(()=>pack(),/compatible storage generation|safely check/);await fails(()=>bol.saveDraft(null,core.bolExample()),/compatible storage generation|safely check/);
   if(legacy)await fails(()=>legacy.saveWorkspaceTheme('dark'),/compatible storage generation|safely check/);
   await new Promise((resolve,reject)=>{const t=db.transaction('workspace','readonly'),w=t.objectStore('workspace'),sentinel=w.get('synthetic-check'),f=w.get('bol-library:v1');t.oncomplete=()=>{try{ok(sentinel.result==='SYNTHETIC-SENTINEL'&&f.result===undefined,'unknown database mutated');resolve()}catch(e){reject(e)}};t.onabort=()=>reject(t.error)});
  }finally{db.close()}
  return true;
 }
 throw Error('Unknown test stage');
}

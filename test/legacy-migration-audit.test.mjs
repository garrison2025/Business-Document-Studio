import test from "node:test";
import assert from "node:assert/strict";
import {formatR51RecoverySnapshot} from "../src/core/r51-recovery.mjs";
import {createTrackedInvoice,addTrackedEvent,voidTrackedInvoice} from "../src/core/tracker.mjs";
import {auditLegacyRecoveryForMigration,compareLegacyRecoveryReadback} from "../src/core/legacy-migration-audit.mjs";
const date="2026-12-15",asOf="2026-12-22";
function invoice(id,currency,total){
 const r=createTrackedInvoice({kind:"invoice",confirmed:true,number:"N-"+id,business:"Synthetic Business",customer:"Synthetic Customer",currency,total,issueDate:date,dueDate:date},id,date);
 return {...r,businessKey:r.business.toLowerCase(),numberKey:r.number.toLowerCase()};
}
function event(r,id,kind,amount,reversesId=""){
 return addTrackedEvent(r,{id,kind,amount,date,confirmed:true,reversesId,method:"Test",reference:"Fixture "+id,...(kind==="credit"?{reason:"Correction"}:{})},date);
}
function fixture(){
 let a=invoice("usd","USD","1000.00");
 a=event(a,"p1","payment","400.00");a=event(a,"r1","refund","50.00","p1");a=event(a,"c1","credit","100.00");a=event(a,"c2","credit-reversal","20.00","c1");
 const b=event(invoice("jpy","JPY","1000"),"p2","payment","400");
 const c=event(invoice("kwd","KWD","1.005"),"p3","payment","0.001");
 const d=voidTrackedInvoice(invoice("void1","USD","10.00"),0,{date,by:"Fixture",reason:"Canceled"},date);
 return {generation:6,date,stores:{documents:[],invoices:[a,b,c,d].map(x=>[x.id,x]),operations:[],entries:[],workspace:[
 ["legacyMigration",1],["r51Generation",{scope:"r51-cleaning-linked-quote",generation:5}],["stableRowGeneration",{scope:"bds-stable-row-allocation",generation:6}],["settings:theme:v1","light"]
 ]}};
}
const raw=a=>formatR51RecoverySnapshot(a);
test("migration baseline reconciles receipts, refunds, credits, voids and separate currency balances",async()=>{
 const a=await auditLegacyRecoveryForMigration(raw(fixture()),asOf);
 assert.deepEqual(a.events,{payment:3,refund:1,credit:1,"credit-reversal":1});
 const usd=a.financialSummary.find(x=>x.currency==="USD");
 assert.equal(usd.total,"1000.00");assert.equal(usd.due,"570.00");assert.equal(usd.netPaid,"350.00");
 assert.equal(a.financialSummary.find(x=>x.currency==="JPY").due,"600");
 assert.equal(a.financialSummary.find(x=>x.currency==="KWD").due,"1.004");
 assert.equal(a.currencyCounts.find(x=>x.currency==="USD").void,1);
 assert.equal(a.ledgerReadback.find(x=>x.id==="usd").receipts[0].refundedAmount,"50.00");
 assert.equal(a.ledgerReadback.find(x=>x.id==="usd").credits[0].netCredit,"80.00");
});
test("exact legacy readback permits record/property ordering and a later capture date",async()=>{
 const original=fixture(),next=structuredClone(original);
 next.date=asOf;next.stores.invoices.reverse();next.stores.workspace.reverse();
 next.stores.invoices[0][1]=Object.fromEntries(Object.entries(next.stores.invoices[0][1]).reverse());
 assert.equal((await compareLegacyRecoveryReadback(raw(original),raw(next),asOf)).legacyEvidencePreserved,true);
});
test("comparison rejects missing invoices, altered receipt identity and settings despite equal totals",async()=>{
 const original=fixture();
 for(const mutate of [x=>x.stores.invoices.pop(),x=>x.stores.invoices[0][1].events[0].reference="Changed reference",x=>x.stores.workspace.pop(),x=>x.stores.invoices[0][1].events[0].id="other-payment"]){
  const next=structuredClone(original);mutate(next);
  await assert.rejects(compareLegacyRecoveryReadback(raw(original),raw(next),asOf));
 }
});
test("original recovery validator refuses invalid data before baseline calculation",async()=>{
 const a=fixture();a.stores.invoices[0][1].events[1].amount="401.00";
 await assert.rejects(auditLegacyRecoveryForMigration(raw(a),asOf));
});
import {newIndustry} from "../src/core/industry-workflow.mjs";
import {recordDeposit,depositEvent} from "../src/core/advance-payment.mjs";
import {prepareIssue} from "../src/core/documents.mjs";
test("draft deposits remain separate from issued receipt totals, with original payment IDs",async()=>{
 const a=fixture();
 const input={path:"/invoice/contractor/",number:"CON1",business:"Synthetic Business",customer:"Synthetic Customer",date,target:"2026-12-30",currency:"USD",scope:"Work",notes:"",mode:"items",discount:"0",inclusive:false,progressTax:"0",progress:{},fields:{site:"Project"},lines:[{category:"labor",description:"Labor",quantity:"3",price:"60",taxRate:"0"},{category:"materials",description:"Materials",quantity:"2",price:"45",taxRate:"0"}]};
 const details={date:"2026-12-10",amount:"100",method:"Bank transfer",reference:"DEP1",confirmed:true};
 const d=recordDeposit(newIndustry(input,"draftdep"),0,details,"dep1",date);
 const i=recordDeposit(newIndustry({...input,number:"CON2"},"issueddep"),0,{...details,reference:"DEP2"},"dep2",date);
 let ledger={...createTrackedInvoice(prepareIssue(i,i.revision,i.document),"i2",date),sourceDocumentId:i.id,sourceRoot:i.rootId};
 ledger={...addTrackedEvent(ledger,depositEvent(i,date),date,{allowAdvance:true}),businessKey:ledger.business.toLowerCase(),numberKey:ledger.number.toLowerCase()};
 const issued={...i,status:"issued",revision:i.revision+1,trackerId:ledger.id,history:[]};
 a.stores.documents.push([d.id,d],[issued.id,issued]);a.stores.invoices.push([ledger.id,ledger]);
 const report=await auditLegacyRecoveryForMigration(raw(a),asOf);
 const usd=report.currencyCounts.find(x=>x.currency==="USD");
 assert.equal(usd.draftDeposits,1);assert.equal(usd.issuedDeposits,1);assert.equal(usd.receipts,2);
 assert.deepEqual(report.deposits.map(x=>[x.paymentId,x.status,x.amount]),[["dep1","draft","100.00"],["dep2","issued","100.00"]]);
 assert.equal(report.financialSummary.find(x=>x.currency==="USD").due,"740.00");
 assert.equal(report.financialSummary.find(x=>x.currency==="USD").netPaid,"450.00");
 const after=structuredClone(a);after.stores.documents[0][1].advancePayment.amount="101.00";
 await assert.rejects(compareLegacyRecoveryReadback(raw(a),raw(after),asOf));
});


import {saveOperationRecord,confirmOperation,newLinkedDelivery} from "../src/core/operation-workflow.mjs";
import {party,catalog} from "../src/core/library.mjs";
function fixtureWithOperationsAndLibrary(){
 const a=fixture();
 const purchase={kind:"purchase",number:"PO-1",from:"Synthetic Business",to:"Synthetic Supplier",date,target:"2026-12-30",reference:"Order R1",address:"Synthetic warehouse",notes:"Original purchase notes",approver:"Synthetic approver",deliveryTerms:"Ground",currency:"USD",discount:"0",shipping:"0",shippingRate:"0",inclusive:false,lines:[{description:"Synthetic widget",quantity:"10",price:"25",taxRate:"0"}]};
 const draft=saveOperationRecord([],null,purchase,asOf,"purchase1");
 const approved=confirmOperation([draft],draft,asOf);
 const delivery=newLinkedDelivery([approved],approved,"delivery1",asOf);
 const saved=saveOperationRecord([approved,delivery],delivery,{...delivery.input,number:"DN-1",lines:[{...delivery.input.lines[0],delivered:"4"}]},asOf);
 const dispatched=confirmOperation([approved,saved],saved,asOf);
 a.stores.operations=[approved,dispatched].map(x=>[x.id,x]);
 a.stores.entries=[party("business","Synthetic Business"),party("customer","Synthetic Customer"),catalog({description:"Synthetic widget",price:"25",taxRate:"0"},"USD")].map(x=>[x.key,x]);
 return a;
}
test("legacy reconciliation preserves approved purchase, partial dispatch and reusable library entries",async()=>{
 const original=fixtureWithOperationsAndLibrary(),next=structuredClone(original);
 next.stores.operations.reverse();next.stores.entries.reverse();next.date=asOf;
 const result=await compareLegacyRecoveryReadback(raw(original),raw(next),asOf);
 assert.equal(result.legacyEvidencePreserved,true);
 assert.equal(result.baseline.storeCounts.operations,2);
 assert.equal(result.baseline.storeCounts.entries,3);
 assert.deepEqual(result.baseline.financialSummary,result.readback.financialSummary);
});
test("valid but changed purchase or shipment metadata and library records cannot pass reconciliation",async()=>{
 const original=fixtureWithOperationsAndLibrary(),before=await auditLegacyRecoveryForMigration(raw(original),asOf);
 const cases=[
  ["operations",x=>{x.stores.operations[0][1].input.notes="Changed purchase notes"}],
  ["operations",x=>{x.stores.operations[1][1].input.lines[0].delivered="5"}],
  ["entries",x=>{x.stores.entries[2][1].price="26"}],
  ["entries",x=>{x.stores.entries.splice(1,1)}]
 ];
 for(const [store,mutate] of cases){
  const next=structuredClone(original);mutate(next);
  // Both snapshots must independently validate and retain exact issued balances.
  // Only the preservation check should refuse the change.
  const after=await auditLegacyRecoveryForMigration(raw(next),asOf);
  assert.deepEqual(after.financialSummary,before.financialSummary);
  await assert.rejects(compareLegacyRecoveryReadback(raw(original),raw(next),asOf),new RegExp("Legacy readback record (count differs|differs) in "+store));
 }
});


import {deflateSync} from "node:zlib";
function pngCRC(bytes){let c=0xffffffff;for(const x of bytes){c^=x;for(let i=0;i<8;i++)c=(c>>>1)^((c&1)?0xedb88320:0)}return (c^0xffffffff)>>>0}
import {newDocument,reviseDocument} from "../src/core/documents.mjs";
import {makeDocumentBackup} from "../src/core/document-backup.mjs";
import {companyBrand,serializeBrands} from "../src/core/company-brand-profiles.mjs";
import {validateR51RecoverySnapshot} from "../src/core/r51-recovery.mjs";
function png(scanline){
 const chunk=(type,bytes)=>{
  const payload=Buffer.concat([Buffer.from(type),bytes]),length=Buffer.alloc(4),crc=Buffer.alloc(4);
  length.writeUInt32BE(bytes.length);crc.writeUInt32BE(pngCRC(payload));
  return Buffer.concat([length,payload,crc]);
 };
 const h=Buffer.alloc(13);h.writeUInt32BE(1,0);h.writeUInt32BE(1,4);h[8]=8;h[9]=6;
 return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk("IHDR",h),chunk("IDAT",deflateSync(Buffer.from(scanline))),chunk("IEND",Buffer.alloc(0))]).toString("base64");
}
const goodLogo=png([0,255,0,0,255]),badLogo=png([5,255,0,0,255]);
function logoDocument(logo){
 return {kind:"invoice",currency:"USD",style:"classic",business:"Synthetic Business",customer:"Synthetic Customer",number:"PNG-1",issueDate:date,dueDate:date,discount:"0",shipping:"0",shippingRate:"0",notes:"",inclusive:false,lines:[{description:"Fixture",quantity:"1",price:"10",taxRate:"0"}],logo};
}
function logoFixture(location,logo){
 const a=fixture(),d=newDocument(logoDocument(logo),"logo-doc");
 switch(location){
  case "document":a.stores.documents.push([d.id,d]);break;
  case "history":a.stores.documents.push([d.id,reviseDocument(d,0,{...logoDocument(goodLogo),notes:"Revised"})]);break;
  case "current":a.stores.workspace.push(["current",d.document]);break;
  case "preImport":a.stores.workspace.push(["preImport",makeDocumentBackup([d],[],asOf)]);break;
  default:a.stores.workspace.push([location,serializeBrands([companyBrand("Synthetic Business",logo)])]);
 }
 return a;
}
test("migration verifies decoded PNGs in current and historical documents, quick draft, recovery point and both brand collections",async()=>{
 for(const location of ["document","history","current","preImport","companyBrandProfiles","companyBrandProfilesBeforeImport"]){
  const good=raw(logoFixture(location,goodLogo)),bad=raw(logoFixture(location,badLogo));
  // Both are structurally accepted by the predecessor; only the new migration gate rejects damaged pixels.
  await validateR51RecoverySnapshot(bad,asOf);
  await auditLegacyRecoveryForMigration(good,asOf);
  await assert.rejects(auditLegacyRecoveryForMigration(bad,asOf),/PNG scanline filter/,location);
  await assert.rejects(compareLegacyRecoveryReadback(bad,bad,asOf),/PNG scanline filter/,location);
 }
});

import {verifyInactiveV7LegacyReadback} from "../src/core/legacy-migration-audit.mjs";
// Controlled request scheduler, not a browser substitute. Actual native IDB
// three-engine evidence is required before migration activation.
function preservationDB(a,{allocation=false,abort=false,omit=null,early=false}={}){
 const data=structuredClone({...a.stores,quoteAllocations:allocation?[["bad",{id:"bad"}]]:[]});
 if(omit)delete data[omit];
 const names=Object.keys(data);let txCount=0,mode,committed=false;
 const db={version:7,name:"bds-split-preservation-fixture-test",objectStoreNames:{length:names.length,contains:n=>names.includes(n)},
  transaction(requested,m){
   txCount++;mode=m;assert.deepEqual(requested,["documents","invoices","operations","entries","workspace","quoteAllocations"]);
   let ended=false,done=0;
   // Freeze request snapshot at transaction creation to model a single read lock.
   const snapshot=structuredClone(data);
   const tx={error:null,abort(){if(!ended){ended=true;queueMicrotask(()=>tx.onabort())}},
    objectStore(name){
     return {keyPath:name==="workspace"?null:name==="entries"?"key":"id",autoIncrement:false,openCursor(){
      let i=0;const req={};
      const next=()=>queueMicrotask(()=>{
       if(ended)return;
       const row=snapshot[name][i++];
       if(row){req.result={primaryKey:row[0],value:row[1],continue:next};req.onsuccess();return}
       req.result=null;req.onsuccess();done++;
       if(done===names.length&&!ended){ended=true;if(abort)tx.onabort();else{committed=true;tx.oncomplete()}}
      });
      if(!early)next();return req;
     }};
    }};
   if(early)queueMicrotask(()=>{ended=true;tx.oncomplete()});
   return tx;
  }};
 return {db,stats:()=>({txCount,mode,committed})};
}
test("pre-activation V7 readback checks all five legacy stores in one completed readonly transaction",async()=>{
 const a=fixtureWithOperationsAndLibrary(),f=preservationDB(a);
 const proof=await verifyInactiveV7LegacyReadback(f.db,raw(a),asOf);
 assert.equal(proof.legacyEvidencePreserved,true);
 assert.deepEqual(f.stats(),{txCount:1,mode:"readonly",committed:true});
});
test("pre-activation readback refuses omitted stores, existing allocations, tampered records and aborted or incomplete read",async()=>{
 const a=fixtureWithOperationsAndLibrary(),before=raw(a);
 for(const opts of [{omit:"entries"},{allocation:true},{abort:true},{early:true}]){
  const f=preservationDB(a,opts);
  await assert.rejects(verifyInactiveV7LegacyReadback(f.db,before,asOf));
 }
 const altered=structuredClone(a);altered.stores.entries.pop();
 await assert.rejects(verifyInactiveV7LegacyReadback(preservationDB(altered).db,before,asOf),/record count differs in entries/);
 const active=structuredClone(a);active.stores.workspace.push(["splitAllocationGeneration",{generation:7,scope:"bds-split-allocation"}]);
 await assert.rejects(verifyInactiveV7LegacyReadback(preservationDB(active).db,before,asOf),/unrecognized workspace entry/);
 const unsafelyCloned=structuredClone(a);unsafelyCloned.stores.entries[0][1].extra=new Date();
 await assert.rejects(verifyInactiveV7LegacyReadback(preservationDB(unsafelyCloned).db,before,asOf),/without loss/);
 const f=preservationDB(a);f.db.name="bds-private-tracker";
 await assert.rejects(verifyInactiveV7LegacyReadback(f.db,before,asOf),/isolated/);
 assert.equal(f.stats().txCount,0);
});

import {rehearseInactiveV7Upgrade} from "../src/core/legacy-migration-audit.mjs";
const rehearsalName="bds-split-preservation-fixture-test";
function upgradeFixture(a,{catalogVersion=6,oldVersion=6,blocked=false,wrongIndex=false}={}){
 let opens=0,created=0,aborted=0,committed=false;
 const rows=structuredClone(a.stores),names=Object.keys(rows);
 const idb={databases:async()=>[{name:rehearsalName,version:catalogVersion}],open(name,version){
  opens++;assert.equal(name,rehearsalName);assert.equal(version,7);
  const r={};let stopped=false,completed=0;
  const db=preservationDB(a).db;
  db.objectStoreNames={length:names.length,contains:n=>names.includes(n)};
  db.close=()=>{};
  db.createObjectStore=(name,opts)=>{assert.equal(name,"quoteAllocations");assert.deepEqual(opts,{keyPath:"id"});created++;};
  const tx={abort(){if(stopped)return;stopped=true;aborted++;r.error=Error("AbortError");queueMicrotask(()=>r.onerror())},
   objectStore(n){
    const defs=n==="documents"?[["workflowKey","workflowKey",true],["sourceDocumentId","sourceDocumentId",false]]:n==="invoices"?[["sourceRoot","sourceRoot",!wrongIndex],["businessNumber",["businessKey","numberKey"],true]]:[];
    return {keyPath:n==="workspace"?null:n==="entries"?"key":"id",autoIncrement:false,indexNames:{length:defs.length,contains:k=>defs.some(d=>d[0]===k)},
     index(key){const d=defs.find(x=>x[0]===key);return {keyPath:d[1],unique:d[2],multiEntry:false}},
     openCursor(){let i=0;const req={};const next=()=>queueMicrotask(()=>{
      if(stopped)return;
      const pair=rows[n][i++];
      req.result=pair?{primaryKey:pair[0],value:pair[1],continue:next}:null;req.onsuccess();
      if(!pair&&++completed===names.length&&!stopped){committed=true;db.objectStoreNames={length:6,contains:k=>names.includes(k)||k==="quoteAllocations"};r.onsuccess()}
     });next();return req}
    };
   }};
  r.result=db;r.transaction=tx;
  queueMicrotask(()=>{if(blocked)r.onblocked();r.onupgradeneeded({oldVersion,newVersion:7})});
  return r;
 }};
 return {idb,stats:()=>({opens,created,aborted,committed})};
}
test("confirmed rehearsal adds only one empty store after exact predecessor compare and completes readback",async()=>{
 const a=fixtureWithOperationsAndLibrary(),f=upgradeFixture(a);
 const proof=await rehearseInactiveV7Upgrade(rehearsalName,{beforeRaw:raw(a),asOf,confirmed:true,idb:f.idb});
 assert.equal(proof.inactiveUpgradeCommitted,true);assert.equal(proof.legacyEvidencePreserved,true);
 assert.deepEqual(f.stats(),{opens:1,created:1,aborted:0,committed:true});
});
test("stale backup, schema drift, blocked-late request and missing predecessor abort before changing schema",async()=>{
 const a=fixtureWithOperationsAndLibrary(),beforeRaw=raw(a);
 const changed=structuredClone(a);changed.stores.workspace.at(-1)[1]="dark";
 for(const [f,pattern] of [[upgradeFixture(changed),/records changed/],[upgradeFixture(a,{wrongIndex:true}),/predecessor index/],[upgradeFixture(a,{blocked:true}),/blocked/],[upgradeFixture(a,{oldVersion:0}),/predecessor changed/]]){
  await assert.rejects(rehearseInactiveV7Upgrade(rehearsalName,{beforeRaw,asOf,confirmed:true,idb:f.idb}),pattern);
  assert.deepEqual(f.stats(),{opens:1,created:0,aborted:1,committed:false});
 }
 const no=upgradeFixture(a,{catalogVersion:7});
 await assert.rejects(rehearseInactiveV7Upgrade(rehearsalName,{beforeRaw,asOf,confirmed:true,idb:no.idb}),/not confirmed/);
 assert.equal(no.stats().opens,0);
 await assert.rejects(rehearseInactiveV7Upgrade("bds-private-tracker",{beforeRaw,asOf,confirmed:true,idb:no.idb}),/isolated/);
 await assert.rejects(rehearseInactiveV7Upgrade(rehearsalName,{beforeRaw,asOf,confirmed:false,idb:no.idb}),/confirmed/);
 assert.equal(no.stats().opens,0);
});

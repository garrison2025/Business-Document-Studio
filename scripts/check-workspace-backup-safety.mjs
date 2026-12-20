import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {makeDocumentBackup,parseDocumentBackup} from "../src/core/document-backup.mjs";
import {newDocument} from "../src/core/documents.mjs";
import {party} from "../src/core/library.mjs";

export async function checkWorkspaceBackupSafety(browser,base) {
 const today=new Date().toISOString().slice(0,10);
 const lines=Array.from({length:1000},(_,i)=>({
  description:"Synthetic line "+String(i+1).padStart(4,"0")+" "+("Allowed test detail ").repeat(23),
  quantity:"1",price:"1.25",taxRate:"0"
 }));
 const params={kind:"invoice",currency:"USD",style:"classic",business:"Synthetic issuer",customer:"Synthetic recipient",issueDate:today,dueDate:today,discount:"0",shipping:"0",shippingRate:"0",notes:"Synthetic backup check. No real records.",inclusive:false};
 const documents=Array.from({length:20},(_,i)=>newDocument({...params,number:"SYNTHQA-BACKUP-"+(i+1),lines},"synth-workspace-cap-"+String(i+1).padStart(2,"0")));
 const ws={library:[],quickDraft:null,settings:{theme:"light"}};
 const raw=makeDocumentBackup(documents,[],today,[],ws),archive=Buffer.from(raw);
 assert.ok(archive.length>10*1024*1024&&archive.length<12*1024*1024);
 const attachmentFixture=JSON.parse(makeDocumentBackup([newDocument({...params,number:"SYNTHQA-BACKUP-REJECTED",lines:[lines[0]]},"synth-workspace-rejected")],[],today,[],ws));
 attachmentFixture.documents[0].document.lines[0].attachments=[{id:"qa",name:"SYNTH.txt",dataBase64:"eA=="}];

 const context=await browser.newContext({viewport:{width:390,height:844},acceptDownloads:true});
 try {
  const tab=await context.newPage(),errors=[],badRequests=[];
  tab.on("pageerror",e=>errors.push(e.message));
  tab.on("request",r=>{
   const url=r.url();
   if((!url.startsWith(base+"/")&&!url.startsWith("blob:"))||r.method()!=="GET"||r.postData()||/SYNTHQA/i.test(url))badRequests.push(url);
  });
  const at=id=>tab.locator("#"+id);
  const open=async()=>{
   await at("documentPanel").locator("summary").first().click();
   await tab.waitForFunction(()=>!document.querySelector("#importDocumentBackup").disabled);
  };
  const storeState=()=>tab.evaluate(async()=>{
   const m=await import("/workspace/document-store.mjs"),saved=await m.listDocuments(),recovery=await m.previousWorkspaceBackup();
   return {count:saved.length,lines:saved.reduce((n,r)=>n+r.document.lines.length,0),recovery:recovery??null};
  });
  const fill=(name,buffer)=>at("documentBackupFile").setInputFiles({name,mimeType:"application/json",buffer});
  const notice=text=>tab.waitForFunction(({text})=>document.querySelector("#backupImportStatus").textContent.includes(text),{text},{timeout:20000});
  await tab.goto(base+"/workspace/",{waitUntil:"domcontentloaded"});
  await open();
  assert.deepEqual(await storeState(),{count:0,lines:0,recovery:null});
  const accepted=tab.waitForEvent("dialog",{timeout:20000}).then(async d=>{assert.match(d.message(),/Import 20 saved documents/);await d.accept();});
  await Promise.all([accepted,fill("synthetic-over-old-workspace-limit.json",archive)]);
  await notice("Backup imported: 20 documents");
  const before=await storeState();
  assert.equal(before.count,20);
  assert.equal(before.lines,20000);
  assert.deepEqual(JSON.parse(before.recovery).documents,[]);
  await tab.reload({waitUntil:"domcontentloaded"});await open();
  assert.deepEqual(await storeState(),before);

  let rejectionDialogs=0;
  tab.on("dialog",async d=>{rejectionDialogs++;await d.dismiss();});
  await fill("synthetic-unsupported-line-attachment.json",Buffer.from(JSON.stringify(attachmentFixture)));
  await notice("File attachments cannot be restored by this version. Keep the original backup. No saved data changed.");
  assert.equal(rejectionDialogs,0);
  assert.deepEqual(await storeState(),before);

  const [download]=await Promise.all([tab.waitForEvent("download",{timeout:20000}),at("exportDocumentBackup").click()]);
  assert.equal(download.suggestedFilename(),"document-library-backup.json");
  assert.deepEqual(await readFile(await download.path()),archive);
  await tab.waitForFunction(()=>document.querySelector("#documentStatus").textContent.includes("supports workspace backups larger than 10 MiB"));
  assert.deepEqual({errors,badRequests},{errors:[],badRequests:[]});
  console.log("Workspace backup safety: supersized-legacy archive "+archive.length+" bytes, 20,000 synthetic rows imported/reloaded/re-exported exactly; nested attachment rejected without changing records or pre-import recovery.");
 } finally { await context.close(); }
 await checkStaleWorkspaceApproval(browser,base,today,params,lines[0]);
 await checkLegacyQuoteLinkNotice(browser,base,today);
}

export async function checkStaleWorkspaceApproval(browser,base,today,params,line){
 const input=number=>({...params,number,lines:[line]});
 const record=(number,id)=>newDocument(input(number),id);
 const seed=makeDocumentBackup([record("SYNTHQA-REVIEW-SEED","synthetic-stale-seed")],[],today,[],{library:[],quickDraft:null});
 const pending=newDocument(input("SYNTHQA-REVIEW-QUICK"),"synthetic-stale-quick").document;
 const shortcut=party("customer","SYNTHQA-REVIEW-SHORTCUT");
 const reviewArchive=makeDocumentBackup([record("SYNTHQA-REVIEW-INCOMING","synthetic-stale-incoming")],[],today,[],{library:[shortcut],quickDraft:pending});
 const replacementRecovery=makeDocumentBackup([record("SYNTHQA-OLDER-SNAPSHOT","synthetic-stale-recovery")],[],today,[],{library:[],quickDraft:null});
 const context=await browser.newContext({viewport:{width:390,height:844}}),errors=[],badRequests=[];
 try{
  const tab=await context.newPage(),writer=await context.newPage();
  for(const p of [tab,writer]){
   p.on("pageerror",e=>errors.push(e.message));
   p.on("request",r=>{
    if(!r.url().startsWith(base+"/")||r.method()!=="GET"||r.postData()||/SYNTHQA/i.test(r.url()))badRequests.push(r.url());
   });
   await p.goto(base+"/workspace/",{waitUntil:"domcontentloaded"});
   await p.locator("#documentPanel > summary").click();
   await p.locator("#importDocumentBackup").waitFor({state:"visible"});
   await p.waitForFunction(()=>!document.querySelector("#importDocumentBackup").disabled);
  }
  const at=id=>tab.locator("#"+id);
  const state=()=>writer.evaluate(async()=>{
   const {tx,previousWorkspaceBackup}=await import("/workspace/document-store.mjs");
   const stores=["documents","invoices","operations","entries","workspace"];
   const saved=await tx(stores,"readonly",(t,q,done)=>{
    const result={};
    const reads=stores.map(name=>[name,t.objectStore(name).getAll()]);
    reads.push(["workspaceKeys",t.objectStore("workspace").getAllKeys()]);
    reads.forEach(([key,r],i)=>q(r,value=>{result[key]=value;if(i===reads.length-1)done(result)}));
   });
   return {...saved,recovery:await previousWorkspaceBackup()};
  });
  const review=async bytes=>{
   const [chooser]=await Promise.all([tab.waitForEvent("filechooser"),at("importDocumentBackup").click()]);
   const shown=tab.waitForEvent("dialog",{timeout:20000});
   const loaded=chooser.setFiles({name:"synthetic-preflight-witness.json",mimeType:"application/json",buffer:Buffer.from(bytes)});
   const dialog=await shown;
   assert.equal(dialog.type(),"confirm");
   assert.match(dialog.message(),/Import 1 saved documents/);
   return {dialog,loaded};
  };
  const notice=text=>tab.waitForFunction(text=>document.querySelector("#backupImportStatus").textContent.includes(text),text,{timeout:9000});
  const answer=async({dialog,loaded},accept)=>{await (accept?dialog.accept():dialog.dismiss());await loaded;};
  const rejected=async()=>{
   const outcome=await tab.waitForFunction(()=>{
    const text=document.querySelector("#backupImportStatus").textContent;
    return /workspace changed after preview|^Backup imported:/.test(text)&&text;
   },null,{timeout:9000});
   assert.match(await outcome.jsonValue(),/^The saved workspace changed after preview/);
  };
  await answer(await review(seed),true);
  await notice("Backup imported: 1 documents");
  await at("notes").fill("Unsaved synthetic edit in the current editor.");
  const before=await state();
  assert.ok(before.recovery);
  const stale=await review(reviewArchive);
  await writer.evaluate(async input=>{
   // This is the existing writer, unchanged in this patch. It sends no witness or counter.
   const {saveDocument}=await import("/workspace/document-store.mjs");
   await saveDocument(input);
  },input("SYNTHQA-OTHER-TAB"));
  const afterWrite=await state();
  assert.equal(afterWrite.documents.length,before.documents.length+1);
  assert.equal(afterWrite.recovery,before.recovery);
  await answer(stale,true);
  await rejected();
  assert.deepEqual(await state(),afterWrite,"stale approval wrote a document, draft, shortcut, or recovery data");
  assert.equal(await at("notes").inputValue(),"Unsaved synthetic edit in the current editor.");

  // A separate flow can replace the recovery copy while leaving the imported graph
  // unchanged. It must also invalidate the approval, not overwrite that copy.
  const recoveryDrift=await review(reviewArchive);
  await writer.evaluate(async raw=>{
   const {tx}=await import("/workspace/document-store.mjs");
   await tx(["workspace"],"readwrite",(t,q,done)=>q(t.objectStore("workspace").put(raw,"preImport"),done));
  },replacementRecovery);
  const afterRecovery=await state();
  assert.deepEqual(afterRecovery.documents,afterWrite.documents);
  assert.equal(afterRecovery.recovery,replacementRecovery);
  await answer(recoveryDrift,true);
  await rejected();
  assert.deepEqual(await state(),afterRecovery);

  await answer(await review(reviewArchive),false);
  await notice("Import canceled");
  assert.deepEqual(await state(),afterRecovery);
  assert.equal(await at("notes").inputValue(),"Unsaved synthetic edit in the current editor.");

  await answer(await review(reviewArchive),true);
  await notice("Backup imported: 1 documents");
  const final=await state();
  assert.equal(final.documents.length,3);
  assert.ok(final.documents.some(r=>r.document.number==="SYNTHQA-OTHER-TAB"));
  assert.ok(final.documents.some(r=>r.id==="synthetic-stale-incoming"));
  assert.deepEqual(final.entries,[shortcut]);
  assert.deepEqual(final.workspace[final.workspaceKeys.indexOf("current")],pending);
  assert.deepEqual(JSON.parse(final.recovery).documents,afterRecovery.documents);
  assert.deepEqual(JSON.parse(final.recovery).library,[]);
  assert.equal(JSON.parse(final.recovery).quickDraft,null);
  assert.equal(await at("notes").inputValue(),"Unsaved synthetic edit in the current editor.");
  assert.deepEqual({errors,badRequests},{errors:[],badRequests:[]});
  console.log("Workspace backup review: another tab's saved document or recovery change vetoes the stale approval with zero import writes; Cancel preserves state; fresh approval commits; unsaved editor text stays intact.");
 }finally{await context.close();}
}

async function checkLegacyQuoteLinkNotice(browser,base,today){
 // Produced by the actual V0.22 converter with the V0.23 explicit sent→accepted fixture.
 const raw=(await readFile(new URL("../test/fixtures/legacy-issued-quote-invoice.json",import.meta.url),"utf8")).trim();
 const expected=parseDocumentBackup(raw,today),quote=expected.documents.find(d=>d.kind==="quote");
 const invoice=expected.documents.find(d=>d.kind==="invoice");
 assert.equal(invoice.sourceDocumentId,quote.id);
 assert.equal(invoice.sourceRevision,quote.quoteLifecycle.issuedRevision);
 assert.equal(expected.invoices[0].events[0].amount,"100.00");
 const context=await browser.newContext({viewport:{width:390,height:844}}),errors=[],bad=[];
 try{
  const tab=await context.newPage(),at=id=>tab.locator("#"+id);
  tab.on("pageerror",e=>errors.push(e.message));
  tab.on("request",r=>{if(!r.url().startsWith(base+"/")||r.method()!=="GET"||r.postData())bad.push(r.url());});
  await tab.goto(base+"/workspace/",{waitUntil:"domcontentloaded"});
  await at("documentPanel").locator("summary").first().click();
  await tab.waitForFunction(()=>!document.querySelector("#importDocumentBackup").disabled);
  const state=()=>tab.evaluate(async today=>{
   const m=await import("/workspace/document-store.mjs");
   return {raw:await m.exportDocumentBackup(today),recovery:await m.previousWorkspaceBackup()??null};
  },today);
  const before=await state();assert.deepEqual(parseDocumentBackup(before.raw,today).documents,[]);assert.equal(before.recovery,null);
  const acknowledge=async yes=>{
   const confirmed=tab.waitForEvent("dialog",{timeout:15000}).then(async d=>{
    assert.equal(d.type(),"confirm");
    assert.match(d.message(),/Import 2 saved documents and 1 tracker invoices/);
    assert.match(d.message(),/Quote history: 1 invoice record links to earlier issued quote versions rather than their later accepted versions/);
    assert.match(d.message(),/This can happen in older backups.*keeps the original links, amounts, and payments/);
    assert.ok(!d.message().includes(quote.id)&&!d.message().includes(quote.document.customer));
    await (yes?d.accept():d.dismiss());
   });
   await Promise.all([confirmed,at("documentBackupFile").setInputFiles({name:"synthetic-legacy-quote.json",mimeType:"application/json",buffer:Buffer.from(raw)})]);
  };
  const status=text=>tab.waitForFunction(text=>document.querySelector("#backupImportStatus").textContent.includes(text),text,{timeout:12000});
  await acknowledge(false);await status("Import canceled. No saved data changed.");assert.deepEqual(await state(),before);
  await acknowledge(true);await status("Backup imported: 2 documents");
  const after=await state(),actual=parseDocumentBackup(after.raw,today);
  const byId=(a,b)=>a.id.localeCompare(b.id);
  assert.deepEqual(actual.documents.sort(byId),expected.documents.sort(byId));
  assert.deepEqual(actual.invoices,expected.invoices);
  assert.deepEqual(JSON.parse(after.recovery),JSON.parse(before.raw));
  assert.doesNotMatch(after.raw,/earlierIssuedQuoteLinks|Quote history:/);
  assert.deepEqual({errors,bad},{errors:[],bad:[]});
  console.log("Legacy quote-link preview: native confirm disclosed the historical revision; Cancel preserved empty data; explicit confirm restored original source, invoice, and payment unchanged.");
 }finally{await context.close();}
}

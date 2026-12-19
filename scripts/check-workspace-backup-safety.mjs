import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {makeDocumentBackup} from "../src/core/document-backup.mjs";
import {newDocument} from "../src/core/documents.mjs";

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
}

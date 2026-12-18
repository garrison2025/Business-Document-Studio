import assert from "node:assert/strict";
import {createServer} from "node:http";
import {readFile} from "node:fs/promises";
import {extname,resolve} from "node:path";
import {chromium,firefox,webkit} from "playwright";
const engines={chromium:[chromium,"chromium_headless_shell-1194/chrome-linux/headless_shell",320],
 firefox:[firefox,"firefox-1495/firefox/firefox",1440],
 webkit:[webkit,"webkit-2215/pw_run.sh",390]};
const engine=process.argv[2]??"chromium",[runner,bin,width]=engines[engine],candidate=resolve("dist/site"),baseline=resolve(process.env.BDS_LEGACY_DIST??"../bds-g02-formal-00d9-baseline-dist/dist/site");
const paused=resolve("dist/formal-replacement-pause/site");
assert.match(await readFile(paused+"/workspace/replacement-store.mjs","utf8"),/export const replacementWritesEnabled=false/);
assert.equal(await readFile(paused+"/_headers","utf8"),await readFile(candidate+"/_headers","utf8"),"Rollback must keep production security and indexing settings");
const headers=Object.fromEntries((await readFile(candidate+"/_headers","utf8")).trim().split("\n").slice(1).map(line=>{const i=line.indexOf(":");return[line.slice(0,i).trim(),line.slice(i+1).trim()]}));
let mode="legacy";
const server=createServer(async(req,res)=>{
 try{
  const pathname=new URL(req.url,"http://local.invalid").pathname.replace(/\/$/,"/index.html");
  const stale={oldDocument:"/workspace/document-store.mjs",oldTracker:"/workspace/tracker.mjs",
   oldBackup:"/workspace/core/document-backup.mjs",oldTrackerStore:"/workspace/tracker-store.mjs"};
  const root=mode==="paused"?paused:mode==="legacy"||stale[mode]===pathname?baseline:candidate,file=resolve(root,"."+pathname);
  if(!file.startsWith(root+"/"))throw Error("invalid path");
  const data=await readFile(file);
  res.writeHead(200,{...headers,"Cache-Control":"no-store","Content-Type":{".html":"text/html; charset=utf-8",".css":"text/css",".mjs":"text/javascript"}[extname(file)]??"application/octet-stream"}).end(data);
 }catch{res.writeHead(404,headers).end();}
});
await new Promise(r=>server.listen(0,"127.0.0.1",r));
const base="http://127.0.0.1:"+server.address().port,edit=base+"/workspace/invoice-generator/",tracker=base+"/workspace/invoice-tracker/";
const first="QA-FORMAL-VOID",replacement="QA-FORMAL-NEW",second="QA-ANOTHER-VOID",errors=[],external=[];
let browser;
try{
 browser=await runner.launch(process.env.BDS_BROWSER_ROOT?{executablePath:resolve(process.env.BDS_BROWSER_ROOT,bin)}:{});
 const createContext=async()=>{
  const c=await browser.newContext({viewport:{width,height:790},acceptDownloads:true,serviceWorkers:"block"});
  await c.route("**/*",route=>{
   const u=new URL(route.request().url());if(u.origin===base&&route.request().method()==="GET")return route.continue();
   if(!["blob:","data:"].includes(u.protocol))external.push(u.href);
   return route.abort();
  });return c;
 };
 const createPage=async c=>{
  const p=await c.newPage();p.on("pageerror",e=>{errors.push(String(e));console.error(e.message);});p.on("dialog",d=>d.accept());return p;
 };
 const l=(p,id)=>p.locator("#"+id);
 // Asking for no DB version reads its actual current schema without an upgrade.
 const schema=p=>p.evaluate(()=>new Promise((ok,no)=>{const r=indexedDB.open("bds-private-tracker");r.onerror=()=>no(r.error);r.onsuccess=()=>{const db=r.result,v=db.version;db.close();ok(v)}}));
 const waitReview=async p=>{try{await l(p,"formalReplacementReview").waitFor({timeout:5000})}catch(e){throw Error("Review unavailable. Status: "+await l(p,"status").textContent()+"; editor: "+await l(p,"documentStatus").textContent()+"; form: "+await l(p,"error").textContent(),{cause:e});}};
 const has=(p,id,match)=>l(p,id).filter({hasText:match}).waitFor({timeout:9000});
 const openPanel=async p=>{
  await p.locator("#main-content:not([inert])").waitFor({timeout:9000});
  if(await l(p,"documentPanel").getAttribute("open")===null)await p.click("#documentPanel > summary");
  await p.waitForFunction(()=>!document.getElementById("savedDocument").disabled,{},{timeout:9000});
 };
 const openDoc=async(p,id)=>{
  await openPanel(p);await l(p,"savedDocument").selectOption(id);await l(p,"openDocument").click();await has(p,"documentStatus","Saved document opened");
 };
 const download=async(p,id="exportDocumentBackup")=>{
  const [d]=await Promise.all([p.waitForEvent("download"),l(p,id).click()]);
  return readFile(await d.path(),"utf8");
 };
 const fill=async(p,n,b="Synthetic issuer")=>{
  for(const [id,value] of [["business",b],["customer","Synthetic client"],["number",n],["notes","Historical synthetic note"]])await l(p,id).fill(value);
  await p.locator('[data-key="description"]').fill("Synthetic item");
  await p.locator('[data-key="price"]').fill("100");
 };
 const createIssued=async(p,n)=>{
  await p.goto(edit);await openPanel(p);await fill(p,n);await l(p,"saveDocument").click();
  await has(p,"documentStatus","Document saved");const id=await l(p,"savedDocument").inputValue();
  await l(p,"issue").click();await has(p,"status","Issued invoice added");return id;
 };
 const voidInvoice=async(p,n)=>{
  await p.goto(tracker);await l(p,"search").fill(n);
  await p.getByRole("button",{name:"View ledger"}).click();
  await p.click("#voidPanel summary");await l(p,"voidBy").fill("Synthetic reviewer");await l(p,"voidReason").fill("Synthetic order canceled");
  await l(p,"voidConfirmed").check();await l(p,"voidInvoice").click();await has(p,"trackerStatus","Original record retained");
 };
 const context=await createContext(),legacy=await createPage(context),p=await createPage(context),other=await createPage(context);
 const originalId=await createIssued(p,first);
 await voidInvoice(p,first);const unlinkedId=await createIssued(p,second);await voidInvoice(p,second);
 await legacy.goto(edit);await openPanel(legacy);
 // The Stationer editor hides the older theme switch. Load a real v4-shaped
 // settings-only backup through the normal import control; do not poke IndexedDB.
 const priorSettings={type:"bds-document-library",schemaVersion:4,documents:[],invoices:[],operations:[],library:[],quickDraft:null,settings:{theme:"dark"}};
 await l(legacy,"documentBackupFile").setInputFiles({name:"synthetic-v4-settings.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(priorSettings))});
 await has(legacy,"backupImportStatus","Backup imported:");
 await legacy.waitForFunction(()=>!document.getElementById("theme").disabled&&document.body.classList.contains("dark"));
 await openDoc(legacy,originalId);
 const beforeRaw=await download(legacy),before=JSON.parse(beforeRaw);
 assert.equal(before.schemaVersion,4);assert.equal(before.invoices.length,2);assert.deepEqual(before.settings,{theme:"dark"});
 mode="active";
 const liveResponse=await p.goto(edit);assert.equal(liveResponse.status(),200);
 for(const head of ["content-security-policy","x-robots-tag"])assert.equal(liveResponse.headers()[head],headers[head==="content-security-policy"?"Content-Security-Policy":"X-Robots-Tag"]);
 await other.goto(edit);await openDoc(p,originalId);await openDoc(other,originalId);
 assert.equal(await l(p,"formalReplacementStart").isVisible(),true);
 assert.equal(await l(p,"createReplacementDraft").isDisabled(),true);
 assert.equal(await schema(p),4,"visiting the new editor and opening a voided original must not migrate V4");
 assert.equal(await download(p),beforeRaw);
 // A V4 tab deliberately holds its handle open: a blocked opt-in must not
 // upgrade in the background once that tab is closed, until the user retries.
 await legacy.evaluate(()=>new Promise((ok,no)=>{const r=indexedDB.open("bds-private-tracker",4);r.onerror=()=>no(r.error);r.onsuccess=()=>{window.testHeldV4=r.result;ok(true)}}));
 await l(p,"replacementDraftAttest").check();await l(p,"createReplacementDraft").click();
 await has(p,"documentStatus","Close older workspace tabs");
 await legacy.evaluate(()=>window.testHeldV4.close());
 assert.equal(await schema(p),4,"blocked request upgraded the workspace after it reported failure");
 assert.equal(await download(p),beforeRaw);
 await Promise.all([l(p,"replacementDraftAttest").check(),l(other,"replacementDraftAttest").check()]);
 await Promise.all([l(p,"createReplacementDraft").click(),l(other,"createReplacementDraft").click()]);
 for(const tab of [p,other])try{await has(tab,"documentStatus",/No invoice was issued|A replacement already exists/)}catch(e){throw Error("Concurrent creation outcome: "+await l(tab,"documentStatus").textContent(),{cause:e})}
 const winner=(await l(p,"documentStatus").textContent()).includes("No invoice was issued")?p:other,loser=winner===p?other:p;
 assert.equal(await l(winner,"number").inputValue(),"");assert.equal(await l(winner,"pdf").isDisabled(),true);
 assert.match(await l(winner,"pvExample").textContent(),/REPLACEMENT DRAFT/);
 assert.equal(await l(winner,"pvExample").getAttribute("hidden"),null);
 assert.equal(await l(winner,"copyDocument").isDisabled(),true);assert.equal(await l(winner,"deleteDocument").isDisabled(),true);
 const replacementId=await l(winner,"savedDocument").inputValue(),savedDraft=JSON.parse(await download(winner));
 assert.equal(await schema(winner),5);assert.equal(savedDraft.schemaVersion,5);assert.equal(savedDraft.invoices.length,2);assert.equal(savedDraft.documents.length,3);
 assert.deepEqual(savedDraft.settings,{theme:"dark"});
 assert.deepEqual(savedDraft.documents.find(d=>d.id===originalId),before.documents.find(d=>d.id===originalId));
 assert.deepEqual(savedDraft.invoices,before.invoices);
 await l(winner,"number").fill("ｑａ－ｆｏｒｍａｌ－ｖｏｉｄ");
 await l(winner,"saveDocument").click();await has(winner,"documentStatus","Document saved");
 await l(winner,"issue").click();await has(winner,"status","already been used");
 assert.equal(await l(winner,"formalReplacementReview").isVisible(),false);
 await l(winner,"number").fill(replacement);await winner.locator('[data-key="price"]').fill("125.75");
 await l(winner,"issue").click();await has(winner,"status","Save changes");
 await l(winner,"saveDocument").click();await has(winner,"documentStatus","Document saved");
 await l(winner,"issue").click();await waitReview(winner);
 await has(winner,"formalReplacementSummary","USD 125.75");
 assert.match(await l(winner,"formalReplacementSummary").textContent(),/QA-FORMAL-VOID.*USD 100.00/);
 assert.equal(await l(winner,"replacementConfirm").isDisabled(),true);
 assert.equal(await winner.locator("#formalReplacementReview").evaluate(o=>o.getBoundingClientRect().width<=innerWidth&&o.scrollWidth<=o.clientWidth),true);
 await l(winner,"replacementIssueAttest").check();assert.equal(await l(winner,"replacementConfirm").isEnabled(),true);
 await l(winner,"replacementCancel").click();
 assert.equal(await l(winner,"formalReplacementReview").isVisible(),false);
 assert.equal(JSON.parse(await download(winner)).invoices.length,2);
 // Abort the second write after the new tracker record was provisionally added.
 // The originating IDB transaction must roll both records back.
 const preIssueRaw=await download(winner);
 await winner.evaluate(()=>{
  const put=IDBObjectStore.prototype.put;
  IDBObjectStore.prototype.put=function(row,...rest){
   if(this.name==="documents"&&row.formalReplacement&&row.status==="issued"){
    IDBObjectStore.prototype.put=put;
    throw new DOMException("Synthetic replacement storage interruption","QuotaExceededError");
   }
   return put.call(this,row,...rest);
  };
 });
 await l(winner,"issue").click();await waitReview(winner);await l(winner,"replacementIssueAttest").check();
 await l(winner,"replacementConfirm").click();await has(winner,"status","Synthetic replacement storage interruption");
 assert.equal(await download(winner),preIssueRaw,"failure after adding the new ledger entry must revert the entire issue");
 await loser.reload();await openDoc(loser,replacementId);
 for(const t of [winner,loser]){await l(t,"issue").click();await waitReview(t);assert.equal(await l(t,"replacementConfirm").isDisabled(),true);await l(t,"replacementIssueAttest").check();}
 await Promise.all([l(winner,"replacementConfirm").click(),l(loser,"replacementConfirm").click()]);
 for(const t of [winner,loser])await has(t,"status",/Replacement issued locally|changed/);
 const success=(await l(winner,"status").textContent()).includes("Replacement issued")?winner:loser;
 assert.equal(await l(success,"number").isDisabled(),true);assert.equal(await l(success,"pdf").isEnabled(),true);
 const fullRaw=await download(success),full=JSON.parse(fullRaw),oldInvoice=before.invoices.find(r=>r.number===first);
 const currentReplacement=full.invoices.find(r=>r.number===replacement);
 assert.equal(full.schemaVersion,5);assert.deepEqual(full.settings,{theme:"dark"});assert.equal(full.invoices.length,3);
 assert.equal(currentReplacement.total,"125.75");assert.deepEqual(currentReplacement.events,[]);
 assert.deepEqual(full.invoices.find(r=>r.id===oldInvoice.id),oldInvoice);
 assert.deepEqual(full.documents.find(r=>r.id===originalId),before.documents.find(r=>r.id===originalId));
 assert.deepEqual(full.documents.find(r=>r.id===replacementId).formalReplacement,currentReplacement.formalReplacement);
 await l(success,"openReplacementRelation").click();await has(success,"formalReplacementInfo","One linked replacement");
 assert.equal(await l(success,"number").inputValue(),first);assert.equal(await l(success,"replacementDraftAttest").isVisible(),false);
 await l(success,"openReplacementRelation").click();await has(success,"formalReplacementInfo","Replaces voided invoice");assert.equal(await l(success,"number").inputValue(),replacement);
 await legacy.click("#newDocument");await fill(legacy,"QA-LEGACY-WRITE");await legacy.click("#saveDocument");
 await has(legacy,"documentStatus",/version|Version/i);
 const beforeFallback=await download(success);assert.equal(beforeFallback,fullRaw);
 mode="legacy";
 const cold=await createPage(context);await cold.goto(edit);await openPanel(cold);
 await has(cold,"documentStatus",/version|Version/i);
 const versionError=await cold.evaluate(()=>new Promise(resolve=>{
  const q=indexedDB.open("bds-private-tracker",4);q.onerror=()=>resolve(q.error.name);q.onsuccess=()=>{q.result.close();resolve("unexpected open")};
 }));assert.equal(versionError,"VersionError");
 for(const mixed of ["oldDocument","oldTracker","oldBackup","oldTrackerStore"]){
  mode=mixed;
  const stale=await createPage(context);
  if(mixed==="oldTracker"){await stale.goto(tracker);await has(stale,"trackerError","different versions");}
  else{
   await stale.goto(edit);await openPanel(stale);
   if(mixed==="oldBackup"){await l(stale,"exportDocumentBackup").click();await has(stale,"documentStatus","different versions");}
   else await has(stale,"documentStatus","different versions");
  }
  await stale.close();
 }
 mode="paused";
 const paused=await createPage(context);await paused.goto(edit);await openDoc(paused,unlinkedId);
 assert.equal(await l(paused,"createReplacementDraft").isVisible(),false);
 await has(paused,"formalReplacementInfo","Creating replacements is paused");
 await openDoc(paused,replacementId);
 assert.equal(await l(paused,"pdf").isEnabled(),true);
 assert.deepEqual(await paused.evaluate(async()=>{
  const m=await import("/workspace/replacement-store.mjs");
  const a=await Promise.allSettled([m.saveReplacementDraft({},new Date().toISOString().slice(0,10),true),m.issueReplacement({},{},{},new Date().toISOString().slice(0,10),true)]);
  return a.map(r=>r.status==="rejected"&&/temporarily paused/.test(r.reason.message));
 }),[true,true]);
 assert.equal(await download(paused),fullRaw); // v5-compatible rollback keeps all original bytes readable.
 await l(paused,"openReplacementRelation").click();await has(paused,"formalReplacementInfo","One linked replacement");assert.equal(await l(paused,"number").inputValue(),first);
 mode="active";
 const restoredContext=await createContext(),restored=await createPage(restoredContext);await restored.goto(edit);await openPanel(restored);
 const importBackup=raw=>l(restored,"documentBackupFile").setInputFiles({name:"synthetic-backup.json",mimeType:"application/json",buffer:Buffer.from(raw)});
 const corrupt=JSON.parse(fullRaw);delete corrupt.invoices.find(r=>r.number===replacement).formalReplacement;
 await importBackup(JSON.stringify(corrupt));await has(restored,"backupImportStatus","link do not match");
 assert.equal(await schema(restored),4,"corrupt data must not change DB version");
 restored.removeAllListeners("dialog");let warning="";
 restored.once("dialog",async d=>{warning=d.message();await d.dismiss()});
 await importBackup(fullRaw);await has(restored,"backupImportStatus","Import canceled");
 assert.match(warning,/version 5 local storage/);assert.equal(await schema(restored),4,"canceling a valid replacement backup must not upgrade");
 restored.on("dialog",d=>d.accept());
 await importBackup(fullRaw);await has(restored,"backupImportStatus","Backup imported:");
 assert.equal(await schema(restored),5);
 await openDoc(restored,replacementId);await has(restored,"formalReplacementInfo","Replaces voided invoice");
 assert.equal(await restored.locator("body").evaluate(b=>b.classList.contains("dark")),true);
 const restarted=JSON.parse(await download(restored));
 assert.deepEqual(restarted.documents.find(d=>d.id===originalId),before.documents.find(d=>d.id===originalId));
 assert.deepEqual(restarted.invoices.find(r=>r.number===replacement).formalReplacement,currentReplacement.formalReplacement);
 await restored.goto(tracker);await l(restored,"backup").click();await has(restored,"trackerError","full library JSON");
 await l(restored,"search").fill(first);await restored.getByRole("button",{name:"View ledger"}).click();
 await has(restored,"detailBalance","USD 0.00");assert.equal(await l(restored,"transactionPanel").isVisible(),false);
 await l(restored,"search").fill(replacement);await restored.getByRole("button",{name:"View ledger"}).click();await has(restored,"detailBalance","USD 125.75");
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
 console.log(JSON.stringify({engine,version:browser.version(),width,legacySchema:4,dbDowngrade:versionError,backupSchema:5,
  ordinaryVisitsKeepV4:true,blockedUpgradeCanceled:true,canceledImportKeepsV4:true,oneDraftDespiteRace:true,oneIssueDespiteRace:true,failedSecondWriteRollsBack:true,cancelNoWrite:true,forcedReview:true,immutableOriginal:true,
  rollbackExportByteEqual:true,pausedWritesRejected:2,staleAssetCombinationsFailClosed:4,themeRoundTrip:true,corruptLinkRejected:true,restoredOutstanding:"USD 125.75",requestsOutsideLocalOrigin:0}));
}finally{await browser?.close();await new Promise(r=>server.close(r));}

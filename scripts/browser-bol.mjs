import assert from "node:assert/strict";
import {createServer} from "node:http";
import {readFile,mkdir} from "node:fs/promises";
import {resolve,extname} from "node:path";
import {chromium} from "playwright";
const root=resolve("dist/site"),mime={".html":"text/html; charset=utf-8",".css":"text/css",".mjs":"text/javascript",".png":"image/png",".pdf":"application/pdf",".docx":"application/vnd.openxmlformats-officedocument.wordprocessingml.document",".xlsx":"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"};
const server=createServer(async(req,res)=>{try{const p=new URL(req.url,"http://localhost").pathname,f=resolve(root,"."+p+(p.endsWith("/")?"index.html":""));assert.ok(f.startsWith(root+"/"));const bytes=await readFile(f);res.writeHead(200,{"Content-Type":mime[extname(f)]||"application/octet-stream","Content-Security-Policy":"default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; font-src 'self'; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'","X-Robots-Tag":"noindex, nofollow"});res.end(bytes)}catch{if(!res.headersSent)res.writeHead(404);res.end()}});
await new Promise(r=>server.listen(0,"127.0.0.1",r));const origin="http://127.0.0.1:"+server.address().port;
let browser;
try{
 browser=await chromium.launch({headless:true});const context=await browser.newContext({viewport:{width:1440,height:900},acceptDownloads:true}),page=await context.newPage();
 const errors=[],external=[];context.on("request",r=>{if(!r.url().startsWith(origin+"/")&&!r.url().startsWith("blob:"))external.push(r.url())});
 page.on("pageerror",e=>errors.push(e.message));page.on("dialog",d=>d.accept());
 const url=origin+"/workspace/bill-of-lading-generator/index.html";
 await page.goto(origin+"/bill-of-lading-generator/index.html");
 assert.equal(await page.locator("a[download]").count(),6);
 for(const link of await page.locator("a[download]").all()){
  const href=await link.getAttribute("href"),r=await context.request.get(origin+href);assert.equal(r.status(),200);const bytes=await r.body();assert.equal(bytes.subarray(0,href.endsWith(".pdf")?5:2).toString(),href.endsWith(".pdf")?"%PDF-":"PK");
 }
 assert.match(await page.locator(".bol-example").innerText(),/290 lb/);
 await page.locator(".bol-document-preview").scrollIntoViewIfNeeded();await page.locator(".bol-document-preview").evaluate(img=>img.decode());
 for(const width of [320,390,1440]){await page.setViewportSize({width,height:900});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),"P84 public overflow "+width)}
 await page.goto(url);await page.locator("#previewStatus").waitFor();
 assert.equal(await page.locator("#pdf").isDisabled(),true);
 await page.locator('[name="number"]').fill("AUTO-INCOMPLETE");
 await page.waitForFunction(()=>document.querySelector("#saveStatus").textContent.includes("Auto-saved locally"));
 await page.reload();await page.locator("#savedDrafts option").filter({hasText:"AUTO-INCOMPLETE"}).waitFor({state:"attached"});
 await page.locator("#autosave").uncheck();
 await page.locator('[name="number"]').fill("INCOMPLETE");await page.locator("#saveDraft").click();
 await page.waitForFunction(()=>document.querySelector("#saveStatus").textContent.includes("Saved locally"));
 await page.reload();await page.locator("#savedDrafts option").filter({hasText:/^INCOMPLETE/}).waitFor({state:"attached"});await page.locator("#autosave").uncheck();
 await page.locator("#savedDrafts").selectOption({label:"INCOMPLETE · revision 0"});await page.locator("#openDraft").click();
 await page.waitForFunction(()=>document.querySelector('[name="number"]').value==="INCOMPLETE");
 await page.locator("#example").click();await page.waitForFunction(()=>document.querySelector("#previewStatus").textContent==="Ready to export");
 const paper=page.locator("#bolPaper");assert.match(await paper.innerText(),/Package total: box\s+7/);assert.match(await paper.innerText(),/Weight total \(lb\)\s+290/);
 await page.locator("#saveDraft").click();await page.waitForFunction(()=>document.querySelector("#saveStatus").textContent.includes("Saved locally"));
 await page.locator('[name="number"]').fill("DEMO-BOL-UPDATED");await page.locator("#saveDraft").click();
 await page.waitForFunction(()=>document.querySelector("#saveStatus").textContent.includes("revision 1"));
 await page.locator("#history").selectOption("0");await page.locator("#restoreRevision").click();assert.equal(await page.locator('[name="number"]').inputValue(),"DEMO-BOL-084");
 await page.locator("#saveDraft").click();await page.waitForFunction(()=>document.querySelector("#saveStatus").textContent.includes("revision 2"));
 // The real shared backup uses version 6 and includes freight revisions, without altering invoices.
 const unified=await page.evaluate(async()=>{const {exportDocumentBackup}=await import("/workspace/document-store.mjs");return JSON.parse(await exportDocumentBackup("2026-12-20"))});
 assert.equal(unified.schemaVersion,6);assert.equal(unified.invoices.length,0);assert.ok(unified.bolLibrary.some(x=>x.input.number==="DEMO-BOL-084"&&x.revision===2));
 // Import one additional freight draft through the real shared transaction.
 const imported=await page.evaluate(async()=>{const {previewDocumentImport,importDocumentBackup,exportDocumentBackup,previousWorkspaceBackup}=await import("/workspace/document-store.mjs");const d=JSON.parse(await exportDocumentBackup("2026-12-20"));d.bolLibrary=[{...d.bolLibrary[0],id:"imported-freight",revision:0,history:[]}];d.documents=[];d.invoices=[];d.operations=[];d.library=[];d.quickDraft=null;delete d.settings;const review=await previewDocumentImport(JSON.stringify(d),"2026-12-20");await importDocumentBackup(review,"2026-12-20");return {after:JSON.parse(await exportDocumentBackup("2026-12-20")),before:JSON.parse(await previousWorkspaceBackup())}});
 assert.ok(imported.after.bolLibrary.some(x=>x.id==="imported-freight"));assert.ok(!imported.before.bolLibrary.some(x=>x.id==="imported-freight"));
 const dir="artifacts/browser/bol";await mkdir(dir,{recursive:true});
 for(const ext of ["pdf","docx","xlsx"]){const [d]=await Promise.all([page.waitForEvent("download"),page.locator("#"+ext).click()]);assert.match(d.suggestedFilename(),new RegExp("\\."+ext+"$"));await d.saveAs(dir+"/example."+ext)}
 const [backup]=await Promise.all([page.waitForEvent("download"),page.locator("#backup").click()]);await backup.saveAs(dir+"/backup.json");
 await page.locator("#importBackup").setInputFiles(dir+"/backup.json");await page.waitForFunction(()=>document.querySelector("#saveStatus").textContent.includes("backup merged"));
 // Shared IndexedDB: another tab's committed revision must not be overwritten.
 const other=await context.newPage();await other.goto(url);await other.locator("#autosave").uncheck();await other.locator("#savedDrafts option").filter({hasText:"DEMO-BOL-084"}).waitFor({state:"attached"});await other.locator("#savedDrafts").selectOption({label:"DEMO-BOL-084 · revision 2"});await other.locator("#openDraft").click();await other.waitForFunction(()=>document.querySelector('[name="number"]').value==="DEMO-BOL-084");
 await other.locator('[name="number"]').fill("OTHER-TAB");await other.locator("#saveDraft").click();await other.waitForFunction(()=>document.querySelector("#saveStatus").textContent.includes("revision 3"));
 await page.locator('[name="number"]').fill("STALE");await page.locator("#saveDraft").click();await page.waitForFunction(()=>document.querySelector("#saveStatus").textContent.includes("another tab"));
 assert.equal(await page.locator('[name="number"]').inputValue(),"STALE");
 await page.locator("#example").click();
 for(const w of [320,390,1440]){await page.setViewportSize({width:w,height:900});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),"BOL overflow "+w);await page.screenshot({path:dir+"/workspace-"+w+".png",fullPage:true})}
 await context.setOffline(true);const [offline]=await Promise.all([page.waitForEvent("download"),page.locator("#pdf").click()]);assert.match(offline.suggestedFilename(),/\.pdf$/);
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);console.log("P84 candidate: draft recovery, revision history, backup, stale tab, exports, mobile widths and offline generation passed.");
 await context.close();
}finally{await browser?.close();server.close()}

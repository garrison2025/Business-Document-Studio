import assert from "node:assert/strict";
import {createServer} from "node:http";
import {readFile,mkdir} from "node:fs/promises";
import {resolve,extname} from "node:path";
import {chromium} from "playwright";
const root=resolve("dist/site"),mime={".html":"text/html; charset=utf-8",".css":"text/css",".mjs":"text/javascript",".png":"image/png"};
const server=createServer(async(req,res)=>{try{const p=new URL(req.url,"http://localhost").pathname,f=resolve(root,"."+p+(p.endsWith("/")?"index.html":""));assert.ok(f.startsWith(root+"/"));const bytes=await readFile(f);res.writeHead(200,{"Content-Type":mime[extname(f)]||"application/octet-stream","Content-Security-Policy":"default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; font-src 'self'; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"});res.end(bytes)}catch{res.writeHead(404);res.end()}});
await new Promise(r=>server.listen(0,"127.0.0.1",r));const origin="http://127.0.0.1:"+server.address().port;
let browser;
try{
 browser=await chromium.launch({headless:true});const c=await browser.newContext({acceptDownloads:true,viewport:{width:390,height:844}}),p=await c.newPage(),errors=[],external=[];
 p.on("pageerror",e=>errors.push(e.message));c.on("request",r=>{if(!r.url().startsWith(origin+"/")&&!r.url().startsWith("blob:")&&!r.url().startsWith("data:"))external.push(r.url())});p.on("dialog",d=>d.accept());
 const route="/es/generador-de-facturas/";
 await p.goto(origin+route);
 assert.equal(await p.locator("html").getAttribute("lang"),"es-US");
 const visitor=await browser.newContext({acceptDownloads:true,viewport:{width:390,height:844}}),guide=await visitor.newPage();
 await guide.goto(origin+route);
 await guide.locator("main details summary").click();
 const downloads=guide.locator("main a[download]");
 assert.equal(await downloads.count(),8);
 for(const a of await downloads.all()){
  const href=await a.getAttribute("href");
  assert.ok(href.startsWith(route));
  const [file]=await Promise.all([guide.waitForEvent("download"),a.click()]);
  assert.equal(await file.failure(),null);
  assert.deepEqual(await readFile(await file.path()),await readFile(root+href));
 }
 await visitor.close();
 await p.getByRole("link",{name:"Abrir el editor",exact:true}).click();
 await p.waitForURL(origin+"/workspace"+route);await p.locator("#items [data-key=description]").waitFor();
 assert.equal(await p.locator("h1").innerText(),"Generador de facturas");
 await p.locator("#sample").click();assert.match(await p.locator("#paper").innerText(),/64.92/);assert.equal(await p.locator("#save").isDisabled(),true);
 await p.locator("#new").click();
 for(const [id,value] of [["number","SYNTH-R81"],["business","Taller de demostración"],["customer","Cliente ficticio"]])await p.locator("#"+id).fill(value);
 for(const [k,v] of [["description","Revisión y ajuste"],["quantity","3"],["price","19.99"],["taxRate","8.25"]])await p.locator('#items [data-key="'+k+'"]').fill(v);
 assert.match(await p.locator("#paper").innerText(),/59.97/);assert.match(await p.locator("#paper").innerText(),/4.95/);assert.match(await p.locator("#paper").innerText(),/64.92/);
 await p.locator("#save").click();await p.waitForFunction(()=>document.querySelector("#status").textContent.includes("Guardado"));
 const getRecord=()=>p.evaluate(async()=>{const {listDocuments}=await import("/workspace/document-store.mjs");return (await listDocuments()).find(r=>r.document.number==="SYNTH-R81")});
 const before=await getRecord();
 await p.locator("#uiLanguage").selectOption("en-US");assert.equal(await p.locator("h1").innerText(),"Invoice generator");assert.match(await p.locator("#paper").innerText(),/FACTURA/);
 await p.locator("#language").selectOption("en-US");assert.match(await p.locator("#paper").innerText(),/INVOICE/);await p.locator("#save").click();await p.waitForFunction(()=>document.querySelector("#status").textContent.includes("Saved in this browser"));
 const after=await getRecord();assert.equal(before.id,after.id);assert.equal(after.revision,before.revision+1);assert.equal(after.document.language,"en-US");assert.equal(after.document.customer,before.document.customer);
 await p.locator("#language").selectOption("es-US");await p.locator("#uiLanguage").selectOption("es-US");await p.locator("#save").click();await p.waitForFunction(()=>document.querySelector("#status").textContent.includes("Guardado"));
 const dir="artifacts/browser/invoice-es";await mkdir(dir,{recursive:true});
 for(const [id,ext] of [["pdf","pdf"],["word","docx"],["xlsx","xlsx"],["formula","xlsx"]]){console.log("Exporting invoice",id);const [d]=await Promise.all([p.waitForEvent("download"),p.locator("#"+id).click()]);assert.match(d.suggestedFilename(),new RegExp("\\."+ext+"$"));await d.saveAs(dir+"/"+id+"."+ext)}
 for(const w of [320,360,390,430,1440]){await p.setViewportSize({width:w,height:900});assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),"R81 overflow "+w);if(w===390||w===1440)await p.screenshot({path:dir+"/editor-"+w+".png",fullPage:true})}
 await p.locator("#issue").click();await p.waitForFunction(()=>document.querySelector("#status").textContent.includes("Factura confirmada"));
 const state=await p.evaluate(async()=>{const {listDocuments}=await import("/workspace/document-store.mjs");const {allInvoices}=await import("/workspace/tracker-store.mjs");return {docs:await listDocuments(),invoices:await allInvoices()}});
 assert.equal(state.docs.find(r=>r.id===before.id).status,"issued");assert.equal(state.invoices.length,1);assert.equal(state.invoices[0].total,"64.92");assert.equal(state.invoices[0].events.length,0);
 const catalog="/es/plantillas-de-facturas/";
 for(const prefix of ["","/workspace"]){
  await p.goto(origin+prefix+catalog);
  for(const sector of ["taller","limpieza","diseno"]){
   await p.locator("#sector").selectOption(sector);
   assert.equal(await p.locator("article[data-sector]:visible").count(),1);
   for(const format of ["pdf","xlsx","docx"]){
    await p.locator("#format").selectOption(format);
    const links=p.locator("article[data-sector] a[download]:visible");
    assert.equal(await links.count(),format==="pdf"?2:1);
    const href=await links.first().getAttribute("href");
    assert.ok(href.startsWith(prefix+catalog+sector)&&href.endsWith("."+format));
    assert.deepEqual(await readFile(root+href),await readFile(root+href.slice(prefix.length)));
    if(!prefix&&sector==="limpieza"){
     const [example]=await Promise.all([p.waitForEvent("download"),links.first().click()]);
     assert.equal(await example.failure(),null);
     assert.deepEqual(await readFile(await example.path()),await readFile(root+href));
    }
   }
  }
 }
 const stored=await p.evaluate(async()=>{
  const {saveIssued,recordEvent}=await import("/workspace/tracker-store.mjs");
  const day="2026-12-19",record=await saveIssued({kind:"invoice",number:"R-214",business:"Taller",customer:"María",currency:"USD",total:"400.00",confirmed:true,issueDate:day,dueDate:day},day);
  return recordEvent(record.id,record.revision,{kind:"payment",confirmed:true,date:day,amount:"125",method:"Transferencia"},day);
 });
 await p.goto(origin+"/workspace/es/generador-de-recibos/");
 await p.locator("#source").selectOption("1");
 await p.locator("#receipt").getByText("USD 125.00",{exact:true}).waitFor();
 await p.locator("#language").selectOption("en-US");assert.match(await p.locator("#receipt").innerText(),/PAYMENT RECEIPT/);
 await p.locator("#language").selectOption("es-US");
 const [receipt]=await Promise.all([p.waitForEvent("download"),p.locator("#word").click()]);
 assert.match((await readFile(await receipt.path())).toString(),/RECIBO DE PAGO/);
 for(const size of ["letter","a4"]){
  await p.locator("#size").selectOption(size);
  const bytes=await p.pdf({preferCSSPageSize:true,path:dir+"/recibo-"+size+".pdf"});assert.ok(bytes.length>1000);
 }
 const unchanged=await p.evaluate(async id=>(await (await import("/workspace/tracker-store.mjs")).allInvoices()).find(v=>v.id===id),stored.id);
 assert.deepEqual(unchanged,stored);
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);await c.close();console.log("R81 Spanish candidate browser: exact totals, bilingual labels, shared ID/revision, four downloads, mobile widths and one confirmed unpaid invoice.");
}finally{await browser?.close();server.close()}

import assert from "node:assert/strict";
import {createServer} from "node:http";
import {readFile,mkdir,writeFile} from "node:fs/promises";
import {resolve,extname} from "node:path";
import {chromium} from "playwright";
import {industryRoutes,profiles} from "../src/core/industry-config.mjs";

const root=resolve("dist/site"), out="artifacts/industry-acceptance";
await mkdir(out,{recursive:true});
const server=createServer(async(req,res)=>{
 try{
  const path=new URL(req.url,"http://local").pathname.replace(/\/$/,"/index.html");
  const file=resolve(root,"."+path);assert.ok(file.startsWith(root+"/"));
  const type={".html":"text/html; charset=utf-8",".mjs":"text/javascript",".css":"text/css",".woff":"font/woff",".woff2":"font/woff2",".png":"image/png",".webp":"image/webp"}[extname(file)]||"application/octet-stream";
  res.writeHead(200,{"content-type":type}).end(await readFile(file));
 }catch{if(!res.headersSent)res.writeHead(404);res.end()}
});
await new Promise(r=>server.listen(0,"127.0.0.1",r));const base="http://127.0.0.1:"+server.address().port;
let browser;
const reports=[];
try{
 browser=await chromium.launch(process.env.BDS_CHROMIUM_PATH?{executablePath:process.env.BDS_CHROMIUM_PATH}:{});
 async function check(route){
  const slug=route.path.replace(/^\/|\/$/g,"").replaceAll("/","-"),id="QA-"+slug;
  const ctx=await browser.newContext({viewport:{width:390,height:844},acceptDownloads:true});
  const p=await ctx.newPage(),errors=[],external=[];
  p.on("pageerror",e=>errors.push(e.message));p.on("request",r=>{if(!r.url().startsWith(base+"/")&&!r.url().startsWith("blob:"))external.push(r.url())});
  const el=id=>p.locator("#"+id),field=k=>p.locator('#indFields [data-key="'+k+'"]'),line=k=>p.locator('#indLines [data-key="'+k+'"]').first();
  const status=t=>el("indLibraryStatus").getByText(t,{exact:true}).waitFor();
  const amount=async expected=>assert.equal(await p.locator("#indPaper .op-total").textContent(),"Total: USD "+expected,slug);
  try{
   await p.goto(base+"/workspace"+route.path);await el("indPath").waitFor();
   assert.equal(await el("indPath").inputValue(),route.path);
   for(const [k,v] of Object.entries({indNumber:id,indBusiness:"Synthetic Studio",indCustomer:"Synthetic Buyer",indDate:"2026-01-01",indTarget:"2026-01-31",indScope:"Synthetic scope",indNotes:"Synthetic notes"}))await el(k).fill(v);
   const fields=Object.fromEntries(profiles[route.industry].fields.map(([k,,t])=>[k,t==="date"?(k==="end"?"2026-01-05":"2026-01-02"):t==="number"||t==="percent"?"2":"QA "+k]));
   for(const [k,v] of Object.entries(fields))await field(k).fill(v);
   for(const [k,v] of Object.entries({description:"Synthetic service",quantity:"2",price:"50",taxRate:"10",lineDiscount:"10"}))await line(k).fill(v);
   await el("indDiscount").fill("5");await amount("93.50");
   await p.locator("#indLibrary > summary").click();await el("indSave").click();await status("Industry document saved.");
   const savedId=await el("indSaved").inputValue();assert.ok(savedId,slug);
   await p.reload();await p.locator("#indLibrary > summary").click();await el("indSaved").selectOption(savedId);
   p.once("dialog",d=>d.accept());await el("indOpen").click();await status("Industry document opened.");
   for(const [k,v] of Object.entries(fields))assert.equal(await field(k).inputValue(),v,slug+" "+k);
   await amount("93.50");assert.equal(await line("lineDiscount").inputValue(),"10");
   await el("indNotes").fill("Revised notes");await line("quantity").fill("3");await amount("148.50");
   await el("indSave").click();await status("Industry document saved.");
   await el("indHistory").selectOption("0");p.once("dialog",d=>d.accept());await el("indRestore").click();await status("Industry revision restored.");
   await amount("93.50");assert.equal(await el("indNotes").inputValue(),"Synthetic notes");
   await ctx.setOffline(true);
   for(const [button,ext] of [["indWord","docx"],["indExcel","xlsx"]]){
    const [download]=await Promise.all([p.waitForEvent("download"),el(button).click()]);
    assert.equal(download.suggestedFilename(),id+"."+ext);await download.saveAs(out+"/"+slug+"."+ext);
    const bytes=await readFile(out+"/"+slug+"."+ext);assert.equal(bytes.subarray(0,2).toString(),"PK");
    assert.ok(bytes.includes("93.50")&&bytes.includes("Synthetic notes"),slug+" "+ext);
   }
   await p.pdf({path:out+"/"+slug+".pdf",printBackground:true,preferCSSPageSize:true});
   assert.deepEqual(errors,[],slug);assert.deepEqual(external,[],slug);
   return {path:route.path,slug,total:"93.50",fields:Object.keys(fields).length,revisionRestored:true,offlineExports:true};
  }finally{await ctx.close()}
 }
 let next=0;
 await Promise.all(Array.from({length:3},async()=>{while(next<industryRoutes.length){const r=industryRoutes[next++];try{const result=await check(r);reports.push(result);console.log("PASS",r.path)}catch(e){reports.push({path:r.path,error:String(e)});console.error("FAIL",r.path,e.message)}}}));
}finally{if(browser)await browser.close();server.close();await writeFile(out+"/report.json",JSON.stringify(reports,null,2))}
assert.equal(reports.length,industryRoutes.length);assert.equal(reports.filter(r=>r.error).length,0);
console.log(reports.length+" industry routes passed entry, saved reload, revision restore and offline exports.");

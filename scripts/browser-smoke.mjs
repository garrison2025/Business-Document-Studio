import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import { resolve, extname } from "node:path";
import { chromium } from "playwright";
const root=resolve("dist/private-preview");
const types={".html":"text/html; charset=utf-8",".css":"text/css; charset=utf-8",".mjs":"text/javascript; charset=utf-8"};
const server=createServer(async(req,res)=>{
 try{const path=resolve(root,"."+new URL(req.url,"http://localhost").pathname.replace(/\/$/,"/index.html"));if(!path.startsWith(root+"/"))throw Error("path");
 const b=await readFile(path);res.writeHead(200,{"Content-Type":types[extname(path)]||"application/octet-stream","Content-Security-Policy":"default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'","X-Robots-Tag":"noindex, nofollow","Referrer-Policy":"no-referrer"});res.end(b);
 }catch{res.writeHead(404);res.end();}
});
await new Promise(r=>server.listen(0,"127.0.0.1",r));
const base="http://127.0.0.1:"+server.address().port;
let browser;
try{
 browser=await chromium.launch({headless:true});
 const ctx=await browser.newContext({viewport:{width:1440,height:1000},acceptDownloads:true});
 const page=await ctx.newPage(), errors=[], outside=[];
 page.on("pageerror",e=>errors.push(String(e)));
 page.on("request",r=>{if(!r.url().startsWith(base+"/")&&!r.url().startsWith("blob:"))outside.push(r.url())});
 page.on("dialog",d=>d.accept());
 await mkdir("artifacts/browser",{recursive:true});
 await page.goto(base+"/");
 await page.locator("#add").waitFor();
 assert.equal(await page.locator("#business").inputValue(),"");
 await page.locator("#sample").click();
 assert.equal(await page.locator("#pvExample").isVisible(),true);
 assert.equal(await page.locator("#docx").isDisabled(),true);
 assert.equal(await page.locator("#totals dd").last().textContent(),"USD 455.00");
 await page.screenshot({path:"artifacts/browser/desktop-example.png",fullPage:true});
 await page.locator("#sample").click();
 await page.locator("#business").fill("QA business");
 await page.locator("#customer").fill("QA customer");
 await page.locator("#number").fill("QA-001");
 await page.locator('[data-key="description"]').fill("Labor");
 await page.locator('[data-key="quantity"]').fill("3");
 await page.locator('[data-key="price"]').fill("19.99");
 await page.locator('[data-key="taxRate"]').fill("8.25");
 assert.equal(await page.locator("#totals dd").last().textContent(),"USD 64.92");
 await page.locator("#save").click();await page.waitForFunction(()=>document.querySelector("#status").textContent.includes("Draft saved"));
 await page.reload();await page.locator("#restore").click();await page.waitForFunction(()=>document.querySelector("#status").textContent.includes("Draft restored"));
 assert.equal(await page.locator("#number").inputValue(),"QA-001");
 for(const [id,name] of [["docx","QA-001.docx"],["xlsx","QA-001.xlsx"],["xlsxFormula","QA-001.xlsx"],["pdf","QA-001.pdf"]]){
 const [dl]=await Promise.all([page.waitForEvent("download"),page.locator("#"+id).click()]);
 assert.equal(dl.suggestedFilename(),name);const file=await dl.path(), bytes=await readFile(file);if(id==="pdf")assert.equal(bytes.subarray(0,8).toString(),"%PDF-1.4");else assert.equal(bytes.readUInt32LE(0),0x04034b50);
 await dl.saveAs("artifacts/browser/"+id+"-"+name);
 }
 await page.locator("#discount").fill("1");
 assert.equal(await page.locator("#xlsxFormula").isDisabled(),true);
 await page.locator("#discount").fill("0");
 await page.locator('[data-key="price"]').fill("invalid");
 assert.equal(await page.locator("#print").isDisabled(),true);
 await page.locator('[data-key="price"]').fill("19.99");
 await page.locator("#theme").click();assert.equal(await page.locator("body").evaluate(el=>el.classList.contains("dark")),true);
 await page.locator("#theme").click();
 for(const width of [390,320]){
 await page.setViewportSize({width,height:844});
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,"horizontal overflow "+width);
 await page.screenshot({path:"artifacts/browser/mobile-edit-"+width+".png",fullPage:true});
 await page.locator("#previewTab").click();assert.equal(await page.locator("#preview").isVisible(),true);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,"preview overflow "+width);
 await page.screenshot({path:"artifacts/browser/mobile-preview-"+width+".png",fullPage:true});
 await page.locator("#editTab").click();
 }
 await page.locator("#clear").click();await page.waitForFunction(()=>document.querySelector("#status").textContent.includes("Saved draft deleted"));
 await page.setViewportSize({width:1440,height:1000});
 await page.locator("#issue").click();await page.waitForFunction(()=>document.querySelector("#status").textContent.includes("Issued invoice added"));
 await page.locator("#issue").click();await page.waitForFunction(()=>document.querySelector("#status").textContent.includes("already exists"));
 await page.goto(base+"/tracker.html");
 await page.getByRole("button",{name:"View ledger"}).click();
 await page.locator("#amount").fill("20.00");await page.locator("#confirmed").check();await page.locator("#record").click();
 await page.waitForFunction(()=>document.querySelector("#detailBalance").textContent.includes("44.92"));
 await page.locator("#eventKind").selectOption("refund");await page.locator("#amount").fill("5.00");await page.locator("#confirmed").check();await page.locator("#record").click();
 await page.waitForFunction(()=>document.querySelector("#detailBalance").textContent.includes("49.92"));
 await page.getByRole("button",{name:"Receipt",exact:true}).click();
 assert.match(await page.locator("#receipt").textContent(),/Original payment: USD 20.00/);
 assert.match(await page.locator("#receipt").textContent(),/Refunds recorded: USD 5.00/);
 await page.screenshot({path:"artifacts/browser/tracker-desktop.png",fullPage:true});
 await page.reload();await page.getByRole("button",{name:"View ledger"}).click();
 assert.match(await page.locator("#detailBalance").textContent(),/49.92/);
 await page.setViewportSize({width:320,height:844});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 await page.screenshot({path:"artifacts/browser/tracker-mobile-320.png",fullPage:true});
 assert.deepEqual(errors,[]);assert.deepEqual(outside,[]);
 console.log("Browser smoke tests passed: blank/sample, exact totals, persistence, 4 downloads, invalid input, theme, 390/320px and no external requests.");
 await ctx.close();
}finally{if(browser)await browser.close();await new Promise(r=>server.close(r));}

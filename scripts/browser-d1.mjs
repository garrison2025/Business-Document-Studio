import assert from "node:assert/strict";
import {createServer} from "node:http";
import {readFile,mkdir} from "node:fs/promises";
import {extname,resolve} from "node:path";
import {chromium} from "playwright";
const root=resolve("dist/site");
const routes=JSON.parse(await readFile("src/config/routes.json","utf8"));
const headers=Object.fromEntries((await readFile(root+"/_headers","utf8")).trim().split("\n").slice(1).map(s=>{
 const i=s.indexOf(":");return [s.slice(0,i).trim(),s.slice(i+1).trim()];
}));
const type={".html":"text/html; charset=utf-8",".css":"text/css",".mjs":"text/javascript",".docx":"application/vnd.openxmlformats-officedocument.wordprocessingml.document",".xlsx":"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",".pdf":"application/pdf"};
const server=createServer(async(req,res)=>{
 try{
  const p=new URL(req.url,"http://local").pathname.replace(/\/$/,"/index.html"),f=resolve(root,"."+p);
  assert.ok(f.startsWith(root+"/"));
  const bytes=await readFile(f);res.writeHead(200,{...headers,"Content-Type":type[extname(f)]||"application/octet-stream"}).end(bytes);
 }catch{if(!res.headersSent)res.writeHead(404,{...headers,"Content-Type":"text/html"});res.end()}
});
await new Promise(r=>server.listen(0,"127.0.0.1",r));
const base="http://127.0.0.1:"+server.address().port;
let browser;
try{
 browser=await chromium.launch(process.env.BDS_CHROMIUM_PATH?{executablePath:process.env.BDS_CHROMIUM_PATH}:{});
 await mkdir("artifacts/d1",{recursive:true});
 for(const [mode,width,height] of [["desktop",1440,980],["mobile",390,844],["narrow",320,800]]){
  const ctx=await browser.newContext({viewport:{width,height},acceptDownloads:true}),p=await ctx.newPage();
  const errors=[],outside=[],uploads=[];
  p.on("pageerror",e=>errors.push(e.message));p.on("request",req=>{
   if(!req.url().startsWith(base+"/")&&!req.url().startsWith("blob:"))outside.push(req.url());
   if(req.method()!=="GET"||req.postData()||req.url().includes("SYNTH-D1"))uploads.push(req.method()+" "+req.url());
  });
  p.on("dialog",dialog=>dialog.accept());
  const widthOk=()=>p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth);
  const rootResponse=await p.goto(base+"/");
  assert.equal(rootResponse.status(),200);
  assert.equal(rootResponse.headers()["x-robots-tag"],"noindex, nofollow");
  assert.match(rootResponse.headers()["content-security-policy"],/connect-src 'none'/);
  assert.equal(await p.locator("script").count(),0);
  assert.equal(await p.locator("h1").textContent(),"Business documents, ready to use.");
  assert.equal(await p.locator(".tool").count(),70);
  assert.ok(await widthOk(),"home overflow "+mode);
  assert.equal(await p.locator("#d1-invoice").isChecked(),true);
  if(mode!=="narrow")await p.screenshot({path:"artifacts/d1/home-"+mode+".png"});
  for(const [id,name] of [["estimate","an estimate"],["invoice","an invoice"],["receipt","a receipt"]]){
   const label=p.locator('label[for="d1-'+id+'"]');
   await label.click();
   assert.equal(await p.locator("#d1-"+id).isChecked(),true);
   const cta=p.getByRole("link",{name:"Create "+name,exact:true});
   assert.ok(await cta.isVisible(),id);
   assert.equal(await cta.getAttribute("href"),"/workspace/"+id+"-generator/");
   assert.equal(await p.locator("#d1-panel-"+id+" .d1-total dd").textContent(),"$93.50");
  }
  await p.locator('label[for="d1-receipt"]').click();
  await p.locator("#d1-receipt").focus();
  await p.keyboard.press("ArrowLeft");
  assert.equal(await p.locator("#d1-invoice").isChecked(),true);
  await p.getByRole("link",{name:"Create an invoice",exact:true}).click();
  assert.equal(p.url(),base+"/workspace/invoice-generator/");
  await p.locator("#main-content:not([inert])").waitFor();
  assert.equal(await p.locator("html").getAttribute("data-d1"),"editor");
  const contrast = await p.evaluate(()=>{
   const stops = [...document.querySelectorAll(".workspace-shortcuts a, .top .privacy,.top .brand small")];
   const lum=(color)=>{
    const rgb=color.match(/[0-9.]+/g).slice(0,3).map(Number).map(v=>v/255).map(v=>v<=0.04045?v/12.92:((v+0.055)/1.055)**2.4);
    return (0.2126*rgb[0]+0.7152*rgb[1]+0.0722*rgb[2]);
   };
   return stops.map(el=>{
    const fg=getComputedStyle(el).color;
    let bg="rgba(0, 0, 0, 0)",node=el;
    while(node&&(bg==="rgba(0, 0, 0, 0)"||bg==="transparent")){bg=getComputedStyle(node).backgroundColor;node=node.parentElement;}
    const [a,b]=[lum(fg),lum(bg)].sort((a,b)=>b-a);
    return {label:el.textContent.trim(),ratio:(a+0.05)/(b+0.05)};
   });
  });
  assert.equal(contrast.length,7);
  for(const item of contrast)assert.ok(item.ratio>=4.5,item.label+" contrast "+item.ratio.toFixed(2));
  console.log(mode+" targeted contrast",JSON.stringify(contrast));
  assert.equal(await p.locator("#kind").inputValue(),"invoice");
  assert.equal(await p.locator("#business").inputValue(),"");
  assert.equal(await p.locator("#theme").isVisible(),false);
  const uiPalette=()=>p.locator("body").evaluate(b=>[getComputedStyle(b).backgroundColor,getComputedStyle(b).colorScheme]);
  assert.deepEqual(await uiPalette(),["rgb(251, 248, 242)","light"]);
  // Simulate an existing backed-up preference using the original untouched user preference path.
  await p.evaluate(()=>document.querySelector("#theme").click());
  await p.waitForFunction(()=>!document.querySelector("#theme").disabled&&document.body.classList.contains("dark"));
  assert.deepEqual(await uiPalette(),["rgb(251, 248, 242)","light"]);
  await p.reload();await p.locator("#main-content:not([inert])").waitFor();
  await p.waitForFunction(()=>document.body.classList.contains("dark"));
  assert.deepEqual(await uiPalette(),["rgb(251, 248, 242)","light"]);
  // Public controls must work without the hidden legacy button or any automatic import.
  await p.locator("#documentPanel > summary").click();
  await p.locator("#backupThemePreferences > summary").click();
  assert.equal(await p.getByLabel("Theme saved in backups").inputValue(),"dark");
  await p.getByLabel("Theme saved in backups").selectOption("light");
  assert.equal(await p.locator("body").evaluate(el=>el.classList.contains("dark")),true,"changing the selector alone must not apply the preference");
  await p.getByRole("button",{name:"Save backup theme",exact:true}).click();
  await p.getByText("Saved backup theme: light.",{exact:false}).waitFor();
  assert.deepEqual(await uiPalette(),["rgb(251, 248, 242)","light"]);
  await p.reload();await p.locator("#main-content:not([inert])").waitFor();
  await p.waitForFunction(()=>!document.querySelector("#saveBackupTheme").disabled);
  assert.equal(await p.locator("body").evaluate(el=>el.classList.contains("dark")),false,"saved light preference survives reload");
  for(const [id,v] of [["business","Synthetic D1 Workshop"],["customer","Synthetic D1 Customer"],["number","SYNTH-D1"]])await p.locator("#"+id).fill(v);
  await p.locator('[data-key="description"]').fill("Synthetic design services");
  await p.locator('[data-key="quantity"]').fill("2");
  await p.locator('[data-key="price"]').fill("50");
  await p.locator('[data-discount-mode]').selectOption("amount");
  await p.locator('[data-discount-value]').fill("10");
  await p.locator("#discount").fill("5");
  await p.locator('[data-key="taxRate"]').fill("10");
  assert.equal(await p.locator("#totals > div:last-child dd").textContent(),"USD 93.50");
  assert.ok(await widthOk(),"editor overflow "+mode);
  if(mode!=="narrow"){
   await p.screenshot({path:"artifacts/d1/work-ledger-"+mode+".png"});
   await p.evaluate(()=>scrollTo(0,0));
   await p.screenshot({path:"artifacts/d1/work-"+mode+".png"});
  }
  if(mode!=="desktop"){
   await p.locator("#previewTab").click();
   assert.ok(await p.locator("#paper").isVisible());
   assert.equal(await p.locator("#pvCustomer").textContent(),"Synthetic D1 Customer");
   assert.ok(await widthOk(),"paper overflow "+mode);
   if(mode==="mobile")await p.screenshot({path:"artifacts/d1/preview-mobile.png"});
   await p.locator("#editTab").click();
   assert.equal(await p.locator("#number").inputValue(),"SYNTH-D1");
  }
  if(mode==="mobile"){
   await p.locator("#save").click();
   await p.waitForFunction(()=>document.querySelector("#status").textContent.includes("Draft saved"));
   await p.reload();
   await p.locator("#main-content:not([inert])").waitFor();
   assert.equal(await p.locator("#number").inputValue(),"");
   await p.locator("#restore").click();
   await p.waitForFunction(()=>document.querySelector("#status").textContent.includes("Draft restored"));
   assert.equal(await p.locator("#number").inputValue(),"SYNTH-D1");
   assert.equal(await p.locator("#totals > div:last-child dd").textContent(),"USD 93.50");
   await ctx.setOffline(true);
   for(const [id,ext] of [["docx","docx"],["xlsx","xlsx"],["pdf","pdf"]]){
    const [dl]=await Promise.all([p.waitForEvent("download"),p.locator("#"+id).click()]);
    assert.equal(dl.suggestedFilename(),"SYNTH-D1."+ext);
    assert.equal(await dl.failure(),null);
    const buf=await readFile(await dl.path());assert.equal(buf.subarray(0,ext==="pdf"?5:2).toString(),ext==="pdf"?"%PDF-":"PK");
   }
  }
  assert.deepEqual({errors,outside,uploads},{errors:[],outside:[],uploads:[]});
  await ctx.close();
  console.log(mode+" document ledger and production workbench passed");
 }
}finally{await browser?.close();server.close()}

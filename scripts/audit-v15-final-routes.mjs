import {identify,origin as official} from "./site-identity.mjs";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFile,stat} from "node:fs/promises";
import {join} from "node:path";

// Independent acceptance contract, not inferred from the builder's route count.
const prefix="/es/generador-de-facturas/",catalog="/es/plantillas-de-facturas/",receipt="/es/generador-de-recibos/",bol="/bill-of-lading-generator/";
const pairs=[
 ["P81",prefix,"es-US","/invoice-generator/",[catalog,receipt],["uiLanguage","word","xlsx","print"]],
 ["P82",catalog,"es-US","/invoice-templates/",[prefix,receipt],["sector","format"]],
 ["P83",receipt,"es-US","/receipt-generator/",[prefix,"/invoice-tracker/"],["source","word","print"]],
 ["P84",bol,"en","/delivery-note/",["/invoice/commercial-invoice/"],["cargoLines","saveDraft","docx","xlsx","pdf","print"]],
 ["P85","/statement-of-account-template/","en","/invoice-tracker/",["/accounts-receivable-aging-report/"],["source","start","end","opening","pdf","excel"]],
 ["P86","/accounts-receivable-aging-report/","en","/invoice-tracker/",["/statement-of-account-template/"],["source","file","end","bars","pdf","excel"]]
];
const plannedIntents=["generador de facturas gratis","plantillas de facturas","generador de recibos de pago","bill of lading generator","statement of account template","accounts receivable aging report"];
const normalizeIntent=s=>s.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu," ").trim();
const tool=(root,path)=>readFile(join(root,path,"index.html"),"utf8");
const anchor=(html,path)=>[...html.matchAll(/<a\b[^>]*\bhref="([^"]+)"[^>]*>/g)].some(m=>m[1]===path);
const expectedFiles=[
 ["blank-letter.pdf","blank-a4.pdf","blank-template.docx","blank-template.xlsx","example-letter.pdf","example-a4.pdf","example-template.docx","example-template.xlsx"],
 ["blank-letter.pdf","blank-a4.pdf","blank-template.docx","blank-template.xlsx",...["taller","limpieza","diseno"].flatMap(k=>[k+"-carta.pdf",k+"-a4.pdf",k+".docx",k+".xlsx"])],
 [],["blank-letter.pdf","blank-template.docx","blank-template.xlsx","example-letter.pdf","example-template.docx","example-template.xlsx"],["statement-template.xlsx","example.pdf","example.xlsx"],["invoice-register.xlsx","example.pdf","example.xlsx"]
];
const hash=s=>createHash("sha256").update(s).digest("hex");
const attr=(html,field)=>[...html.matchAll(/<link\b[^>]*>/g)].filter(m=>m[0].includes('rel="'+field+'"')).map(m=>m[0]);
const noindex=(s,label)=>assert.match(s,/<meta name="robots" content="noindex,nofollow">/,label);
function locales(html,path,en,es){
 assert.deepEqual(attr(html,"canonical"),['<link rel="canonical" href="'+official+path+'">'],path+" self canonical");
 assert.deepEqual(attr(html,"alternate").sort(),['<link rel="alternate" hreflang="en-US" href="'+official+en+'">','<link rel="alternate" hreflang="es-US" href="'+official+es+'">'].sort(),path+" complete reciprocal alternates");
}
export async function auditFinalRoutes(base,rows,priorTitles,{preview="dist/public-preview",priv="dist/private-preview",site="dist/site"}={}){
 assert.equal(hash(base.map(r=>r.id+" "+r.path).join("\n")),"6d500a97b82a17f0c33b88b8bca47554eb85fe743577ec5691017b1bec66dee4","changed frozen P01–P80 identity/URLs");
 assert.deepEqual(rows.map(r=>[r.id,r.path]),[...base.map(r=>[r.id,r.path]),...pairs.map(([id,path])=>[id,path])]);
 let en=0,es=0;const titles=new Set(priorTitles);
 for(const {path} of base){
  for(const html of [await tool(preview,path),await tool(site,path),await tool(priv,path),await tool(join(site,"workspace"),path)]){
   assert.match(html,/<html\b[^>]*\blang="en(?:-US)?"/,path+" must keep its English route");noindex(html,path);
  }en++;
 }
 for(const [i,[id,path,lang,parent,links,controls]] of pairs.entries()){
  const row=rows[base.length+i];assert.equal(row.indexPlan,"hold",id);assert.equal(row.privateTool,true,id);assert.equal(row.publicPreview,true,id);
  const landing=await tool(preview,path),prod=await tool(site,path),work=await tool(priv,path),prodWork=await tool(join(site,"workspace"),path),english=await tool(site,parent);
  const target=plannedIntents[i];
  assert.equal(normalizeIntent(row.primaryIntent),target,id+" V15 primary search intent");
  assert.equal(rows.filter(r=>normalizeIntent(r.primaryIntent)===target).length,1,id+" one owner for primary intent");
  for(const h of [landing,prod]){
   const h1=normalizeIntent(h.match(/<h1\b[^>]*>([^<]+)<\/h1>/i)?.[1]||""),title=normalizeIntent(h.match(/<title>([^<]+)<\/title>/i)?.[1]||"");
   assert.ok((" "+h1+" ").includes(" "+target+" ")&&(" "+title+" ").includes(" "+target+" "),id+" primary intent in heading and title");
   if(id==="P84"){const main=h.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i)?.[1]||"";for(const p of ["/delivery-note/","/invoice/trucking/","/invoice/commercial-invoice/","/invoice-templates/"])assert.ok(anchor(main,p),id+" contextual freight contrast "+p);}
  }
  for(const h of [landing,prod,work,prodWork]){assert.ok(h.match(/<html\b[^>]*\blang="([^"]+)"/)?.[1]===lang,id+" language");noindex(h,id);assert.equal((h.match(/<h1\b/g)||[]).length,1,id+" H1")}
  assert.ok(anchor(landing,"http://localhost:4174"+path)&&anchor(prod,"/workspace"+path),id+" dedicated editor");
  assert.ok(anchor(english,path)&&anchor(prod,parent),id+" visible navigation both ways");
  for(const p of links)assert.ok(anchor(landing,p)&&anchor(prod,p),id+" required related link "+p);
  const title=landing.match(/<title>([^<]+)<\/title>/)?.[1],description=landing.match(/<meta name="description" content="([^"]+)"/)?.[1];assert.ok(title&&description,id+" metadata");assert.ok(!titles.has(title),id+" unique title");titles.add(title);
  for(const h of [landing,prod]){
   const expected=h===prod?identify(title,path):title;
   assert.ok(h.includes('<title>'+expected+'</title>')&&h.includes('property="og:title" content="'+expected+'"')&&h.includes('property="og:description" content="'+description+'"'),id+" social metadata");
   assert.doesNotMatch(h,/<(?:form|input|textarea|iframe)\b/i,id+" no public private inputs");
  }
  assert.doesNotMatch(landing,/<script\b/i,id+" static fixture");const scripts=[...prod.matchAll(/<script\b[^>]*>[\s\S]*?<\/script>/gi)].map(m=>m[0]);
  assert.deepEqual(scripts,id==="P82"?['<script type="module" src="/es-catalog-filter.mjs"></script>']:[],id+" no unapproved public scripts");
  for(const prop of controls)assert.ok(work.includes('id="'+prop+'"')&&prodWork.includes('id="'+prop+'"'),id+" required control "+prop);
  if(lang==="es-US"){es++;locales(prod,path,parent,path);locales(english,parent,parent,path);}
  else{en++;assert.deepEqual(attr(prod,"alternate"),[],id);assert.deepEqual(attr(prod,"canonical"),['<link rel="canonical" href="'+official+path+'">']);}
  const anchors=h=>[...h.matchAll(/<a\b(?=[^>]*\bdownload(?:\s|=|>))[^>]*\bhref="([^"]+)"[^>]*>/g)].map(m=>m[1]).sort();
  for(const h of [landing,prod])assert.deepEqual(anchors(h),expectedFiles[i].map(f=>path+f).sort(),id+" exact public download set");
  for(const file of expectedFiles[i]){
   const bytes=await readFile(join(preview,path,file)),deployed=await readFile(join(site,path,file));assert.ok(bytes.length>128&&bytes.equals(deployed),id+" staged file "+file);
   if(file.endsWith(".pdf"))assert.equal(bytes.subarray(0,5).toString(),"%PDF-",file);
   else{assert.equal(bytes.readUInt32LE(0),0x04034b50,file);assert.ok(bytes.includes(Buffer.from(file.endsWith(".docx")?"word/document.xml":"xl/worksheets/sheet1.xml")),file);}
  }
  if(id==="P82"){assert.deepEqual(anchors(prodWork),expectedFiles[i].map(f=>"/workspace"+path+f).sort());for(const file of expectedFiles[i])assert.deepEqual(await readFile(join(site,path,file)),await readFile(join(site,"workspace",path,file)),file);assert.ok((await stat(join(site,"es-catalog-filter.mjs"))).isFile());}
  // P83 documents are generated from confirmed payments, deliberately no fake blank download.
  if(id==="P83")assert.ok(landing.includes("USD 125.00")&&landing.includes("2026-12-19"),id);
  for(const match of landing.matchAll(/(?:href|src)="(\/[^"#]*)(?:#[^"]*)?"/g))assert.ok((await stat(join(preview,match[1],match[1].endsWith("/")?"index.html":""))).isFile(),match[1]);
 }
 assert.deepEqual([en,es,titles.size],[83,3,86],"83 English + 3 US Spanish + 86 unique public titles");
 console.log("86 distinct route pairs: 83 EN, 3 es-US; original 80 kept, six specialized entries, 3 reciprocal language pairs, 36 exact public download files, noindex verified.");
}

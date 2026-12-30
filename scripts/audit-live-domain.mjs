import assert from "node:assert/strict";
import {execFile} from "node:child_process";
import {promisify} from "node:util";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {origin,previous} from "./site-identity.mjs";
import {describePage} from "./search-graph.mjs";

const run=promisify(execFile);
const root="dist/site";
const pending=[];
async function request(url,expected=200){
 const {stdout}=await run("curl",["--disable","--silent","--show-error","--connect-timeout","10","--max-time","30","--retry","2","--retry-delay","2","--dump-header","-","--output","-","--write-out","%{http_code}",url],{encoding:"buffer",maxBuffer:8*1024*1024});
 const code=Number(stdout.subarray(-3).toString());
 assert.equal(code,expected,url);
 let body=stdout.subarray(0,-3),headers="";
 while(body.subarray(0,5).toString()==="HTTP/"){
  const end=body.indexOf("\r\n\r\n");
  assert.ok(end>0,"Missing HTTP header separator");
  headers=body.subarray(0,end).toString();
  body=body.subarray(end+4);
 }
 return {headers,body,text:()=>body.toString()};
}
async function checkPage(path,isPublic){
 const {headers,text}=await request(origin+path);
 const html=text();
 assert.match(headers,/^content-security-policy: .*connect-src 'none'/im);
 if(!isPublic){
  assert.match(html,/name="robots" content="noindex,nofollow"/);
  if(path.startsWith("/workspace/"))assert.match(headers,/^x-robots-tag: .*noindex/im);
  return;
 }
 assert.doesNotMatch(headers,/^x-robots-tag: .*noindex/im);
 assert.match(html,/name="robots" content="index,follow"/);
 assert.deepEqual([...html.matchAll(/<link rel="canonical" href="([^"]+)"/g)].map(m=>m[1]),[origin+path]);
 const local=await readFile(join(root,path,"index.html"),"utf8");
 const expected=local.includes('type="application/ld+json"')?local:describePage(local,path).page;
 for(const pattern of [/<title>[^<]+<\/title>/,/<meta name="description" content="[^"]+"/,/<script type="application\/ld\+json">.*?<\/script>/]){
  const value=expected.match(pattern)?.[0];
  assert.ok(value&&html.includes(value),"Missing or stale "+pattern);
 }
 const headings=source=>source.match(/<h[123]\b[^>]*>.*?<\/h[123]>/gs)||[];
 assert.deepEqual(headings(html),headings(expected),"Stale published headings at "+path);
 assert.ok(html.includes('src="/ibk.svg"'));
}
const routes=JSON.parse(await readFile("src/config/routes.json","utf8"));
const paths=["/",...routes.map(r=>r.path)];
assert.equal(new Set(paths).size,87);
const robots=(await request(origin+"/robots.txt")).text();
assert.ok(robots.includes("Sitemap: "+origin+"/sitemap.xml"));
assert.doesNotMatch(robots,/^Disallow:\s*\/\s*$/im);
const sitemap=(await request(origin+"/sitemap.xml")).text();
assert.deepEqual([...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m=>m[1]).sort(),paths.map(p=>origin+p).sort());
const files=new Set();
for(const path of paths){
 const local=await readFile(join(root,path,"index.html"),"utf8");
 for(const [,file] of local.matchAll(/href="(\/[^"]+\.(?:xlsx|docx|pdf))"/g))files.add(file);
 pending.push([path,()=>checkPage(path,true)],["/workspace"+path,()=>checkPage("/workspace"+path,false)]);
}
for(const path of ["/about/","/help/","/terms/","/privacy/","/contact/","/workspace/stable-recovery-bridge/"])pending.push([path,()=>checkPage(path,false)]);
for(const path of [...files,"/ibk.svg","/ibk.png","/favicon.ico","/apple-touch-icon.png","/ibk.css"]){
 pending.push([path,async()=>{
  const {body}=await request(origin+path);
  assert.ok(body.equals(await readFile(join(root,path))),"Published file differs from the build");
 }]);
}
for(const scheme of ["http","https"]){
 const path="/invoice-generator/?check=www&source=monthly";
 const redirect=await request(scheme+"://www."+new URL(origin).hostname+path,301);
 assert.equal(redirect.headers.match(/^location: (.*)$/im)?.[1].trim(),origin+path);
}
await request(origin+"/missing-page-health-probe/",404);
for(const path of ["/","/invoice-generator/","/workspace/"]){
 assert.match((await request(previous+path)).headers,/^x-robots-tag: .*noindex/im);
}
const errors=[];
async function worker(){
 while(pending.length){
  const [path,check]=pending.shift();
  try{await check()}catch(error){errors.push([path,error.message.slice(0,150)])}
 }
}
await Promise.all(Array.from({length:10},worker));
assert.deepEqual(errors,[]);
console.log("Production verified:",paths.length,"public pages and workspace pairs,",files.size,"downloads, logos, search controls, legacy host, redirects and 404.");

// Offline release candidate only. Never edit dist/site or a deployed response.
import {readFile,writeFile,mkdir,rm} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {routes} from './evidence-routes.mjs';
const dest='artifacts/release/index-plan';
await rm(dest,{recursive:true,force:true});
const plan=JSON.parse(await readFile('docs/index-approval.json','utf8'));
const approved=new Map(),pairs=new Map([
 ['/es/generador-de-facturas/','/invoice-generator/'],
 ['/es/plantillas-de-facturas/','/invoice-templates/'],
 ['/es/generador-de-recibos/','/receipt-generator/']
]);
if(plan.pages.length){
 for(const origin of [plan.publicOrigin,plan.workspaceOrigin]){
  const url=new URL(origin);
  assert.equal(url.origin,origin);
  assert.equal(url.protocol,'https:');
  assert.ok(!url.hostname.endsWith('.pages.dev')&&!url.hostname.endsWith('.invalid'));
 }
 assert.notEqual(plan.publicOrigin,plan.workspaceOrigin);
}
for(const item of plan.pages){
 const route=routes.find(r=>r.id===item.id);
 assert.ok(route&&route.path===item.path&&!approved.has(item.path));
 assert.ok(!item.path.startsWith('/workspace/'));
 assert.ok(item.intentAccepted===true&&item.browserAccepted===true&&item.contentAccepted===true);
 assert.match(item.reviewedOn,/^\d{4}-\d{2}-\d{2}$/);
 assert.ok(item.evidence.startsWith('docs/page-research/')&&!item.evidence.includes('..'));
 const evidence=await readFile(item.evidence,'utf8');
 assert.ok(evidence.includes(item.id)&&evidence.includes(item.path));
 approved.set(item.path,plan.publicOrigin+item.path);
}
const entries=[];
for(const [path,canonical] of approved){
 const links=['<link rel="canonical" href="'+canonical+'">'];
 for(const [es,en] of pairs)if((path===es||path===en)&&approved.has(es)&&approved.has(en)){
  for(const [lang,url] of [['en-US',en],['es-US',es]])links.push('<link rel="alternate" hreflang="'+lang+'" href="'+approved.get(url)+'">');
 }
 entries.push({path,canonical,links});
}
await mkdir(dest,{recursive:true});
await writeFile(dest+'/review.json',JSON.stringify(entries,null,2));
if(entries.length)await writeFile(dest+'/sitemap.xml','<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+entries.map(e=>'<url><loc>'+e.canonical+'</loc></url>').join('')+'</urlset>');
console.log(entries.length,'approved entries in offline plan. Site unchanged.');

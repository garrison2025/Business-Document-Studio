// This report distinguishes generated files from verified release eligibility.
// It deliberately cannot publish a sitemap or remove noindex.
import {readFile,writeFile,mkdir,stat,readdir} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import assert from 'node:assert/strict';
import {approvedScope} from '../src/config/v14-scope.mjs';
const root=resolve('dist/site'), routes=JSON.parse(await readFile('src/config/routes.json','utf8'));
const approved=approvedScope(routes);
const read=path=>readFile(join(root,path),'utf8');
const headers=await read('_headers');
assert.match(headers,/X-Robots-Tag: noindex, nofollow/);
assert.match(headers,/connect-src 'none'/);
assert.equal((await readdir(root)).includes('sitemap.xml'),false,'Never publish a preview sitemap.');
const report=[];
for(const route of routes){
 const publicFile=join(route.path,'index.html'),privateFile=join('workspace',route.path,'index.html');
 const [page,workspace]=await Promise.all([read(publicFile),read(privateFile)]);
 assert.match(page,/name="robots" content="noindex,nofollow"/,route.path);
 assert.match(workspace,/name="robots" content="noindex,nofollow"/,route.path);
 const title=page.match(/<title>(.*?)<\/title>/)?.[1],description=page.match(/name="description" content="([^"]+)"/)?.[1];
 assert.ok(title&&description,route.path+' missing search metadata');
 const links=[...page.matchAll(/href="(\/[^"#]+\.(?:docx|xlsx|pdf))"/g)].map(m=>m[1]);
 for(const href of new Set(links))assert.ok((await stat(join(root,href))).size>0,href);
 if(route.path==='/invoice-templates/excel/'){
  assert.match(description,/Excel invoice template \(XLSX\)/i,route.path+" must name the editable format");
  assert.match(description,/Enter quantities, unit prices, tax rates and shipping; built-in formulas calculate the totals\./i,route.path+" must distinguish editable inputs from formulas");
  assert.equal(page.match(/property="og:description" content="([^"]+)"/)?.[1],description,route.path+" social description mismatch");
  assert.ok(page.includes("<p>"+description+"</p>"),route.path+" visible description mismatch");
  assert.match(page,/<a[^>]+\bdownload href="\/invoice-templates\/excel\/invoice-template\.xlsx"/,route.path+" missing direct workbook download");
 }
 report.push({id:route.id,path:route.path,indexPlan:route.indexPlan,generatedPublic:true,generatedWorkspace:true,metadataPresent:true,downloadPathsVerified:[...new Set(links)].length,historicalSerpSample:route.serpSample,fullImplementationAccepted:route.implemented,currentSerpVerified:false,semanticReviewAccepted:false,productionBrowserAccepted:false,canonical:null,sitemapIncluded:false,indexApproved:false});
}
const generatedRoutePairs=report.length;
const missing=approved.filter(p=>!routes.some(r=>r.id===p.id));
for(const plan of missing)report.push({...plan,generatedPublic:false,generatedWorkspace:false,metadataPresent:false,downloadPathsVerified:0,historicalSerpSample:null,fullImplementationAccepted:false,currentSerpVerified:false,semanticReviewAccepted:false,productionBrowserAccepted:false,canonical:null,sitemapIncluded:false,indexApproved:false,status:'not implemented'});
const summary={scope:approved.length,configuredScope:routes.length,generatedRoutePairs,missingApprovedRoutes:missing,scopeComplete:missing.length===0,commercialReleaseAccepted:false,indexApproved:0,planned:routes.filter(r=>r.indexPlan==='planned').length,conditional:routes.filter(r=>r.indexPlan==='conditional').length,historicalSerpSamples:routes.filter(r=>r.serpSample).length,missingHistoricalSamples:routes.filter(r=>!r.serpSample).length,notes:'File and metadata presence only. No search-intent, real Office, live headers or production compatibility acceptance. Keep all routes noindex until separately approved.'};
await mkdir('artifacts/release',{recursive:true});
await writeFile('artifacts/release/readiness.json',JSON.stringify({summary,routes:report},null,2));
console.log(JSON.stringify(summary));

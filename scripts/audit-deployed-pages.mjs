import {routes} from './evidence-routes.mjs';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {industryRoutes} from '../src/core/industry-config.mjs';
const run=promisify(execFile),root='dist/site',records=[],downloads=new Set();
const paths=['/','/workspace/',...routes.flatMap(r=>[r.path,'/workspace'+r.path])];
const read=p=>readFile(join(root,p,'index.html'),'utf8');
const directory=(await read("/invoice-templates/")).match(/<section[^>]*id="by-industry"[^>]*>([\s\S]*?)<\/section>/)?.[1];
assert.ok(directory,"Missing deployed industry directory");
const seen=new Set();
for(const path of paths){
 const html=await read(path);
 if(path.startsWith("/invoice/")){
  assert.ok(directory.includes('href="'+path+'"'),path+" missing from final industry directory");
  assert.ok(directory.includes('href="'+path+'blank-template.docx"'),path+" missing direct industry download");
 }
 if(/^\/(invoice|estimate|quote)\//.test(path)){
  assert.doesNotMatch(html,/Create (?:invoice|estimate|quote) documents for /,path+" generic industry description");
 }

 assert.match(html,/name="robots" content="noindex,nofollow"/,path);
 assert.ok((html.match(/class="skip-link"/g)||[]).length<=1,path);
 if(path.includes('/es/')){
  assert.match(html,/Navegación principal/,path);
  assert.doesNotMatch(html,/>Document makers<|>Skip to main content</);
 }
 if(path.startsWith('/workspace/')||path==='/')continue;
 const route=routes.find(r=>r.path===path);
 const title=html.match(/<title>([^<]+)<\/title>/)[1];
 const description=html.match(/name="description" content="([^"]+)"/)?.[1];
 const heading=html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/)?.[1].replace(/<[^>]*>/g,'');
 assert.ok(title&&heading&&description,path);
 const intent=route.primaryIntent.trim().toLowerCase();
 assert.ok(!seen.has(intent),'Duplicate primary intent '+intent);seen.add(intent);
 const files=[...new Set([...html.matchAll(/href="(\/[^"]+\.(?:xlsx|pdf|docx))"/g)].map(m=>m[1]))];
 for(const file of files)downloads.add(file);
 const industry=industryRoutes.find(r=>r.path===path);
 if(industry){
  const images=[...html.matchAll(/src="([^"]+\.svg)"/g)].map(m=>m[1]);
  assert.equal(images.length,2,path);
  for(const src of images){
   const image=await readFile(join(root,src),'utf8');
   assert.match(image,/<svg /);assert.doesNotMatch(image,/<script|<foreignObject|href=/i);
   if(src.endsWith('-example.svg'))assert.match(image,/FICTIONAL DATA/);
  }
 }
 const words=s=>s.toLowerCase().replace(/&amp;/g,' ').split(/[^a-z0-9áéíóúñ]+/).filter(Boolean);
 const terms=new Set(words(title+' '+heading+' '+description));
 const checkTerms=words(intent).filter(word=>!terms.has(word));
 const wantsFile=/template|plantillas/.test(intent);
 if(wantsFile)assert.ok(files.length,path+' lacks a downloadable file');
 records.push({...route,title,heading,description,checkTerms,files,industry:industry?.industry,review:'pending',approved:false});
}
for(const path of downloads){
 const file=await readFile(join(root,path));
 if(path.endsWith('.pdf')){
  assert.equal(file.toString('ascii',0,5),'%PDF-');
  if(/^\/(invoice|estimate|quote)\/.+\/blank-(letter|a4)\.pdf$/.test(path)){
   const pdf=file.toString('latin1');
   assert.match(pdf,/\/Type \/Pages \/Count 1\b/,path);
   assert.match(pdf,/\(Total\)/,path);
  }
 }else assert.equal(file.readUInt32LE(0),0x04034b50,path);
}
await mkdir('artifacts/release',{recursive:true});
await writeFile('artifacts/release/page-review.json',JSON.stringify(records,null,2));
console.log(paths.length,'entries,',seen.size,'unique primary intents,',downloads.size,'distinct downloads checked.');
if(process.argv.includes('--live')){
 const failures=[],queue=[...paths];
 async function worker(){
  while(queue.length){
   const path=queue.shift();
   try{
    const {stdout}=await run('curl',['--disable','-fsS','--retry','2','--connect-timeout','8','--max-time','25','-D','-','https://business-document-studio.pages.dev'+path],{maxBuffer:4000000});
    const split=stdout.search(/<!doctype html/i);
    assert.ok(split>0);
    const headers=stdout.slice(0,split);
    assert.match(headers,/^HTTP\/\S+ 200\b/im);
    assert.match(headers,/^x-robots-tag: noindex, nofollow/im);
    assert.match(headers,/^content-security-policy: .*connect-src 'none'/im);
    assert.equal(stdout.slice(split).match(/<title>(.*?)<\/title>/)?.[1],(await read(path)).match(/<title>(.*?)<\/title>/)?.[1]);
   }catch(e){failures.push([path,e.message.slice(0,200)])}
  }
 }
 await Promise.all(Array.from({length:5},worker));
 assert.deepEqual(failures,[]);
 console.log('Live response policy and page titles matched for all',paths.length,'entries.');
}

import {describePage} from "./search-graph.mjs";
import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {origin,previous} from "./site-identity.mjs";

// Owner approval 2026-12-30 covers the homepage and P01–P86 only.
export async function publishIndex(stage){
 const routes=JSON.parse(await readFile("src/config/routes.json","utf8"));
 assert.deepEqual(routes.map(r=>r.id),Array.from({length:86},(_,i)=>"P"+String(i+1).padStart(2,"0")));
 const paths=["/",...routes.map(r=>r.path)];
 assert.equal(new Set(paths).size,87);
 const entries=[],titles=new Set(),descriptions=new Set();
 for(const path of paths){
  assert.match(path,/^\/(?:[a-z0-9-]+\/)*$/);
  assert.ok(!path.startsWith("/workspace/"));
  const file=join(stage,path,"index.html");
  const raw=(await readFile(file,"utf8")).replace('<meta name="robots" content="noindex,nofollow">','<meta name="robots" content="index,follow">');
  const {page,name,description}=describePage(raw,path);
  assert.ok([...name].length<=60,path+" title exceeds 60 characters: "+name);
  assert.ok([...description].length<=160,path+" description exceeds 160 characters");
  assert.ok(!titles.has(name)&&!descriptions.has(description),path+" duplicate metadata");
  titles.add(name);
  descriptions.add(description);
  for(const [,target] of page.matchAll(/<a\b[^>]*\bhref="(\/[^"#?]*\/)"/g)){
   if(!target.startsWith("/workspace/")&&!["/about/","/privacy/","/terms/","/help/","/contact/"].includes(target))
    assert.ok(paths.includes(target),path+" broken link "+target);
  }
  assert.deepEqual(page.match(/<meta name="robots"[^>]*>/g),['<meta name="robots" content="index,follow">']);
  assert.ok(page.includes('<link rel="canonical" href="'+origin+path+'">'));
  await writeFile(file,page);
  entries.push('  <url><loc>'+origin+path+'</loc></url>');
 }
 const headers=join(stage,"_headers");
 const common=(await readFile(headers,"utf8")).replace(/^  X-Robots-Tag: noindex, nofollow\r?\n/m,"");
 assert.doesNotMatch(common,/X-Robots-Tag/i);
 const blocked=["/workspace","/workspace/*",previous+"/*","https://:version."+new URL(previous).hostname+"/*","/*.pdf","/*.xlsx","/*.docx"];
 await writeFile(headers,common.trimEnd()+"\n"+blocked.map(p=>p+"\n  X-Robots-Tag: noindex, nofollow\n").join(""));
 await writeFile(join(stage,"robots.txt"),"User-agent: *\nAllow: /\n\nSitemap: "+origin+"/sitemap.xml\n");
 await writeFile(join(stage,"sitemap.xml"),'<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+entries.join("\n")+"\n</urlset>\n");
}

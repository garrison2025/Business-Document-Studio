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
 const entries=[];
 for(const path of paths){
  assert.match(path,/^\/(?:[a-z0-9-]+\/)*$/);
  assert.ok(!path.startsWith("/workspace/"));
  const file=join(stage,path,"index.html");
  const page=(await readFile(file,"utf8")).replace('<meta name="robots" content="noindex,nofollow">','<meta name="robots" content="index,follow">');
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

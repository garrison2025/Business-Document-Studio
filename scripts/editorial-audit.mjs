import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {priorityContent} from "../src/config/priority-content.mjs";
import {taskContent} from "../src/config/task-content.mjs";

const normalize=text=>text.toLowerCase().replace(/<[^>]+>|&[a-z0-9#]+;/gi," ").replace(/[0-9]+(?:[.,][0-9]+)*/g,"0").replace(/[^\p{L}0]+/gu," ").trim();
export function phrases(text){
 const words=normalize(text).split(" ");
 return new Set(words.slice(6).map((_,i)=>words.slice(i,i+7).join(" ")));
}
export function similarity(a,b){
 let overlap=0;
 for(const term of a)if(b.has(term))overlap++;
 return 2*overlap/(a.size+b.size||1);
}
export async function editorialAudit(root){
 const routes=JSON.parse(await readFile("src/config/routes.json","utf8"));
 const seen=new Map(),pages=[],pairs=[];
 for(const {path} of routes){
  const page=priorityContent[path]||taskContent[path];
  if(page)for(const line of [...page.steps,...page.faq.flat()]){
   const key=normalize(line);
   if(key.split(" ").length<10)continue;
   if(seen.has(key))throw Error("Reused editorial copy "+seen.get(key)+" and "+path+" "+line);
   seen.set(key,path);
  }
  const html=await readFile(join(root,path,"index.html"),"utf8");
  const main=(html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i)?.[1]||html).split('<h2>Related tools</h2>')[0];
  const blocks=[...main.matchAll(/<(p|li|summary|h2)\b([^>]*)>([\s\S]*?)<\/\1>/gi)]
   .filter(m=>!/(small|eyebrow)/.test(m[2])&&!/^(DOCX ·|Printable, industry-specific|Editable XLSX with task-specific|FICTIONAL EXAMPLE)/.test(m[3]))
   .map(m=>m[3]);
  const terms=phrases(blocks.join(" "));
  if(!terms.size)throw Error("No prose detected "+path);
  for(const other of pages)pairs.push({a:path,b:other.path,score:similarity(terms,other.terms)});
  pages.push({path,terms});
 }
 pairs.sort((a,b)=>b.score-a.score);
 console.log("Editorial comparison",pages.length,"pages",pairs.length,"pairs",pairs.slice(0,3));
 if(pairs[0]?.score>=0.55)throw Error("Review overlapping articles before publishing "+JSON.stringify(pairs[0]));
}

import {readFile} from "node:fs/promises";
import assert from "node:assert/strict";

const evidence=JSON.parse(await readFile(new URL("../docs/page-research/web-samples-20261228.json",import.meta.url)));
const supplemental=JSON.parse(await readFile(new URL("../docs/page-research/receivables-samples.json",import.meta.url)));
export function compareSearchTasks(routes){
 const corpus={...evidence.samples,...supplemental.samples};
 assert.deepEqual(Object.keys(corpus),routes.map(r=>r.id));
 return Object.fromEntries(routes.map(row=>{
  const {id,path,primaryIntent}=row;
  const {query,urls}=corpus[id];
  assert.equal(query,primaryIntent+(path.startsWith("/es/")?" Estados Unidos":" USA"));
  assert.equal(urls.length,10);
  assert.equal(new Set(urls).size,10);
  const domains=new Set(urls.map(link=>new URL(link).hostname.replace(/^www\./,"")));
  const overlaps=routes.filter(r=>r.id!==id).map(r=>({
   id:r.id,shared:corpus[r.id].urls.filter(url=>urls.includes(url))
  })).filter(r=>r.shared.length).sort((a,b)=>b.shared.length-a.shared.length);
  const record=supplemental.samples[id]?supplemental:evidence;
  return [path,{query,date:record.date,method:record.source,domains:domains.size,overlaps,
   review:domains.size<4?"Check narrow supplier coverage and physical products":overlaps.some(r=>r.shared.length>=2)?"Compare adjacent tasks and first actions":"Check against localized desktop results",
   indexApproved:false}];
 }));
}

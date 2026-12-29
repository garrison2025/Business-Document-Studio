import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {industryRoutes} from '../src/core/industry-config.mjs';
import {priorityDocument} from '../src/config/priority-content.mjs';
import {specialistExample} from '../src/config/intent-content.mjs';
const catalog=JSON.parse(readFileSync(new URL('../ui-a7s/src/bds/library-index.json',import.meta.url)));
test('Industry catalog amounts and charge rows match the main worked examples',()=>{
 assert.equal(industryRoutes.length,59);
 assert.equal(new Set(catalog.map(x=>x.title.toLowerCase())).size,catalog.length);
 for(const {path} of industryRoutes){
  const entry=catalog.find(x=>x.example===path);
  const doc=['/estimate/cleaning/','/invoice/rental/'].includes(path)?specialistExample(path):priorityDocument(path,true);
  assert.equal(entry.sample.total,doc.totals.find(r=>r[0]==='Total')[1],path);
  assert.deepEqual(entry.charges,doc.items.slice(1).map(([name,qty,unit,price,,gross])=>[name,qty+' '+unit+' × '+price,gross]),path);
  assert.equal(entry.editor,'/workspace'+path);
 }
});

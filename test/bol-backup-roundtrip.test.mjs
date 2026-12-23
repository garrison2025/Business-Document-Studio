import test from 'node:test';
import assert from 'node:assert/strict';
import {emptyBol,emptyCargo,bolBackup,serializeBolBackup,parseBolBackup} from '../src/core/bol-drafts.mjs';

test('a valid large freight library can import its own UTF-8 backup including revisions',()=>{
  const input=emptyBol('2026-12-19');
  input.instructions='Carga frágil · 包裹';
  input.cargoLines=Array.from({length:250},()=>emptyCargo());
  const rows=Array.from({length:40},(_,i)=>({
    id:'synthetic-'+i,revision:2,input,
    history:[0,1].map(revision=>({revision,input:{...input,reference:'version-'+revision}}))
  }));
  const genuine=bolBackup(rows);
  const before=JSON.stringify(genuine,null,2);
  assert.ok(Buffer.byteLength(before)>8*1024*1024+1024);
  assert.throws(()=>parseBolBackup(before),/oversized/);
  const output=serializeBolBackup(rows);
  assert.ok(Buffer.byteLength(output)<=8*1024*1024+1024);
  assert.deepEqual(parseBolBackup(output),genuine.records);
});
test('preserve old small BOL backups and reject genuinely excessive payloads',()=>{
  assert.deepEqual(parseBolBackup(JSON.stringify(bolBackup([]),null,2)),[]);
  assert.deepEqual(parseBolBackup(serializeBolBackup([])),[]);
  assert.throws(()=>parseBolBackup(' '.repeat(8*1024*1024+1025)),/oversized/);
});
test('the exporter refuses an over-cap UTF-8 library as a whole, without trimming data',()=>{
  const input=emptyBol(); input.cargoLines=Array.from({length:250},()=>({...emptyCargo(),description:'装'.repeat(220)}));
  const rows=Array.from({length:50},(_,i)=>({id:'over-'+i,revision:0,input,history:[]}));
  assert.throws(()=>serializeBolBackup(rows),/exceeds 8 MB/);
  assert.equal(rows.length,50); assert.equal(rows[49].input.cargoLines[249].description.length,220);
});

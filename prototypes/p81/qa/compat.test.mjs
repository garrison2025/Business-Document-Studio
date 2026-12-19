import test from 'node:test';import assert from 'node:assert/strict';
import {cleanDocument,newDocument} from '../../../src/core/documents.mjs';
import {makeDocumentBackup,parseDocumentBackup} from '../../../src/core/document-backup.mjs';
import {readSetting,writeSetting,fixture} from '../setup.mjs';
const day='2026-12-19';
test('do not place presentation language in legacy V4 document; it is dropped by canonical parser',()=>{
 const r=newDocument(fixture,'legacy-1'),v4=makeDocumentBackup([r],[],day,[],{library:[],quickDraft:fixture,settings:{theme:'light'}});
 const mutated=JSON.parse(v4);mutated.documents[0].document.exportLocale='es-US';mutated.quickDraft.exportLocale='es-US';assert.deepEqual(parseDocumentBackup(JSON.stringify(mutated),day),parseDocumentBackup(v4,day));assert.deepEqual(cleanDocument({...fixture,exportLocale:'es-US'}),cleanDocument(fixture));});
test('device data is scoped by document; unknown locale, storage failure and migration are explicit',()=>{
 const model=new Map(),kv={getItem:key=>model.get(key)??null,setItem:(key,v)=>model.set(key,v)};assert.equal(readSetting(kv,'legacy-1'),'en-US');assert(writeSetting(kv,'legacy-1','es-US'));assert(!writeSetting(kv,'legacy-1','fr-FR'));assert.equal(readSetting(kv,'legacy-1'),'es-US');assert.equal(readSetting(kv,'legacy-2'),'en-US');
 const offline={getItem:()=>{throw Error('Storage blocked');},setItem:()=>{throw Error('Storage blocked');}};assert.equal(readSetting(offline,'legacy-1'),'en-US');assert(!writeSetting(offline,'legacy-1','es-US'));});

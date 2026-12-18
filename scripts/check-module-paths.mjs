import assert from 'node:assert/strict';
import {readFile,readdir,stat} from 'node:fs/promises';
import {resolve,dirname} from 'node:path';
const root=resolve(process.argv[2]||'dist/site'),files=[];
async function walk(dir){for(const e of await readdir(dir,{withFileTypes:true})){const p=resolve(dir,e.name);if(e.isDirectory())await walk(p);else if(e.name.endsWith('.mjs'))files.push(p)}}
await walk(root);
let imports=0;
for(const f of files){const src=await readFile(f,'utf8');for(const [,path] of src.matchAll(/(?:\bfrom\s+|\bimport\s*\(\s*|\bimport\s*)["'](\.{1,2}\/[^"']+)["']/g)){const dst=resolve(dirname(f),path);assert.ok(dst.startsWith(root+'/'),f+' external path '+path);assert.ok((await stat(dst)).isFile(),f+' missing '+path);imports++}}
console.log(files.length+' local modules; '+imports+' relative imports resolved');

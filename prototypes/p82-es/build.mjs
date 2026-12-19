import assert from "node:assert/strict";
import {mkdir,writeFile,copyFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {assetPlan,fixedRoute,htmlDocument,makeAsset,media,templateDocument} from "../../src/public/p82-es/catalog.mjs";
const target=resolve(process.argv[2]??"dist/p82-local");
const route=join(target,fixedRoute);
const files=assetPlan();
await mkdir(join(route,"previews"),{recursive:true});
for(const id of ["limpieza-residencial","servicios-creativos"]){const name=id+".webp";await copyFile(new URL("./previews/"+name,import.meta.url),join(route,"previews",name));}
await mkdir(join(route,"archivos"),{recursive:true});
await Promise.all(files.map(async f=>{
 const bytes=makeAsset(f);
 assert.ok(bytes.length>1000,f.name);
 assert.ok(f.format==="pdf"?String.fromCharCode(...bytes.slice(0,4))==="%PDF":bytes[0]===80&&bytes[1]===75,f.name);
 await writeFile(join(route,"archivos",f.name),bytes);
}));
await writeFile(join(route,"index.html"),htmlDocument());
for(const file of ["p82.css","p82.js"])await copyFile(new URL("./"+file,import.meta.url),join(route,file));
const model=templateDocument("limpieza-residencial","ejemplo"),changed=templateDocument("limpieza-residencial","ejemplo",{quantity:"4"});
assert.deepEqual([model.s.subtotal,model.s.tax,model.s.total],["59.97","4.95","64.92"]);
assert.deepEqual([changed.s.subtotal,changed.s.tax,changed.s.total],["79.96","6.60","86.56"]);
console.log(JSON.stringify({target,route,files:files.length,mime:media,syntheticTotals:[model.s.total,changed.s.total]},null,2));

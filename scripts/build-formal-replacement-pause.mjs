import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {cp,mkdtemp,readFile,readdir,rename,rm,writeFile} from "node:fs/promises";
import {join} from "node:path";

// Prepare a separate local fallback from the exact assembled release; never edit dist/site.
const source="dist/site",output="dist/formal-replacement-pause",tmp=await mkdtemp("dist/.formal-replacement-pause-");
const moduleName="workspace/replacement-store.mjs",active="export const replacementWritesEnabled=true";
const hash=data=>createHash("sha256").update(data).digest("hex");
async function names(dir,prefix=""){
 const nested=await Promise.all((await readdir(dir,{withFileTypes:true})).map(e=>{
  const name=prefix+e.name;
  assert.ok(e.isDirectory()||e.isFile(),"Unexpected artifact entry: "+name);
  return e.isDirectory()?names(join(dir,e.name),name+"/"):[name];
 }));
 return nested.flat().sort();
}
try{
 const target=join(tmp,"site"),expected=await names(source);
 const original=await readFile(join(source,moduleName),"utf8");
 assert.equal(original.split(active).length,2,"Build the exact active candidate before creating a pause package");
 const changed=original.replace(active,"export const replacementWritesEnabled=false");
 await cp(source,target,{recursive:true,force:false,errorOnExist:true});
 await writeFile(join(target,moduleName),changed);
 assert.deepEqual(await names(target),expected);
 const checks=[];
 for(const name of expected){
  const bytes=await readFile(join(target,name));
  assert.equal(hash(bytes),hash(name===moduleName?Buffer.from(changed):await readFile(join(source,name))),"Pause package must otherwise be identical: "+name);
  checks.push(hash(bytes)+"  site/"+name);
 }
 const manifest=checks.join("\n")+"\n";
 await writeFile(join(tmp,"SHA256SUMS"),manifest);
 // A previous nonempty output is never silently replaced.
 await rename(tmp,output);
 console.log(JSON.stringify({files:checks.length,manifestSHA256:hash(manifest),pausedModuleSHA256:hash(changed),output,deploy:false}));
}finally{await rm(tmp,{recursive:true,force:true});}

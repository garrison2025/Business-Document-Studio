// Normal product build: one public guide and one private BOL tool. No extra inspector page.
import assert from 'node:assert/strict';
import {access,readFile,writeFile,mkdir} from 'node:fs/promises';import {join} from 'node:path';
import {fresh} from '../preview/bol84/model.mjs';import {docx,pdf,xlsx} from '../preview/bol84/files.mjs';
const folder=new URL('../preview/bol84/',import.meta.url),input=p=>readFile(new URL(p,folder),'utf8');
export async function buildV15Bol(stage,route){
 if(route.id!=='P84'||route.indexable!==false||route.workspacePath!=='/workspace/bill-of-lading-generator/')throw Error('Unapproved BOL route.');
 const pub=join(stage,route.path),priv=join(stage,route.workspacePath);
 for(const p of [pub,priv]){try{await access(p);throw Error('P84 could not be staged: an existing route would be overwritten.');}catch(e){if(e.code!=='ENOENT')throw e;}await mkdir(p);}
 const css=await input('bol84.css');await writeFile(join(pub,'bol84.css'),css,{flag:'wx'});await writeFile(join(priv,'bol84.css'),css,{flag:'wx'});
 const source=await input('index.html');
 const workbench='<main class="bol-desk" id="main-content">',scripts='<script type="module" src="./ui.mjs"></script><script type="module" src="./integration/pair-ui.mjs"></script>';
 assert.equal(source.split(workbench).length,2);
 assert.equal(source.split(scripts).length,2);
 // Controls must not accept a click while their static modules are loading.
 const privateHtml=source.replace(workbench,'<p id="bol-loading" role="status">Loading the local shipment editor…</p>'+workbench.replace('>',' aria-busy="true" inert>'))
  .replace('<header><span class="kicker">','<header><p><a href="/bill-of-lading-generator/">Back to freight forms</a></p><span class="kicker">')
  .replace(scripts,'<script type="module" src="./mount.mjs"></script>');
 const mount="import './ui.mjs';\nimport './integration/pair-ui.mjs';\nconst desk=document.getElementById('main-content');\ndesk.inert=false;desk.removeAttribute('aria-busy');document.getElementById('bol-loading').remove();\n";
 await writeFile(join(priv,'mount.mjs'),mount,{flag:'wx'});

 for(const f of ['index.html','model.mjs','files.mjs','store.mjs','ui.mjs']){
  const content=f==='index.html'?privateHtml:await input(f);
  await writeFile(join(priv,f),content,{flag:'wx'});
 }
 await mkdir(join(priv,'integration'));
 for(const f of ['pair-ui.mjs','portable-pair.mjs'])await writeFile(join(priv,'integration',f),(await input('integration/'+f)).replaceAll('../../../core/','../../core/'),{flag:'wx'});
 for(const [name,fn] of Object.entries({docx,pdf,xlsx}))await writeFile(join(pub,'blank.'+name),fn(fresh(),true),{flag:'wx'});
 const url=new URL('example.png',folder);await writeFile(join(pub,'example.png'),await readFile(url),{flag:'wx'});
 const publicHTML='<!doctype html><html lang="en" data-d1="public"><head><meta charset="utf-8"><meta name="robots" content="noindex,nofollow"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Free Bill of Lading Form, Template &amp; Generator</title><meta name="description" content="Prepare a user-entered road freight worksheet, preview package counts and weight, and download printable PDF or editable Word and Excel."><link rel="stylesheet" href="./bol84.css"></head><body><main class="bol-public" id="main-content"><small>FREIGHT DOCUMENTS</small><h1>Bill of Lading Generator</h1><p>Record the packages going on the truck, their weights, and where they are going. This user-prepared straight road bill is not a carrier-issued receipt or an invoice.</p><p><a class="primary" href="/workspace/bill-of-lading-generator/">Prepare a private shipment</a></p><section><h2>The scale reads 200 lb. What do you enter?</h2><p>Four identical 50 lb cartons can be entered as four × 50 lb. If you weighed those together, choose whole-line weight and enter 200 lb once. Three more cartons at 30 lb each bring the load to seven cartons and 290 lb.</p><figure><img src="example.png" width="612" height="792" alt="Fictional shipment: seven cartons and 290 pounds"><figcaption>Original sample rendered from the generated Letter PDF.</figcaption></figure></section><section><h2>Start with a blank freight form</h2><ul><li><a href="blank.pdf" download>Printable US Letter PDF</a></li><li><a href="blank.docx" download>Editable Word document</a></li><li><a href="blank.xlsx" download>Excel cargo and weight worksheet</a></li></ul></section><section><h2>Which paper do you need?</h2><p>A <a href="/invoice/trucking/">trucking invoice</a> bills for transportation. A <a href="/delivery-note/">delivery note</a> records dispatch or arrival. A commercial invoice describes a sale and its value. No payment, carrier signature or customer documents are created by this page.</p><p><a href="/invoice-templates/">Browse invoice templates</a> if billing is your next task.</p></section></main></body></html>';
 await writeFile(join(pub,'index.html'),publicHTML,{flag:'wx'});
}

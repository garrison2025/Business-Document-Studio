import {access,cp,mkdir,mkdtemp,writeFile,readFile,rename} from 'node:fs/promises';
import {tmpdir} from 'node:os';import {join} from 'node:path';import {fileURLToPath} from 'node:url';
import {localEsInvoiceRoutes,assertLocalV15Build} from '../v15-local/routes.mjs';import {execFileSync} from 'node:child_process';
assertLocalV15Build();
const root=fileURLToPath(new URL('../../',import.meta.url)),stage=join(await mkdtemp(join(tmpdir(),'bds-es-pair-')),'site');
await cp(join(root,'dist/site'),stage,{recursive:true,force:false,errorOnExist:true});
const ws=join(stage,'workspace'),gallery=join(stage,'es/plantillas-de-facturas'),landing=join(stage,'es/generador-de-facturas'),mod=join(ws,'p81');
for(const entry of localEsInvoiceRoutes){
 const p=join(stage,entry.publicPath,'index.html');
 try{await access(p);throw Error('Local expansion cannot replace an existing public route: '+entry.publicPath);}catch(e){if(e.code!=='ENOENT')throw e;}
 await access(join(stage,entry.workspacePath,'index.html'));
}
await mkdir(landing,{recursive:true});await mkdir(mod);
execFileSync(process.execPath,[join(root,'prototypes/p82-es/build.mjs'),stage],{cwd:root,stdio:'ignore'});
const file=join(gallery,'index.html'),from=await readFile(file,'utf8');
let catalogue=from.replace('<h1>Plantillas de facturas en español</h1>','<h1>Plantillas de facturas en español</h1><nav aria-label="Herramientas de facturación"><a href="/es/generador-de-facturas/">Generador de facturas</a> · <a href="/workspace/invoice-generator/?lang=es-US">Abrir el editor</a></nav>');
for(const [key,title] of [['limpieza-residencial','limpieza residencial'],['servicios-creativos','servicios creativos']]){const at='<h2 id="'+key+'">';const prefix='<p><a class="editor-cta" href="/workspace/invoice-generator/?lang=es-US&amp;template='+key+'">Editar factura de '+title+'</a></p>';catalogue=catalogue.replace(at,prefix+at);}
await writeFile(file,catalogue);
const staticLanding='<!doctype html><html lang="es-US"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Generador de facturas gratis en español | Business Document Studio</title><meta name="description" content="Prepara una factura en español o inglés para un cliente de Estados Unidos, revisa los importes y guarda un archivo en tu dispositivo."><link rel="stylesheet" href="/es/plantillas-de-facturas/p82.css"></head><body><header class="band"><div class="wrap">Business Document Studio</div></header><main class="wrap"><p class="rubric">Facturación de pequeños negocios en EE. UU.</p><h1>Generador de facturas gratis</h1><p class="intro">Haz una factura en el idioma que usas para trabajar, aunque tu cliente necesite el archivo en otro idioma.</p><p><a href="/workspace/invoice-generator/?lang=es-US">Crear factura en el editor</a> · <a href="/es/plantillas-de-facturas/">Buscar una plantilla por oficio</a> · <a href="/invoice-generator/" lang="en-US">English information</a></p><section><h2>Qué cobrar y qué entregar</h2><p>Describe qué trabajo hiciste y añade cantidades y precios. Si cobraste por edición, especifica cuántas imágenes entregaste y qué incluía la revisión. Introduce tú la tasa que corresponde a tu caso; el editor no determina el impuesto.</p><p>Antes de guardar, revisa el subtotal, el impuesto y el total. Por ejemplo, tres servicios de $19.99 dan $59.97 antes de impuestos; nuestra tasa ficticia de 8.25 % deja un total de $64.92.</p></section><section><h2>Comparte una copia legible</h2><p>Selecciona el idioma de los rótulos del archivo sin cambiar la moneda ni el texto de tu cliente. Puedes sacar un PDF para imprimir, un documento editable de Word o una hoja de Excel con fórmulas. La factura no registra un pago.</p></section></main></body></html>';
await writeFile(join(landing,'index.html'),staticLanding,{flag:'wx'});
const source=await readFile(join(root,'prototypes/p81/index.html'),'utf8'),css=source.match(/<style>([\s\S]*?)<\/style>/)[1],html=source.match(/<main>[\s\S]*?<\/main>/)[0];
await writeFile(join(mod,'view.mjs'),'export const content='+JSON.stringify(html)+';\n');
await writeFile(join(mod,'view.css'),css+'\n.es-nav{padding:0 0 .8rem;display:flex;flex-wrap:wrap;gap:.7rem}.es-nav a{color:#702338}.es-nav a:focus-visible{outline:3px solid #702338}');
await writeFile(join(mod,'paper.mjs'),await readFile(join(root,'prototypes/v15-local/paper.mjs')),{flag:'wx'});
for(const paper of ['a4','letter'])await writeFile(join(mod,paper+'.css'),'@page{size:'+paper+';margin:14mm}\n');
for(const n of ['exports','pdf','p81-locale']){
 const s=(await readFile(join(root,'prototypes/p81/runtime',n+'.mjs'),'utf8')).replaceAll('../../../src/preview/','../').replaceAll('../../../src/core/','../core/');
 await writeFile(join(mod,n+'.mjs'),s,{flag:'wx'});
}
for(const n of ['setup','ui']){let s=(await readFile(join(root,'prototypes/p81/'+n+'.mjs'),'utf8')).replaceAll('../../src/preview/','../').replaceAll('../../src/core/','../core/').replaceAll('./runtime/','./');
 if(n==='ui'){
  const inline="$('paperCSS').textContent='@page{size:'+$('paper').value+';margin:14mm}'";
  if(!s.includes(inline))throw Error("P81 paper handler not found.");
  s="import {selectPrintPaper} from './paper.mjs';\n"+s.replace(inline,"selectPrintPaper($('paper').value)");
  s+="\nconst industry={ 'limpieza-residencial':['Limpieza residencial','Lavado de ventanas interiores'], 'servicios-creativos':['Servicios creativos','Edición de fotografías'] };\nconst code=new URLSearchParams(location.search).get('template');if(Object.hasOwn(industry,code)){const [name,line]=industry[code];d.lines[0].description=line;saved=JSON.stringify(d);const a=document.createElement('p');a.id='template-intent';a.textContent='Plantilla editable: '+name+'. Revisa la descripción y añade tus propios datos.'; document.querySelector('main header').append(a);render();}\nwindow.addEventListener('beforeunload',e=>{if(!dirty())return;e.preventDefault();e.returnValue='';});\n";
 }await writeFile(join(mod,n+'.mjs'),s);
}
await writeFile(join(mod,'mount.mjs'),`
import {content} from './view.mjs';
import {loadPrintPaper} from './paper.mjs';
if(!['localhost','127.0.0.1','[::1]'].includes(location.hostname))throw Error('Local witness only.');
const template=document.createElement('template');template.innerHTML=content;
for(const el of [...document.querySelectorAll('link[rel=stylesheet]')])el.remove();
document.head.append(Object.assign(document.createElement('link'),{rel:'stylesheet',href:'/workspace/p81/view.css'}));
await loadPrintPaper();
const nav=document.createElement('nav');nav.className='es-nav';nav.setAttribute('aria-label','Navegación de facturación');
for(const [href,label] of [['/es/generador-de-facturas/','Información del generador'],['/es/plantillas-de-facturas/','Volver a plantillas'],['/workspace/invoice-generator/','Editor completo en inglés']])nav.append(Object.assign(document.createElement('a'),{textContent:label,href}));
const main=template.content.querySelector('main');main.hidden=true;main.prepend(nav);
document.body.replaceChildren(template.content);document.body.dataset.p81Variant='es-US';
await import('./ui.mjs');main.hidden=false;
`);
await rename(join(ws,'studio.mjs'),join(ws,'studio-original.mjs'));
await writeFile(join(ws,'studio.mjs'),`
const q=new URLSearchParams(location.search);
if(location.pathname==='/workspace/invoice-generator/'&&q.getAll('lang').length===1&&q.get('lang')==='es-US'&&['localhost','127.0.0.1','[::1]'].includes(location.hostname)){
 await import('./p81/mount.mjs');
}else{
 await import('./studio-original.mjs');
}
`);
console.log(stage);

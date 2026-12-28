import {stationerInnerPage} from "../src/public/stationer-shell.mjs"
import assert from 'node:assert/strict'
import { cp, mkdir, readFile, writeFile, readdir } from 'node:fs/promises'
import { join, relative } from 'node:path'
import { brandHome } from '../src/public/brand-home.mjs'

// The source triplet (A7s routes, reproducible generated fragments, assets) is
// deliberately separate from the unchanged local document engines and exports.
export async function assembleA7s(stage){
 const ui='ui-a7s', native=join(ui,'generated'), root=join(stage,'a7s-ui')
 await mkdir(root,{recursive:true})
 await cp(join(ui,'public'),root,{recursive:true})
 for(const file of ['document-search.mjs','search-index.mjs']) await cp(join(ui,'src/bds',file),join(root,'brand',file))
 await cp(join(ui,'LICENSE'),join(root,'A7s-LICENSE.txt'))
 await cp(join(native,'framework.css'),join(root,'framework.css'))
 const island=await readFile(join(native,'library-island.mjs'),'utf8')
 const catalog=JSON.parse(await readFile(join(ui,'src/bds/library-index.json'),'utf8'))
 const shortcuts=catalog.map(({id,title,example,editor,layout})=>({id,title,example,editor:layout?'/workspace/invoice-generator/?design='+encodeURIComponent(id.slice(6)):editor}))
 await writeFile(join(root,'library-island.mjs'),island+'\nimport {mountShelf} from "./shelf.mjs";\nmountShelf('+JSON.stringify(shortcuts)+');\n')
 const paths=['','invoice-templates','workspace','workspace/invoice-generator','workspace/estimate-generator','workspace/quote-generator']
 for(const path of paths){
   const file=join(stage,path,'index.html'), before=await readFile(file,'utf8')
   let body=await readFile(join(native,(path?path.replaceAll('/','-'):'home')+'.html'),'utf8')
   assert(!/<script\b|\son[a-z]+=|\sstyle=/i.test(body),'unsafe generated markup '+path)
   const styles=['/a7s-ui/framework.css']
   let attrs='',kind
   if(path===''){
     styles.push('/site.css','/d1.css','/a7s-ui/a7s-editorial-detail.css','/a7s-ui/a7s-editorial.css','/a7s-ui/a7s-desk.css')
     const directory=before.match(/(<section class="group"[\s\S]*?)<\/main>/)
     assert(directory&&directory[1].includes('id="calculators"'))
     body=brandHome(directory[1])
   }else if(path==='invoice-templates'){
     styles.push('/site.css','/d1.css','/a7s-ui/a7s-editorial-detail.css','/a7s-ui/a7s-editorial.css')
     body='<div id="bds-library-island">'+body+'</div><script type="module" src="/a7s-ui/library-island.mjs"></script>'
   }else{
     kind=({'workspace':'quick','workspace/invoice-generator':'invoice','workspace/estimate-generator':'estimate','workspace/quote-generator':'quote'})[path]
     styles.push('/workspace/studio.css','/d1.css','/a7s-ui/a7s-editorial-detail.css','/a7s-ui/a7s-editorial.css')
     attrs=' data-preset="'+kind+'"'
     // The generated A7s shell owns layout, not the set of recovery controls.
     // Retain the actual button from this route's current document-engine template.
     const preImport=/<button\b[^>]*\bid="downloadPreImport"[^>]*>[^<]+<\/button>/g
     const freight=/<button\b[^>]*\bid="downloadFreightRecovery"[^>]*>[^<]+<\/button>/g
     const [recovery,...extras]=before.match(freight)||[]
     assert(recovery&&!extras.length,'one engine freight recovery control '+path)
     assert.equal((body.match(preImport)||[]).length,1,'one existing recovery control '+path)
     if(!body.match(freight))body=body.replace(preImport,button=>button+recovery)
     assert.deepEqual(body.match(freight),[recovery],'generated recovery control must match engine '+path)
     body+='<script type="module" src="/workspace/studio.mjs"></script><script type="module" src="/workspace/workspace-menu.mjs"></script>'
   }
   styles.push('/a7s-ui/a7s-workbench.css','/a7s-ui/brand/brand-continuity.css')
   if(kind) styles.push('/workspace/invoice-styles.css')
   if(path==='invoice-templates') styles.push('/a7s-ui/a7s-library-desk.css')
   if(path==='') styles.push('/a7s-ui/brand/stationery.css')
   let head=before.match(/<head>([\s\S]*?)<\/head>/)[1].replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'').replace(/<link\b(?=[^>]*rel="stylesheet")[^>]*>/gi,'')
   assert(head.includes('noindex,nofollow'))
   head+=styles.map(href=>'<link rel="stylesheet" href="'+href+'">').join('')
   await writeFile(file,'<!DOCTYPE html><html lang="en" data-d1="'+(kind?'editor':'home')+'"><head>'+head+'</head><body'+attrs+'>'+body+'</body></html>')
 }
 const picker=join(stage,'workspace/invoice-templates/index.html'),plain=await readFile(picker,'utf8')
 assert(/<body[^>]*>/.test(plain))
 await writeFile(picker,plain.replace('<body','<body class="bds-template-picker"').replace('</head>','<link rel="stylesheet" href="/a7s-ui/a7s-editorial-detail.css"><link rel="stylesheet" href="/a7s-ui/a7s-editorial.css"><link rel="stylesheet" href="/a7s-ui/a7s-template-picker.css"></head>'))
 // Final HTML uses one Stationer shell. Existing tool content, engines
 // and print styles remain underlying sources.
 const fallback='<link rel="stylesheet" href="/a7s-ui/a7s-editorial-detail.css"><link rel="stylesheet" href="/a7s-ui/a7s-editorial.css">';
 const brand='<link rel="stylesheet" href="/a7s-ui/brand/stationery.css"><link rel="stylesheet" href="/a7s-ui/brand/stationer-tools.css"><link rel="stylesheet" href="/a7s-ui/brand/finish.css">';
 async function shells(directory){
  for(const e of await readdir(directory,{withFileTypes:true})){
   const f=join(directory,e.name);
   if(e.isDirectory()){await shells(f);continue}
   if(!e.isFile()||!e.name.endsWith('.html')||f===join(stage,'index.html'))continue;
   const html=await readFile(f,'utf8');
   assert(html.includes('</head>'),f);
   const mode=f===join(stage,'invoice-templates/index.html')?'library':paths.slice(2).some(path=>f===join(stage,path,'index.html'))?'editor':f.startsWith(join(stage,'workspace')+'/')?'workspace':'tool';
   const css=(html.includes('/a7s-ui/a7s-editorial.css')?'':fallback)+brand;
   const route='/'+relative(stage,f).replaceAll('\\','/').replace(/index\.html$/,'');
   const result=stationerInnerPage(html,mode,route).replace('</head>',css+'</head>');
   assert.equal(result.split('class="stationery-brand"').length,2,'one Stationer masthead '+f);
   await writeFile(f,result);
  }
 }
 await shells(stage)
}

import {createHash} from "node:crypto"
import assert from 'node:assert/strict'
import { readFile, readdir, stat, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { priorityContent, priorityDocument } from '../src/config/priority-content.mjs'
import { specialistExample } from '../src/config/intent-content.mjs'
import { templates } from '../src/core/templates.mjs'

const curatedPath='ui-a7s/src/bds/library-entries.json'
const indexPath='ui-a7s/src/bds/library-index.json'
const knownAssets=/\.(?:docx|xlsx|pdf)$/
const formats=new Map([
 ['/invoice-generator/','Itemized invoice generator'],
 ['/invoice-templates/','Classic invoice template'],
 ['/invoice-templates/word/','Word invoice templates'],
 ['/invoice-templates/pdf/','Printable and fillable PDF invoice templates'],
 ['/invoice-templates/excel/','Excel invoice template'],
 ['/invoice-templates/google-docs/','Google Docs invoice template'],
 ['/invoice-templates/google-sheets/','Google Sheets invoice template'],
])
const isFile=async f=>(await stat(f).catch(e=>{if(e.code!=='ENOENT')throw e} ))?.isFile()
const fileLabel=file=>{
 if(file.endsWith('.docx'))return 'Word'
 if(file.endsWith('.xlsx'))return 'Excel'
 const size=file.includes('a4')?'A4':'US Letter'
 return ((file.includes('fillable')?'Fillable':'Printable')+' PDF '+size)
}
const kindFor=path=> path.startsWith('/estimate')?'estimate':path.startsWith('/quote')?'quote':path.includes('receipt')?'receipt':path.startsWith('/invoice')?'invoice':'other'
export async function makeLibraryIndex(site, workspaceRoot=resolve(site,"workspace")) {
 const parse=async path=>JSON.parse(await readFile(path,'utf8'))
 const curated=await parse(curatedPath), byRoute=new Map(curated.map(e=>[e.example,e]))
 const routes=(await parse('src/config/routes.json')).filter(r=>r.renderer!=='specialized'), entries=[]
 const siteFile=path=>resolve(site,'.'+path)
 for(const {path,primaryIntent} of routes){
  const shipped=await readdir(siteFile(path))
  const files=shipped.filter(f=>knownAssets.test(f)&&!f.startsWith('example-')).sort()
  if(!files.length||(!priorityContent[path]&&!formats.has(path)))continue
  const item=byRoute.get(path), doc=['/estimate/cleaning/','/invoice/rental/'].includes(path)?specialistExample(path):priorityContent[path]?priorityDocument(path,true):null
  const title=item?.title||formats.get(path)||doc.rows[0][1]
  const downloads=files.map(file=>({label:fileLabel(file),href:path+file}))
  const editor='/workspace'+path
  assert(await isFile(resolve(workspaceRoot,'.'+path+'index.html')),editor+' must be a generated route')
  if(item)assert(downloads.some(x=>x.href===item.word),'Missing featured Word template '+path)
  // Word styles must select the actual shipped DOCX, never invent another format.
  if(path==='/invoice-templates/word/'){
   for(const t of templates){
    const href=path+'invoice-'+t.id+'.docx'
    assert(downloads.some(x=>x.href===href),href+' must exist')
    entries.push({id:'style-'+t.id,title:t.name+' Invoice · Word design',kind:'invoice',keywords:t.name+' invoice word docx '+t.description,example:path,editor,layout:true,downloads:[{label:'Word',href}]})
   }
   continue
  }
  const sample=doc?{rows:doc.rows.slice(1,4),total:doc.totals.at(-1)?.[1]||''}:null
  const industry=/^\/(invoice|estimate|quote)\//.test(path)
  const charges=industry?doc.items.slice(1).map(([description,qty,unit,rate,,gross])=>[description,qty+' '+unit+' × '+rate,gross]):[]
  const aliases=path==='/estimate/cleaning/'?'carpet spot treatment rooms windows':path==='/invoice/rental/'?'equipment rental monthly rent lease':''
  entries.push({...(industry?{charges}:{}),id:item?.id||path.slice(1,-1).replaceAll('/','-'),title,kind:kindFor(path),keywords:[title,primaryIntent,aliases,item?.keywords,...downloads.map(x=>x.label)].filter(Boolean).join(' '),example:path,editor,downloads,...(item?{featured:true}:{}),...(sample?{sample}:{})})
 }
 const featured=curated.map(x=>{const e=entries.find(t=>t.id===x.id&&t.featured);assert(e,'Missing featured '+x.id);return e})
 const remaining=entries.filter(e=>!e.featured).sort((a,b)=>a.title.localeCompare(b.title,'en')||a.id.localeCompare(b.id,'en'))
 const result=[...featured,...remaining]
 assert.equal(new Set(result.map(x=>x.title.toLowerCase())).size,result.length,'Duplicate catalog labels')
 assert(new Set(result.map(x=>x.id)).size===result.length,'Duplicate search entries')
 return JSON.stringify(result,null,2)+'\n'
}
export async function verifyLibraryIndex(site) {
 const saved=await readFile(indexPath,'utf8')
 assert.equal(saved,await makeLibraryIndex(site),'Template search index differs from actual published directory/files. Run node scripts/library-search-index.mjs --write dist/site, then regenerate ui-a7s.')
 assert.equal((await readFile("ui-a7s/generated/library-index.sha256","utf8")).trim(),createHash("sha256").update(saved).digest("hex"),"A7s library output must be regenerated for this search index")
}
if(process.argv[2]==='--write')await writeFile(indexPath,await makeLibraryIndex(process.argv[3]||'dist/site',process.argv[4]))

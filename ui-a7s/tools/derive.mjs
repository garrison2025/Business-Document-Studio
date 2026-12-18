import {createHash} from "node:crypto"
import {readFile,writeFile,copyFile,mkdir,readdir} from 'node:fs/promises'
import assert from 'node:assert/strict'
const paths=['','invoice-templates','workspace','workspace/invoice-generator','workspace/estimate-generator','workspace/quote-generator']
await mkdir('generated',{recursive:true})
for(const path of paths){
  const html=await readFile('dist/client/'+(path?path+'/':'')+'index.html','utf8')
  const raw=html.match(/<body>([\s\S]*?)<\/body>/)[1]
  const body=raw.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'').replace(/<!--(?:\/?\$|\$\?|\$!)?-->/g,'')
  assert(body.includes('data-a7s-renderer="tanstack-react"'))
  assert(!/<script|on(?:click|load)=| style=|<iframe/i.test(body))
  const name=path?path.replaceAll('/','-'):'home'
  await writeFile('generated/'+name+'.html',body)
}
const css=(await readdir('dist/client/assets')).filter(x=>/^style-.*\.css$/.test(x))
assert.equal(css.length,1)
await copyFile('dist/client/assets/'+css[0],'generated/framework.css')
await copyFile('dist/island/library-island.mjs','generated/library-island.mjs')
await writeFile("generated/library-index.sha256",createHash("sha256").update(await readFile("src/bds/library-index.json")).digest("hex")+"\n")

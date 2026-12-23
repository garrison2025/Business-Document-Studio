import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
// Existing CI's Chromium, same parent origin, separately isolated empty profiles; test helper never ships.
export async function checkFreightFullRestore(browser,base){
 const fixture=await readFile(new URL('./freight-workspace-scenario.mjs',import.meta.url),'utf8');
 let input;
 for(const stage of ['seed','restore','restore','rollback','known-v6','unknown-generation']){
  const ctx=await browser.newContext();
  try{
   await ctx.route(base+'/__fixture_freight__.mjs',r=>r.fulfill({contentType:'text/javascript',body:fixture}));
   const page=await ctx.newPage();await page.goto(base+'/bill-of-lading-generator/');
   input=await page.evaluate(async({stage,input})=>{
    const [s,doc,bol,core,freight,tracker,oldBackup,docs,ops,lib,r51,frozen]=await Promise.all(['/__fixture_freight__.mjs','/workspace/document-store.mjs','/workspace/bol-store.mjs','/workspace/core/bill-of-lading.mjs','/workspace/core/freight-workspace-backup.mjs','/workspace/core/tracker.mjs','/workspace/core/document-backup.mjs','/workspace/core/documents.mjs','/workspace/core/operation-workflow.mjs','/workspace/core/library.mjs','/workspace/r51-generation.mjs','/workspace/stable-recovery-bridge/core/r51-recovery.mjs'].map(p=>import(p)));
    return s.scenario({stage,input,doc,bol,core,freight,tracker,oldBackup,docs,ops,lib,r51,frozen,factory:IDBObjectStore.prototype});
   },{stage,input});
   if(stage==='seed'){
    const ui=await browser.newContext();
    try{
     const tab=await ui.newPage();const errors=[];tab.on('pageerror',e=>errors.push(String(e)));
     for(const route of ['invoice-generator/','estimate-generator/','quote-generator/','']){
      const response=await tab.goto(base+'/workspace/'+route);assert.equal(response.status(),200,route);
      await tab.locator('#main-content:not([inert])').waitFor();
      const target=tab.locator('#documentPanel');await target.locator('summary').first().click();
      const recovery=target.locator('button#downloadFreightRecovery');
      assert.equal(await recovery.isVisible(),true,route+' recovery button is not hidden');
      assert.equal(await recovery.evaluate(el=>typeof el.onclick),'function',route+' recovery action is bound');
     }
     assert.deepEqual(errors,[],'all four editors boot without errors');
     const selected={name:'synthetic-business-freight.json',mimeType:'application/json',buffer:Buffer.from(input)};
     const choose=async(yes)=>{
      let received='';tab.once('dialog',async dialog=>{received=dialog.message();await (yes?dialog.accept():dialog.dismiss())});
      const [chooser]=await Promise.all([tab.waitForEvent('filechooser'),tab.locator('#importDocumentBackup').click()]);
      await chooser.setFiles(selected);
      await tab.waitForFunction(value=>document.getElementById('backupImportStatus').textContent.includes(value),yes?'Backup imported:':'Import canceled.');
      assert.match(received,/1 freight drafts with history/);
      return tab.evaluate(async()=>{const b=await import('/workspace/bol-store.mjs');const d=await import('/workspace/document-store.mjs');return [ (await b.listBolDrafts()).length,Boolean(await d.previousWorkspaceBackup())]});
     };assert.deepEqual(await choose(false),[0,false]);assert.deepEqual(await choose(true),[1,true]);
    }finally{await ui.close()}
   }
  }finally{await ctx.close()}
 }
 assert.equal(input,true);console.log('P84 native same-origin: five-store fixture, chooser cancel/confirm, two clean restores, stale preview and injected transaction abort passed');
}

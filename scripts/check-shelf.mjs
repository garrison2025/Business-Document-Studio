import assert from 'node:assert/strict';
export async function checkShelf(browser,base){
 const ctx=await browser.newContext({viewport:{width:390,height:844}});
 try{
  const p=await ctx.newPage(),errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  await p.goto(base+'/invoice-templates/');
  const menu=p.locator('.library-shelf summary'),star=p.locator('.save-template');
  await menu.click();
  await star.click();
  await p.locator('#library-kind').selectOption('estimate');
  await p.locator('#library-search').fill('plumbing');
  await p.locator('.save-template',{hasText:'Plumbing Estimate'}).waitFor();
  await star.click();
  await p.reload();
  await menu.click();
  assert.equal(await star.getAttribute('aria-pressed'),'true');
  await p.getByRole('button',{name:'Restore last filters'}).click();
  assert.equal(await p.locator('#library-kind').inputValue(),'estimate');
  assert.equal(await p.locator('#library-search').inputValue(),'');
  const saved=p.locator('.library-shelf div button');
  assert.equal(await saved.count(),2);
  await saved.first().click();
  assert.equal(await saved.count(),1);
  assert.deepEqual(errors,[]);
 }finally{await ctx.close()}
}

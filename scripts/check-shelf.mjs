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
  await p.locator('#library-kind').selectOption('quote');
  for(const sector of ['roofing','catering','construction','electrical','graphic-design','landscaping','photography']){
   await p.locator('#library-industry').selectOption(sector);
   assert.equal(await p.locator('.bds-file-list li').count(),1,sector);
   assert.equal(await p.locator('.bds-file-primary').getAttribute('href'),'/workspace/quote/'+sector+'/');
  }
  await p.locator('#library-industry').selectOption('all');
  await p.locator('#library-search').fill('roofing quotes');
  assert.equal(await p.locator('.bds-file-list li').count(),1);
  await p.locator('#library-kind').selectOption('estimate');
  await p.locator('#library-search').fill('carpet cleaning estimates');
  await p.locator('.bds-file-list button').first().click();
  const sample=await p.locator('.bds-compact-sample').innerText();
  assert.match(sample,/500 sq ft × 0.35/);
  assert.match(sample,/175.00/);
  assert.match(sample,/25.00/);
  assert.match(sample,/USD 200.00/);
  assert.doesNotMatch(sample,/183.00/);
  assert.deepEqual(errors,[]);
 }finally{await ctx.close()}
}

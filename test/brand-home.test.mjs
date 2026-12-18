import {test} from 'node:test';
import assert from 'node:assert/strict';
import {brandHome} from '../src/public/brand-home.mjs';
import {readFile} from 'node:fs/promises';
test('approved homepage has all six real workspace launch routes and native picker',()=>{
 const html=brandHome();
 const routes=['invoice-generator','estimate-generator','quote-generator','receipt-generator','purchase-order','credit-note'];
 for(const route of routes){
  assert.ok(html.includes('value="/workspace/'+route+'/"'));
  assert.ok(html.includes('href="/workspace/'+route+'/"'));
 }
 assert.match(html,/aria-label="Document type"/);
 assert.match(html,/href="\/invoice-templates\/"/);
 assert.match(html,/href="#tool-directory"/);
 assert.equal((html.match(/class="stationery-document"/g)||[]).length,6);
});
test('brand assets present locally, no third-party requests',async()=>{
 const html=brandHome();
 for(const m of html.matchAll(/src="\/a7s-ui\/(brand\/[^"]+)"/g)){
  assert.ok((await readFile('ui-a7s/public/'+m[1])).length>0);
 }
 assert.doesNotMatch(html,/https?:\/\//);
});
test('full directory lives inside branded main before workspace footer',()=>{
 const directory='<section class="group directory-group" id="calculators"><a class="tool" href="/invoice-calculator/"><strong>Invoice calculator</strong><span>Calculate totals.</span></a></section>';
 const html=brandHome(directory);
 assert.ok(html.indexOf('class="stationery-home"')<html.indexOf('id="tool-directory"'));
 assert.ok(html.indexOf('id="tool-directory"')<html.indexOf('class="stationery-workspace"'));
 assert.ok(html.indexOf(directory)<html.indexOf('</main>'));
 assert.equal(html.split(directory).length,2);
});

import os,sys,hashlib,functools,threading,http.server
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
source,stage=map(Path,sys.argv[1:3])
before={p.relative_to(source):hashlib.sha256(p.read_bytes()).digest() for p in source.rglob('*') if p.is_file()};assert all((stage/k).exists() and hashlib.sha256((stage/k).read_bytes()).digest()==h for k,h in before.items())
class Quiet(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(stage)));threading.Thread(target=server.serve_forever,daemon=True).start();base=f'http://127.0.0.1:{server.server_port}'
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.environ.get('BDS_CHROMIUM_EXECUTABLE') or None,headless=True,args=['--no-sandbox','--disable-dev-shm-usage']);c=b.new_context(viewport={'width':360,'height':850});p=c.new_page();seen=[];p.on('request',lambda r:seen.append(r.url));p.goto(base+'/bill-of-lading-generator/');expect(p.locator('h1')).to_have_text('Bill of Lading Generator');assert p.locator('input,textarea,script').count()==0;assert p.evaluate('document.documentElement.scrollWidth<=innerWidth');assert p.evaluate('indexedDB.databases()')==[];assert all(u.startswith(base) for u in seen)
 for link in p.locator('a').all():
  from urllib.parse import urljoin
  assert p.request.get(urljoin(p.url,link.get_attribute('href'))).status==200
 assert p.locator('img').evaluate('i=>i.complete&&i.naturalWidth>0');assert p.locator('meta[name=robots]').get_attribute('content')=='noindex,nofollow';assert p.get_by_role('link',name='Prepare a private shipment').get_attribute('href')=='/workspace/bill-of-lading-generator/'
 p.get_by_role('link',name='Prepare a private shipment').click();assert p.url.endswith('/workspace/bill-of-lading-generator/');p.get_by_role('button',name='Load fictional shipment').click();expect(p.locator('#report')).to_contain_text('Shipment weight (lb): 290 lb');p.locator('#reference').fill('PRIVATE-STAGING-FIXTURE');p.locator('#saveDraft').click();expect(p.locator('#storageStatus')).to_contain_text('Saved revision 1');assert 'PRIVATE' not in p.url;assert not any('PRIVATE-STAGING' in u for u in seen)
 c.set_offline(True);seen.clear()
 with p.expect_download() as dl:p.get_by_role('button',name='PDF',exact=True).click()
 assert dl.value.suggested_filename.endswith('.pdf');assert not[u for u in seen if u.startswith('http')];b.close()
server.shutdown()
print(f'{len(before)} original built files byte-identical; public page has no editor fields, script or storage; relative links and actual downloads HTTP 200; private route saves a fixture and first PDF export with 0 offline HTTP requests. Local-only.')

from pathlib import Path
import functools,http.server,threading,sys,os,json,re,hashlib,tempfile
from urllib.parse import urlparse,urljoin
from playwright.sync_api import sync_playwright,expect
from docx import Document
from openpyxl import load_workbook
import fitz
baseline,stage,p82original=map(Path,sys.argv[1:]);source=Path(__file__).resolve().parents[2];out=Path(tempfile.mkdtemp(prefix='bds-es-integrated-proof-'))
old={p.relative_to(baseline):hashlib.sha256(p.read_bytes()).digest() for p in baseline.rglob('*') if p.is_file()};changes=sorted(str(k) for k,v in old.items() if not (stage/k).exists() or hashlib.sha256((stage/k).read_bytes()).digest()!=v)
expected=['workspace/settlements.mjs','workspace/studio.mjs'] if os.getenv('BDS_TEST_FULL')=='1' else ['workspace/studio.mjs']
assert changes==expected,changes
if 'workspace/settlements.mjs' in changes:assert (stage/'workspace/settlements-original.mjs').read_bytes()==(baseline/'workspace/settlements.mjs').read_bytes()
assert len(old)==462
for name in ['workspace/exports.mjs','workspace/pdf.mjs','workspace/tracker.mjs','_headers','robots.txt']:assert (stage/name).read_bytes()==(baseline/name).read_bytes(),name
assert not any('hreflang=' in p.read_text().lower() for p in (stage/'es').rglob('*.html'))
assert (stage/'workspace/studio-original.mjs').read_bytes()==(baseline/'workspace/studio.mjs').read_bytes()
paths=json.loads((source/'src/config/routes.json').read_text()); routefiles=[Path(prefix+r['path'].strip('/'))/'index.html' for prefix in ('','workspace/') for r in paths];assert len(routefiles)==140 and all(k in old and str(k) not in changes for k in routefiles)
assets=sorted((stage/'es/plantillas-de-facturas/archivos').glob('*')); assert len(assets)==16
assert all(x.read_bytes()==(p82original/x.name).read_bytes() for x in assets)
csp=re.search('Content-Security-Policy: (.*)',(stage/'_headers').read_text())[1]
class Quiet(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a):return None
 def end_headers(self):
  self.send_header('Content-Security-Policy',csp);self.send_header('X-Robots-Tag','noindex, nofollow');super().end_headers()
s=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(stage)));threading.Thread(target=s.serve_forever,daemon=True).start();base=f'http://127.0.0.1:{s.server_port}'
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv('BDS_CHROMIUM_EXECUTABLE','/tmp/chromium'),headless=True,args=['--no-sandbox','--disable-dev-shm-usage']);c=b.new_context(accept_downloads=True,viewport={'width':320,'height':760});p=c.new_page();p.set_default_timeout(9000);seen=[];errs=[];p.on('request',lambda r:seen.append(r.url));p.on('pageerror',lambda e:errs.append(str(e)))
 p.goto(base+'/es/generador-de-facturas/');assert 'Generador de facturas gratis' in p.title();assert p.locator('html').get_attribute('lang')=='es-US';assert p.locator('link[hreflang]').count()==0
 p.get_by_role('link',name='Buscar una plantilla por oficio').click();expect(p.locator('h1')).to_have_text('Plantillas de facturas en español');assert 'Plantillas' in p.title() and p.locator('link[hreflang]').count()==0;assert p.locator('meta[name=robots]').get_attribute('content')=='noindex,nofollow';assert p.locator('#results').inner_text()=='2 plantillas disponibles'
 def width(w):p.set_viewport_size({'width':w,'height':820});assert p.evaluate('document.documentElement.scrollWidth<=innerWidth'),(p.url,w)
 for w in [320,360,390,430,1440]:width(w)
 p.locator('#industry').select_option('limpieza-residencial');p.locator('#format').select_option('xlsx');expect(p.locator('#results')).to_have_text('1 plantilla disponible');assert p.locator('a[download]:visible').count()==2
 with p.expect_download() as pulled:p.locator('a[download]:visible').last.click()
 pulled.value.save_as(out/'r82-cleaning.xlsx');assert (out/'r82-cleaning.xlsx').read_bytes()==(p82original/pulled.value.suggested_filename).read_bytes()
 for x in assets:
  r=p.request.get(base+'/es/plantillas-de-facturas/archivos/'+x.name);assert r.status==200 and r.body()==x.read_bytes(),x.name
 p.get_by_role('button',name='Quitar filtros').click();expect(p.locator('#results')).to_have_text('2 plantillas disponibles');assert p.locator('a[download]:visible').count()==16
 p.locator('#industry').select_option('servicios-creativos');p.get_by_role('link',name='Editar factura de servicios creativos').click();expect(p.locator('#template-intent')).to_contain_text('Servicios creativos');assert p.url.endswith('/workspace/invoice-generator/?lang=es-US&template=servicios-creativos');expect(p.locator('#description0')).to_have_value('Edición de fotografías');assert p.evaluate('document.body.dataset.p81Variant')=='es-US'
 for w in [320,360,390,430,1440]:width(w)
 p.get_by_role('link',name='Volver a plantillas').click();expect(p.locator('#results')).to_have_text('2 plantillas disponibles');p.go_back();expect(p.locator('#template-intent')).to_contain_text('Servicios creativos')
 p.get_by_role('link',name='Volver a plantillas').click();p.locator('#industry').select_option('limpieza-residencial');p.get_by_role('link',name='Editar factura de limpieza residencial').click();expect(p.locator('#description0')).to_have_value('Lavado de ventanas interiores')
 for k,v in {'number':'R81-INTEGRATED','business':'Edición y Diseño, LLC','customer':'Paola Núñez','issueDate':'2026-12-19','dueDate':'2027-01-18','quantity0':'3','price0':'19.99','taxRate0':'8.25','notes':'¿Revisión? ¡Sí! Línea de atención.'}.items():p.locator('#'+k).fill(v)
 for k,v in [('Subtotal','$59.97'),('Tax (additional)','$4.95'),('Total','$64.92')]:expect(p.locator('[data-name="'+k+'"]')).to_have_text(v)
 p.locator('#save').click();expect(p.locator('#notice')).to_have_text('Guardada.');id=p.locator('#records').input_value();assert id
 p.locator('#notes').focus();p.locator('#ui').evaluate("x=>{x.value='en-US';x.dispatchEvent(new Event('change'))}");assert p.locator('#notes').evaluate('e=>e===document.activeElement');expect(p.locator('#printed h2')).to_have_text('FACTURA R81-INTEGRATED')
 c.set_offline(True);seenStart=len(seen)
 for key in ['pdf','docx','xlsx']:
  with p.expect_download() as d:p.locator('#'+key).click()
  d.value.save_as(out/('es.'+key))
 p.locator('#ui').select_option('es-US');p.locator('#output').select_option('en-US');expect(p.locator('#printed h2')).to_have_text('INVOICE R81-INTEGRATED')
 with p.expect_download() as d:p.locator('#pdf').click()
 d.value.save_as(out/'en.pdf')
 p.locator('#output').select_option('es-US')
 p.evaluate("()=>{window.p81PrintCalls=0;window.print=()=>{window.p81PrintCalls++}}")
 dimensions=[]
 for number,paper in enumerate(['letter','a4','letter']):
  p.locator('#paper').select_option(paper)
  p.locator('#print').press('Enter')
  file=out/('offline-print-'+str(number)+'.pdf')
  p.emulate_media(media='print')
  p.pdf(path=file,prefer_css_page_size=True)
  p.emulate_media(media='screen')
  with fitz.open(file) as rendered:
   dimensions.append((round(rendered[0].rect.width),round(rendered[0].rect.height)))
   assert '$64.92' in rendered[0].get_text(),rendered[0].get_text()
 assert p.evaluate('window.p81PrintCalls')==3,p.evaluate('window.p81PrintCalls')
 assert all(abs(w-e[0])<=2 and abs(h-e[1])<=2 for (w,h),e in zip(dimensions,[(612,792),(595,842),(612,792)])),dimensions
 assert seen[seenStart:]==[],seen[seenStart:];c.set_offline(False)
 payload=p.evaluate("""async()=>{const mod=await import('/workspace/document-store.mjs'),t=await import('/workspace/tracker-store.mjs');await mod.saveWorkspaceTheme('dark');return [await mod.listDocuments(),await mod.exportDocumentBackup('2026-12-19'),await t.allInvoices()]}""")
 assert payload[0][0]['id']==id and len(payload[0])==1 and payload[2]==[] and json.loads(payload[1])['schemaVersion']==4 and 'exportLocale' not in payload[0][0]['document']
 p.get_by_role('link',name='Editor completo en inglés').click();expect(p.locator('h1').first).to_contain_text('invoice');assert p.evaluate('document.body.dataset.p81Variant||""')==''
 english=p.evaluate("""async()=> (await (await import('/workspace/document-store.mjs')).listDocuments()).map(x=>x.id)""");assert english==[id]
 assert all(u.startswith(base) for u in seen),seen;assert not errs,errs;assert p.evaluate("indexedDB.databases()").pop()['name']=='bds-private-tracker'
 b.close()
s.shutdown()
for name,heading in [('es.pdf','FACTURA'),('en.pdf','INVOICE')]:
  data=' '.join(pg.get_text() for pg in fitz.open(out/name));assert heading in data and '64.92' in data and 'Paola Núñez' in data
doc=Document(out/'es.docx');flat=' '.join([p.text for p in doc.paragraphs]+[c.text for t in doc.tables for r in t.rows for c in r.cells]);assert 'FACTURA' in flat and '64.92' in flat
es=load_workbook(out/'es.xlsx',data_only=True).active;p=load_workbook(out/'r82-cleaning.xlsx',data_only=True).active;assert es['G14'].value==64.92 and p['G18'].value==64.92
r={'base':os.environ.get('BDS_TEST_EXACT_MAIN','099965358b0ce80c3d53657fb091a5e9c20b03e6'),'scope':'P81 and P82 only, synthetic localhost with emitted CSP','sameOrigin':True,'legacy140HtmlByteIdentical':True,'oldWorkspaceIdVisibleFromBothUI':True,'oneIndexedDB':True,'oldFilesVerified':len(old),'oldFilesChanged':changes,'oldAssetCopiesUnchanged':True,'p82DownloadsByteIdentical':16,'p82FiltersBackAndTemplateStarter':True,'checkedWidths':[320,360,390,430,1440],'IndependentUILanguagesBothWays':True,'r81USD':[59.97,4.95,64.92],'p82WorkbookCachedTotal':64.92,'offlineExportRequests':0,'offlineLetterA4LetterPrintDimensions':dimensions,'V4ShapeUnchanged':True,'heldNoindexWithoutHreflang':True}
(out/'results.json').write_text(json.dumps(r,indent=2));print(json.dumps(r,indent=2));print(out)

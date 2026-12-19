from pathlib import Path
import functools,http.server,threading,tempfile,json,os,re,hashlib
import fitz
from docx import Document
from openpyxl import load_workbook
from playwright.sync_api import sync_playwright,expect
root=Path(__file__).resolve().parents[3];q=Path(tempfile.mkdtemp(prefix='bds-p81-qa-'))
class Quiet(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
 def translate_path(self,path):
  return super().translate_path(path.replace('/src/preview/core/','/src/core/'))
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(root)));threading.Thread(target=server.serve_forever,daemon=True).start();base=f'http://127.0.0.1:{server.server_port}'
read="""async()=>{const w=await import('/src/preview/document-store.mjs'),t=await import('/src/preview/tracker-store.mjs');return [await w.listDocuments(),await t.allInvoices()]}"""
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv('BDS_CHROMIUM_EXECUTABLE','/tmp/chromium'),headless=True,args=['--no-sandbox','--disable-dev-shm-usage']);c=b.new_context(accept_downloads=True,viewport={'width':390,'height':850});p=c.new_page();requests=[];errors=[];p.on('request',lambda r:requests.append(r.url));p.on('pageerror',lambda e:errors.append(str(e)));p.goto(base+'/prototypes/p81/')
 expect(p.locator('h1')).to_have_text('Generador de facturas');p.locator('#sample').click();expect(p.locator('[data-name="Subtotal"]')).to_have_text('$59.97');expect(p.locator('[data-name="Tax (additional)"]')).to_have_text('$4.95');expect(p.locator('[data-name="Total"]')).to_have_text('$64.92')
 assert p.evaluate(read)==[[],[]];p.locator('#save').evaluate('x=>{x.click();x.click()}');expect(p.locator('#notice')).to_have_text('Guardada.');before=p.evaluate(read);rows,ledger=before;assert len(rows)==1 and len(ledger)==0;old=rows[0];id=old['id'];note='¿Revisión? Línea de atención. ¡Sí, bilingüe! Ñúñez.';p.locator('#notes').fill(note);p.locator('#ui').select_option('en-US');expect(p.locator('h1')).to_have_text('Invoice generator');expect(p.locator('#notes')).to_have_value(note);expect(p.locator('#output')).to_have_value('es-US');assert p.evaluate(read)==before;assert p.url.endswith('/prototypes/p81/')
 p.locator('#notes').focus();p.locator('#ui').evaluate("i=>{i.value='es-US';i.dispatchEvent(new Event('change'))}");assert p.locator('#notes').evaluate('e=>e===document.activeElement');p.locator('#ui').select_option('en-US')
 for w in [360,390,430]:
  p.set_viewport_size({'width':w,'height':850});assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
 requests.clear();c.set_offline(True)
 for k in ['pdf','docx','xlsx']:
  with p.expect_download() as d:p.locator('#'+k).click()
  d.value.save_as(q/('es.'+k));assert d.value.suggested_filename.startswith('Factura.')
 p.locator('#paper').select_option('a4')
 with p.expect_download() as d:p.locator('#pdf').click()
 d.value.save_as(q/'es-a4.pdf')
 p.pdf(path=q/'es-print-a4.pdf',prefer_css_page_size=True)
 p.locator('#ui').select_option('es-US');p.locator('#output').select_option('en-US');expect(p.locator('#printed h2')).to_have_text('INVOICE F-ES-081')
 with p.expect_download() as d:p.locator('#pdf').click()
 d.value.save_as(q/'en-a4.pdf')
 assert not any(u.startswith('http') for u in requests),requests;assert not errors,errors
 c.set_offline(False);p.locator('#output').select_option('es-US');p.locator('#save').click();expect(p.locator('#notice')).to_have_text('Guardada.');v=p.evaluate(read);assert v[1]==[];now=v[0][0];assert (now['id'],now['rootId'],now['revision'])==(id,old['rootId'],1);assert now['history'][0]['document']['notes']==old['document']['notes'];assert 'exportLocale' not in now['document']
 p.reload();p.locator('#records').select_option(id);p.locator('#open').click();expect(p.locator('#notice')).to_have_text('Abierta.');expect(p.locator('#notes')).to_have_value(note);expect(p.locator('#output')).to_have_value('es-US')
 v4=p.evaluate("""async()=>{const m=await import('/src/preview/document-store.mjs');await m.saveWorkspaceTheme('dark');return await m.exportDocumentBackup('2026-12-19')}""");assert json.loads(v4)['schemaVersion']==4
 c2=b.new_context();r=c2.new_page();r.goto(base+'/prototypes/p81/?lang=en-US');ids=r.evaluate("""async raw=>{const m=await import('/src/preview/document-store.mjs');const a=await m.previewDocumentImport(raw,'2026-12-19');await m.importDocumentBackup(a,'2026-12-19');return (await m.listDocuments()).map(x=>x.id)}""",v4);assert ids==[id]
 r.reload();r.locator('#records').select_option(id);r.locator('#open').click();expect(r.locator('#notice')).to_have_text('Opened.');expect(r.locator('#output')).to_have_value('en-US');expect(r.locator('#notes')).to_have_value(note);assert r.evaluate(read)==v
 b.close()
server.shutdown()
for n,size in [('es.pdf',(612,792)),('es-a4.pdf',(595,842)),('es-print-a4.pdf',None),('en-a4.pdf',(595,842))]:
 doc=fitz.open(q/n);tt=' '.join(' '.join(page.get_text().split()) for page in doc);assert all(s in tt for s in ['Paola Núñez','¡Sí, bilingüe!','64.92','59.97','4.95']),tt
 if size:assert tuple(doc[0].rect[2:])==size
 if n.startswith('es'):assert all(s in tt for s in ['FACTURA','19 de diciembre de 2026']),tt
 else:assert 'INVOICE' in tt
d=Document(q/'es.docx');t=' '.join([x.text for x in d.paragraphs]+[a.text for tb in d.tables for row in tb.rows for a in row.cells]);assert all(s in t for s in ('FACTURA','Fecha de emisión','19 de diciembre de 2026','Paola Núñez',note,'59.97','4.95','64.92')),t
w=load_workbook(q/'es.xlsx',data_only=False).active;vv=load_workbook(q/'es.xlsx',data_only=True).active
assert w.title=='Factura editable' and w['B8'].value==3 and w['C8'].value==19.99 and w['D8'].value==8.25 and w['G14'].data_type=='f' and vv['G14'].value==64.92;assert 'Factura editable' in w.print_area and w['B4'].value=='19 de diciembre de 2026'
report={'base':'5bd29c2086840c6545c7979b45ec3c3755d5ab26','fixtureUSD':[59.97,4.95,64.92],'independentOutputLanguage':True,'localeTogglePreservesFocusedInputAndUnsavedText':True,'switchDidNotWriteOrNavigate':True,'sameIdRootAndStoreHistory':True,'v4RestoredInFreshBrowserProfile':True,'rapidDoubleSaveProducedOneDraft':True,'sameDeviceFilePreferencePreserved':True,'freshDeviceUsesExplicitPreferenceAgain':True,'financialLedgerWrites':0,'offlineHTTPRequests':0,'widthsNoOverflow':[360,390,430],'formats':{x.name:x.stat().st_size for x in q.iterdir() if x.is_file()},'xlsxFormulaWithCache':True,'nativeOfficeAppRecalculationTested':False}
(q/'results.json').write_text(json.dumps(report,indent=2));print(json.dumps(report,indent=2));print(q)

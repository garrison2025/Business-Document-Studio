import os,json,functools,http.server,threading,tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
from docx import Document
from openpyxl import load_workbook
import fitz
source=Path(__file__).resolve().parents[3]; staged=os.environ.get('BDS_TEST_STAGE');root=Path(staged) if staged else source;out=Path(tempfile.mkdtemp(prefix='bds-p83-results-'))
class Quiet(http.server.SimpleHTTPRequestHandler):
 def end_headers(self):
  if staged:
   headers=(root/'_headers').read_text().splitlines()
   for name in ('Content-Security-Policy','X-Robots-Tag'):
    value=next(row.split(': ',1)[1] for row in headers if row.strip().startswith(name+': '))
    self.send_header(name,value)
  super().end_headers()
 def log_message(self,*a):return None
 def translate_path(self,path): return super().translate_path(path.replace('/src/preview/','/workspace/').replace('/workspace/receipt-generator/library.mjs','/workspace/p83/library.mjs') if staged else path.replace('/src/preview/core/','/src/core/'))
srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(root)));threading.Thread(target=srv.serve_forever,daemon=True).start();origin=f'http://127.0.0.1:{srv.server_port}';url=origin+('/workspace/receipt-generator/?lang=es-US' if staged else '/prototypes/p83/')
read="""async()=>{const m=await import('/src/preview/tracker-store.mjs'),d=await import('/src/preview/document-store.mjs');return [await m.allInvoices(),await d.exportDocumentBackup('2026-12-19'),(await d.previousWorkspaceBackup())??null]}"""
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv('BDS_CHROMIUM_EXECUTABLE','/tmp/chromium'),headless=True,args=['--no-sandbox','--disable-dev-shm-usage']);c=b.new_context(accept_downloads=True,viewport={'width':390,'height':870});p=c.new_page();p.set_default_timeout(8000);p.goto(url)
 if staged:
  first=c.new_page();first.goto(origin+'/es/generador-de-recibos/')
  expect(first.locator('h1')).to_have_text('Generador de recibos de pago')
  assert first.locator('meta[name=robots]').get_attribute('content')=='noindex,nofollow'
  assert first.locator('a[download]').count()==4
  assert not first.locator('script,input,iframe,[style]').count()
  assert not any(x['name']=='bds-private-tracker' for x in first.evaluate('indexedDB.databases()'))
  first.get_by_role('link',name='Abrir el editor de recibos').click()
  expect(first.locator('h1')).to_have_text('Generador de recibos de pago')
  assert first.url==url and first.locator('style,[style]').count()==0
  assert first.evaluate('document.body.dataset.p83Variant')=='es-US'
  first.close()
 ledger=p.evaluate("""async()=>{const day='2026-12-19',s=await import('/src/preview/tracker-store.mjs'),d=await import('/src/preview/document-store.mjs');await d.saveWorkspaceTheme('dark');const inv=await s.saveIssued({kind:'invoice',confirmed:true,number:'P83-EXISTING-LEDGER',business:'Synthetic payer',customer:'Synthetic recipient',currency:'USD',total:'200.00',issueDate:day,dueDate:day},day);await s.recordEvent(inv.id,inv.revision,{kind:'payment',date:day,amount:'125.00',method:'Card',reference:'REF-R83-TRAINING',confirmed:true},day);return await s.allInvoices();}""")
 before=p.evaluate(read);assert before[0]==ledger and len(ledger[0]['events'])==1 and ledger[0]['events'][0]['amount']=='125.00';assert json.loads(before[1])['schemaVersion']==4
 p.locator('#sample').click();assert p.locator('#pdf').is_disabled();expect(p.locator('#fiction')).to_contain_text('no hubo un pago real');p.locator('#confirm').check();expect(p.locator('.total')).to_have_text('Importe recibido: $125.00')
 p.locator('#notes').focus();p.locator('#ui').evaluate("e=>{e.value='en-US';e.dispatchEvent(new Event('change'));}");assert p.locator('#notes').evaluate('e=>e===document.activeElement');assert p.locator('#confirm').is_checked();expect(p.locator('#rendered h2')).to_have_text('RECIBO DE PAGO')
 p.locator('#ui').select_option('es-US')
 t=c.new_page();t.goto(url);t.locator('#sample').click();t.locator('#confirm').check();p.locator('#save').evaluate('x=>{x.click();x.click()}');t.locator('#save').click();expect(p.locator('#status')).to_contain_text('no se añadió ningún pago');expect(t.locator('#status')).to_contain_text('no se añadió ningún pago')
 state="async()=>await (await import('/workspace/p83/library.mjs')).list()" if staged else "async()=>await (await import('./library.mjs')).list()";records=p.evaluate(state);assert len(records)==1 and len(records[0]['revisions'])==1;rid=records[0]['id'];assert p.evaluate(read)==before
 p.reload();p.locator('#docs').select_option(rid);p.locator('#open').click();expect(p.locator('#status')).to_contain_text('abierto');expect(p.locator('#reference')).to_have_value('REF-R83-TRAINING');assert p.locator('#confirm').is_checked()
 for size in [360,390,430]:p.set_viewport_size({'width':size,'height':870});assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
 requests=[];p.on('request',lambda r:requests.append(r.url));c.set_offline(True)
 def dl(key,name):
  with p.expect_download(timeout=8500) as d:p.locator('#'+key).click()
  d.value.save_as(out/name);return out/name
 for k in ['pdf','docx','xlsx']:dl(k,'es.'+k)
 p.locator('#paper').select_option('a4');dl('pdf','es-a4.pdf');p.emulate_media(media='print');p.pdf(path=out/'es-print-a4.pdf',prefer_css_page_size=True);p.emulate_media(media='screen');p.locator('#file').select_option('en-US');expect(p.locator('#rendered h2')).to_have_text('PAYMENT RECEIPT');dl('pdf','en-a4.pdf')
 dimensions=[]
 p.evaluate("()=>{window.p83PrintCalls=0;window.print=()=>{window.p83PrintCalls++}}")
 for i,paper in enumerate(['letter','a4','letter']):
  p.locator('#paper').select_option(paper)
  p.locator('#print').press('Enter')
  path=out/('offline-print-'+str(i)+'.pdf')
  if staged:
   assert p.evaluate("""()=>{
    const paper=document.querySelector('#paper').value,named=document.documentElement.dataset.v15Paper;
    return [...document.querySelectorAll('link[media=print]')].some(x=>x.href.endsWith('/'+(named?'paper':paper)+'.css')&&!!x.sheet)&&(!named||named===paper);
   }""")
   p.evaluate("()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))")
  p.emulate_media(media='print')
  p.evaluate("()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))")
  p.pdf(path=path,prefer_css_page_size=True)
  p.emulate_media(media='screen')
  with fitz.open(path) as rendered:
   dimensions.append((round(rendered[0].rect.width),round(rendered[0].rect.height)))
   assert '$125.00' in rendered[0].get_text()
 assert p.evaluate('window.p83PrintCalls')==3,p.evaluate('window.p83PrintCalls')
 assert all(abs(w-e[0])<=2 and abs(h-e[1])<=2 for (w,h),e in zip(dimensions,[(612,792),(595,842),(612,792)])),dimensions
 assert not any(x.startswith('http') for x in requests),requests;c.set_offline(False);assert p.evaluate(read)==before
 p.locator('#file').select_option('es-US');t.reload();t.locator('#docs').select_option(rid);t.locator('#open').click();expect(t.locator('#status')).to_contain_text('abierto');
 p.locator('#notes').fill('Revisión posterior.');assert p.locator('#save').is_disabled();p.locator('#confirm').check();p.locator('#save').click();expect(p.locator('#status')).to_contain_text('Guardado');t.locator('#notes').fill('Borrador tardío.');t.locator('#confirm').check();t.locator('#save').click();expect(t.locator('#status')).to_contain_text('Otra pestaña');expect(t.locator('#notes')).to_have_value('Borrador tardío.')
 post=p.evaluate(state);assert len(post)==1 and post[0]['id']==rid and len(post[0]['revisions'])==2 and post[0]['revisions'][0]['doc']['notes']=='¿Revisión? ¡Sí! Atención bilingüe.';assert p.evaluate(read)==before
 path=dl('backup','receipt-backup.json');raw=path.read_bytes()
 c2=b.new_context();u=c2.new_page();u.goto(url);expect(u.locator('#backupFile')).to_be_visible()
 normal=os.getenv('BDS_NORMAL_BUILD')=='1'
 if normal:assert u.evaluate('indexedDB.databases()')==[]
 def upload(page,data):page.locator('#backupFile').set_input_files({'name':'sample.json','mimeType':'application/json','buffer':data})
 upload(u,raw);expect(u.locator('#status')).to_contain_text('No se ha importado nada');assert u.evaluate(state)==[]
 if normal:assert u.evaluate('indexedDB.databases()')==[]
 u.locator('#apply').click();expect(u.locator('#status')).to_contain_text('Importación terminada');assert u.evaluate(state)==post
 if normal:assert u.evaluate('indexedDB.databases()')==[{'name':'bds-standalone-receipts-v1','version':1}]
 upload(u,raw);u.locator('#apply').click();expect(u.locator('#status')).to_contain_text('Importación terminada');assert u.evaluate(state)==post
 bad=json.loads(raw);bad['records'][0]['revisions'][0]['doc']['attachments']=[];upload(u,json.dumps(bad).encode());expect(u.locator('#status')).to_contain_text('No se importó nada');assert u.evaluate(state)==post
 upload(u,before[1].encode());expect(u.locator('#status')).to_contain_text('No se importó nada');assert u.evaluate(state)==post
 upload(u,b' '*(12*1024*1024+1));expect(u.locator('#status')).to_contain_text('límite');assert u.evaluate(state)==post
 assert p.evaluate(read)==before;b.close()
srv.shutdown()
for n in ['es.pdf','es-a4.pdf','es-print-a4.pdf','en-a4.pdf']:
 f=fitz.open(out/n);t=' '.join(' '.join(x.get_text().split()) for x in f);assert all(v in t for v in ['Paola Núñez','REF-R83-TRAINING','$125.00','¡Sí!']),t
 assert 'RECIBO DE PAGO' in t and '19 de diciembre de 2026' in t if n.startswith('es') else 'PAYMENT RECEIPT' in t
 if n=='es.pdf':assert f[0].rect.width==612 and f[0].rect.height==792
 if n in ('es-a4.pdf','es-print-a4.pdf'):assert abs(f[0].rect.width-595)<=2 and abs(f[0].rect.height-842)<=2
f=Document(out/'es.docx');txt=' '.join(p.text for p in f.paragraphs);assert all(x in txt for x in ['RECIBO DE PAGO','Importe recibido: $125.00','19 de diciembre de 2026','Tarjeta','REF-R83-TRAINING','Paola Núñez'])
w=load_workbook(out/'es.xlsx',data_only=True).active;vals={r[0].value:r[1].value for r in w if r[0].value};assert w.title=='Recibo de pago' and vals['Importe recibido']==125 and vals['Referencia del pago']=='REF-R83-TRAINING' and vals['Fecha de pago']=='19 de diciembre de 2026'
r={'base':os.environ.get('BDS_TEST_EXACT_MAIN','099965358b0ce80c3d53657fb091a5e9c20b03e6'),'actualProtectedRoute':url if staged else None,'fictionalR83USD':125.00,'paymentDate':'2026-12-19','ledgerExistingAmountUnchanged':'125.00','ledgerExistingEventCountBeforeAndAfter':[1,1],'V4BytesUnchanged':True,'cleanOriginCreatesOnlyReceiptArchiveAfterExplicitRestore':normal,'restoreRequiresExplicitSeparateConfirmation':True,'sameReceiptIdAcrossTabs':True,'rapidAndCrossTabSaveIdempotent':True,'revisionHistoryImmutableAcrossReopen':True,'staleTabKeptEditor':True,'separateBackupDuplicateAndUnknownAttachmentReadback':True,'offlineHTTP':0,'offlineLetterA4LetterPrintDimensions':dimensions,'mobile':[360,390,430],'uiTogglePreservedFocusAndConfirmation':True,'bothFileLanguages':True,'realDownloadsAndChromiumPrint':True,'nativeMSOfficeVerified':False}
(out/'results.json').write_text(json.dumps(r,indent=2));print(json.dumps(r,indent=2));print(out)

import hashlib,json,threading,functools,http.server,tempfile,os
from pathlib import Path
import fitz
from docx import Document
from openpyxl import load_workbook
from playwright.sync_api import sync_playwright,expect
source=Path(__file__).resolve().parents[3]; staged=os.environ.get('BDS_TEST_STAGE');root=Path(staged) if staged else source;q=Path(tempfile.mkdtemp(prefix='bds-p83-linked-proof-'))
class Quiet(http.server.SimpleHTTPRequestHandler):
 def end_headers(self):
  if staged:
   headers=(root/'_headers').read_text().splitlines()
   for name in ('Content-Security-Policy','X-Robots-Tag'):
    value=next(row.split(': ',1)[1] for row in headers if row.strip().startswith(name+': '))
    self.send_header(name,value)
  super().end_headers()
 def log_message(self,*a):pass
 def translate_path(self,path):return super().translate_path(path.replace('/src/preview/','/workspace/').replace('/workspace/receipt-generator/library.mjs','/workspace/p83/library.mjs') if staged else path.replace('/src/preview/core/','/src/core/'))
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(root)));threading.Thread(target=server.serve_forever,daemon=True).start();origin=f'http://127.0.0.1:{server.server_port}';url=origin+('/workspace/receipt-generator/?lang=es-US' if staged else '/prototypes/p83/')
refs=('FICT-125-ORIGINAL','FICT-REFUND','FICT-STALE','FICT-VOID-CHANGE','FICT-MISSING','FICT-SAME-REV','FICT-INVOICE-MISSING')
seed="""async refs=>{const day='2026-12-19',m=await import('/src/preview/tracker-store.mjs'),d=await import('/src/preview/document-store.mjs');await d.saveWorkspaceTheme('dark');const ids={};for(const [n,ref] of refs.entries()){const record=await m.saveIssued({kind:'invoice',confirmed:true,number:'P83-LINK-'+String(n+1),business:'Edición y Diseño, LLC',customer:'Paola Núñez',currency:'USD',total:'250.00',issueDate:day,dueDate:day},day);const withPayment=await m.recordEvent(record.id,record.revision,{kind:'payment',date:day,amount:'125.00',method:'Tarjeta de crédito',reference:ref,confirmed:true},day);ids[ref]=[record.id,(await m.allInvoices()).find(x=>x.id===record.id).events[0].id];}return ids;}"""
ledger="""async()=>{const m=await import('/src/preview/tracker-store.mjs'),d=await import('/src/preview/document-store.mjs');return [await m.allInvoices(),await d.exportDocumentBackup('2026-12-19'),(await d.previousWorkspaceBackup())??null]}"""
alter="""async ([id,mode])=>{const request=indexedDB.open('bds-private-tracker');const db=await new Promise((y,n)=>{request.onsuccess=()=>y(request.result);request.onerror=()=>n(request.error)});try{return await new Promise((y,n)=>{const t=db.transaction(['invoices'],'readwrite'),s=t.objectStore('invoices'),r=s.get(id);r.onsuccess=()=>{const old=r.result;if(mode==='void'){old.status='void';old.events=[];old.revision=1;old.voidInfo={date:'2026-12-19',by:'Synthetic QA',reason:'Void fixture'};s.put(old);}if(mode==='missingEvent'){old.events=[];old.revision=0;s.put(old);}if(mode==='invoiceMissing'){s.delete(old.id)}if(mode==='changedKeepingRevision'){old.events[0].reference='NEW SYNTHETIC REF';s.put(old);}};t.oncomplete=y;t.onabort=()=>n(t.error);});}finally{db.close()}}"""
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv('BDS_CHROMIUM_EXECUTABLE','/tmp/chromium'),headless=True,args=['--no-sandbox','--disable-dev-shm-usage']);c=b.new_context(accept_downloads=True,viewport={'width':320,'height':830});c.add_init_script("""window.writes=[];window.preferences=[];for(const op of ['add','put','delete','clear']){const n=IDBObjectStore.prototype[op];IDBObjectStore.prototype[op]=function(...args){writes.push(this.name+':'+op);return n.apply(this,args);}}const save=Storage.prototype.setItem;Storage.prototype.setItem=function(...a){preferences.push(a[0]);return save.apply(this,a);};""")
 p=c.new_page();p.set_default_timeout(8500);p.goto(url)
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
 p.locator('#loadPayments').click();expect(p.locator('#linkStatus')).to_contain_text('No hay un registro');assert not any(x['name']=='bds-private-tracker' for x in p.evaluate('indexedDB.databases()'))
 ids=p.evaluate(seed,list(refs));before=p.evaluate(ledger);assert len(before[0])==7 and json.loads(before[1])['schemaVersion']==4
 p.evaluate('writes.length=0');p.locator('#loadPayments').click();expect(p.locator('#linkStatus')).to_contain_text('Elige una factura')
 def select(ref):
  invoice,payment=ids[ref];p.locator('#linkInvoice').select_option(invoice);p.locator('#linkPayment').select_option(payment);p.locator('#selectPayment').click();expect(p.locator('#linkStatus')).to_contain_text('Origen comprobado')
 def dl(id,name):
  with p.expect_download() as d:p.locator('#'+id).click()
  d.value.save_as(q/name)
 select(refs[0]);expect(p.locator('#linkedPreview .total')).to_have_text('Importe recibido: $125.00');expect(p.locator('#linkedPreview')).to_contain_text('19 de diciembre de 2026');expect(p.locator('#linkedPreview')).to_contain_text(refs[0]);expect(p.locator('#linkedPreview')).to_contain_text('Tarjeta de crédito')
 p.locator('#saveLink').evaluate('x=>{x.click();x.click()}');expect(p.locator('#linkStatus')).to_contain_text('Acceso guardado');p.locator('#saveLink').click();expect(p.locator('#linkStatus')).to_contain_text('Acceso guardado');assert p.evaluate('preferences')==['bds:p83-linked-bookmarks:1'];assert p.locator('#linkedSaved option').count()==2
 for width in [320,360,390,430,1440]:p.set_viewport_size({'width':width,'height':850});assert p.evaluate('document.documentElement.scrollWidth<=innerWidth'),p.evaluate('Array.from(document.querySelectorAll("body *")).filter(e=>e.getBoundingClientRect().right>innerWidth||e.scrollWidth>e.clientWidth+5).slice(0,20).map(e=>[e.tagName,e.id,e.getBoundingClientRect().right,e.clientWidth,e.scrollWidth])')
 storage=p.evaluate("localStorage.getItem('bds:p83-linked-bookmarks:1')");assert 'Paola' not in storage and '125' not in storage and json.loads(storage)[0]['invoiceId']==ids[refs[0]][0]
 p.reload();p.locator('#linkedSaved').select_option(json.dumps(ids[refs[0]],separators=(',',':')));p.locator('#openLink').click();expect(p.locator('#linkStatus')).to_contain_text('Origen comprobado');assert p.locator('#file').input_value()=='es-US'
 # Read existing event via the readonly transaction with offline networking.
 requests=[];p.on('request',lambda r:requests.append(r.url));c.set_offline(True)
 for field,kind in [('PDF','pdf'),('DOCX','docx'),('XLSX','xlsx')]:dl('link'+field,'linked-es.'+kind)
 dl('linkPDF','linked-es-second.pdf');assert (q/'linked-es.pdf').read_bytes()==(q/'linked-es-second.pdf').read_bytes()
 p.locator('#ui').select_option('en-US');expect(p.locator('#linkedPreview h2')).to_have_text('RECIBO DE PAGO');p.locator('#ui').select_option('es-US')
 # Headless Chrome's test adapter captures the live print target at the
 # moment the checked real handler invokes window.print.
 p.evaluate("()=>{window.print=()=>{window.checkedPrint=document.body.dataset.printView;window.printedContent=document.querySelector('#linkedPreview').innerText;}}")
 p.locator('#linkPrint').press('Enter');p.wait_for_function("()=>window.checkedPrint==='linked'")
 assert '$125.00' in p.evaluate('window.printedContent');p.evaluate("document.body.dataset.printView='linked'");p.pdf(path=q/'linked-print-es.pdf',prefer_css_page_size=True);p.evaluate("delete document.body.dataset.printView")
 assert not requests,requests;c.set_offline(False);assert p.evaluate(ledger)==before and p.evaluate('writes')==[]
 t=c.new_page();t.goto(url)
 p.locator('#loadPayments').click();expect(p.locator('#linkStatus')).to_contain_text('Elige una factura')
 outcomes={}
 for ref,change,expected in [(refs[1],'refund','reembolso'),(refs[2],'credit','Cambió el origen'),(refs[3],'void','ya no está activa'),(refs[4],'missingEvent','Falta la factura'),(refs[5],'changedKeepingRevision','Cambió el origen'),(refs[6],'invoiceMissing','Falta la factura')]:
  select(ref);id,ev=ids[ref]
  if change in ('refund','credit'):
   t.evaluate("""async ([id,ev,kind])=>{const m=await import('/src/preview/tracker-store.mjs'),x=(await m.allInvoices()).find(r=>r.id===id);await m.recordEvent(id,x.revision,{kind,amount:'15.00',date:'2026-12-19',reference:'SYNTHETIC-ADJUSTMENT',reason:'Synthetic second tab',reversesId:kind==='refund'?ev:'',confirmed:true},'2026-12-19');}""",[id,ev,change])
  else:t.evaluate(alter,[id,change])
  now=t.evaluate(ledger);p.locator('#linkPDF').click();expect(p.locator('#linkStatus')).to_contain_text(expected);expect(p.locator('#linkedPreview')).to_be_hidden();assert p.locator('#saveLink').is_disabled();assert p.evaluate(ledger)==now and p.evaluate('writes')==[];outcomes[change]='refused before file, shortcut, or write';
 # A legitimately invalidated saved shortcut is also fail-closed on reload.
 id,ev=ids[refs[0]]
 t.evaluate("""async ([id,ev])=>{const m=await import('/src/preview/tracker-store.mjs'),x=(await m.allInvoices()).find(r=>r.id===id);await m.recordEvent(id,x.revision,{kind:'refund',amount:'125.00',date:'2026-12-19',reversesId:ev,reference:'FULL-REFUND-QA',confirmed:true},'2026-12-19');}""",[id,ev])
 now=t.evaluate(ledger);p.locator('#linkedSaved').select_option(json.dumps(ids[refs[0]],separators=(',',':')));p.locator('#openLink').click();expect(p.locator('#linkStatus')).to_contain_text('reembolso');assert p.evaluate(ledger)==now and p.evaluate('writes')==[]
 b.close()
server.shutdown()
for n in ['linked-es.pdf','linked-print-es.pdf']:
 text=' '.join(pg.get_text() for pg in fitz.open(q/n));assert '$125.00' in text and 'FICT-125-ORIGINAL' in text and 'P83-LINK-1' in text and '19 de diciembre de 2026' in text,(n,text)
w=Document(q/'linked-es.docx');t=' '.join(p.text for p in w.paragraphs);assert '$125.00' in t and 'FICT-125-ORIGINAL' in t and 'P83-LINK-1' in t
x=load_workbook(q/'linked-es.xlsx',data_only=True).active;v={r[0].value:r[1].value for r in x if r[0].value};assert v['Importe recibido']==125 and v['Factura relacionada']=='P83-LINK-1' and v['Referencia del pago']=='FICT-125-ORIGINAL'
result={'base':os.environ.get('BDS_TEST_EXACT_MAIN','099965358b0ce80c3d53657fb091a5e9c20b03e6'),'actualProtectedRoute':url if staged else None,'syntheticAmount':'125.00 USD','sourceDate':'2026-12-19','sourceRef':'FICT-125-ORIGINAL','existingLedgerRecordIdsEventsAndV4ByteUnchangedDuringReadSaveReopenPrintExport':True,'readOnlyIDBProbe':True,'noTrackerCreatedOnEmptyOrigin':True,'preferenceDoubleSaveWrites':1,'reopenedSameInvoicePayment':True,'firstOfflineRequests':0,'realFormats':['pdf','docx','xlsx','Chromium print PDF'],'realConfirmedPartialAndFullRefundBlocked':True,'invalidatedStates':outcomes,'archiveV4SchemaUnchanged':True,'noNativeOfficeClaim':True}
(q/'results.json').write_text(json.dumps(result,indent=2));print(json.dumps(result,indent=2));print(q)

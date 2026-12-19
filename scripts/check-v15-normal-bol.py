from pathlib import Path
import functools,http.server,threading,tempfile,os,sys,re,json,hashlib
from playwright.sync_api import sync_playwright,expect
from openpyxl import load_workbook
from docx import Document
import fitz
base,site=map(Path,sys.argv[1:]); out=Path(tempfile.mkdtemp(prefix='bds-p84-review-qa-'))
a={p.relative_to(base):hashlib.sha256(p.read_bytes()).digest() for p in base.rglob('*') if p.is_file()}
full=os.environ.get('BDS_TEST_FULL')=='1'
expected={'workspace/studio.mjs','workspace/settlements.mjs'} if full else set()
delta={str(p) for p,h in a.items() if not (site/p).is_file() or hashlib.sha256((site/p).read_bytes()).digest()!=h}
assert delta==expected,delta
if full:
 for f in expected:
  copy=site/f.replace('.mjs','-original.mjs')
  assert hashlib.sha256(copy.read_bytes()).digest()==a[Path(f)]
newhtml=sorted(str(f.relative_to(site)) for f in site.rglob('*.html') if f.relative_to(site) not in a)
extras=['bill-of-lading-generator/index.html','workspace/bill-of-lading-generator/index.html']
if full:extras.extend(['es/generador-de-facturas/index.html','es/generador-de-recibos/index.html','es/plantillas-de-facturas/index.html'])
assert newhtml==sorted(extras),newhtml
assert (site/'work'/'fake.html').exists() is False
csp=re.search('Content-Security-Policy: (.*)',(site/'_headers').read_text())[1]
class Handler(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
 def end_headers(self):
  self.send_header('Content-Security-Policy',csp);self.send_header('X-Robots-Tag','noindex, nofollow');super().end_headers()
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Handler,directory=str(site)));threading.Thread(target=server.serve_forever,daemon=True).start();origin=f'http://127.0.0.1:{server.server_port}';uri=origin+'/workspace/bill-of-lading-generator/'
state="""async()=>{const d=await import('/workspace/document-store.mjs'),b=await import('./store.mjs');return [await d.exportDocumentBackup('2026-12-19'),(await d.previousWorkspaceBackup())??null,await b.backup()]}"""
saveSynthetics="""async info=>{const m=await import('./model.mjs'),lib=await import('./store.mjs');return lib.save({...m.example(),reference:info});}"""
mkInput="""async (id)=>{const m=await import('./model.mjs'),l=await import('./store.mjs');const d=m.example();d.reference='FOR-IMPORT-ONLY';return l.encode([{id,revisions:[d]}]);}"""
fixture="8defe820-fdaf-4d40-9b7c-f2be8694b83b";extra="8defe820-fdaf-4d40-9b7c-f2be8694b83c"
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv('BDS_CHROMIUM_EXECUTABLE','/tmp/chromium'),headless=True,args=['--no-sandbox','--disable-dev-shm-usage']);c=b.new_context(accept_downloads=True,viewport={'width':320,'height':830});c.add_init_script("""window.writes=[];for(const op of ['add','put','delete','clear']){const native=IDBObjectStore.prototype[op];IDBObjectStore.prototype[op]=function(...a){writes.push(this.name+':'+op);return native.apply(this,a);};}""")
 cold=b.new_context(viewport={'width':390,'height':830})
 cold.add_init_script("""window.writes=[];for(const op of ['add','put','delete','clear']){const native=IDBObjectStore.prototype[op];IDBObjectStore.prototype[op]=function(...a){writes.push(this.name+':'+op);return native.apply(this,a);};}""")
 first=cold.new_page();first.goto(uri)
 raw0=first.evaluate(mkInput,fixture)
 assert first.evaluate('indexedDB.databases()')==[]
 first.locator('#importBackup').set_input_files({'name':'fresh-synthetic.json','mimeType':'application/json','buffer':raw0.encode()})
 expect(first.locator('#backupReview')).to_be_visible()
 assert first.evaluate('indexedDB.databases()')==[] and first.evaluate('writes')==[]
 first.locator('#cancelBackupImport').click()
 assert first.evaluate('indexedDB.databases()')==[] and first.evaluate('writes')==[]
 first.locator('#importBackup').set_input_files({'name':'fresh-synthetic.json','mimeType':'application/json','buffer':raw0.encode()})
 expect(first.locator('#backupReview')).to_be_visible()
 first.locator('#confirmBackupImport').click()
 expect(first.locator('#storageStatus')).to_contain_text('Restored 1')
 assert first.evaluate('indexedDB.databases()')==[{'name':'bds-transport-bol-v1','version':1}]
 assert first.evaluate('writes')==['bolDrafts:add']
 cold.close()
 p=c.new_page();seen=[];p.on('request',lambda r:seen.append(r.url));errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
 p.goto(origin+'/bill-of-lading-generator/');assert p.locator('script,input,style,[style]').count()==0;assert p.locator('.stationery-brand').count()==1;assert p.evaluate('indexedDB.databases()')==[];assert p.locator('meta[name=robots]').get_attribute('content')=='noindex,nofollow'
 for kind in ['pdf','docx','xlsx']:
  response=p.request.get(origin+'/bill-of-lading-generator/blank.'+kind);assert response.status==200;(out/('blank.'+kind)).write_bytes(response.body())
 p.get_by_role('link',name='Prepare a private shipment').click();assert p.url==uri and p.locator('h1').inner_text()=='Bill of Lading Generator';assert p.locator('.stationery-brand').count()==1 and p.locator('style,[style]').count()==0
 for n in [320,360,390,430,1280]:p.set_viewport_size({'width':n,'height':830});assert p.evaluate('document.documentElement.scrollWidth<=innerWidth'),p.evaluate('Array.from(document.querySelectorAll("body *")).filter(e=>e.getBoundingClientRect().right>innerWidth).slice(0,15).map(e=>[e.tagName,e.id,e.className,e.getBoundingClientRect().right])')
 p.evaluate("""async()=>{const d=await import('/workspace/document-store.mjs');const date='2026-12-19';await d.saveDocument({kind:'invoice',currency:'USD',style:'classic',business:'Synthetic QA',customer:'No real customer',number:'QA-OLD',issueDate:date,dueDate:date,discount:'0',shipping:'0',shippingRate:'0',notes:'do not replace',inclusive:false,example:false,lines:[{description:'Fixture',quantity:'3',price:'2.50',taxRate:'0'}]});await d.saveWorkspaceTheme('dark');const m=await import('/workspace/core/document-backup.mjs');const raw=m.makeDocumentBackup([],[],date,[],{library:[],quickDraft:null,settings:{theme:'dark'}}),v=await d.previewDocumentImport(raw,date);await d.importDocumentBackup(v,date);}""")
 p.evaluate(saveSynthetics,'KEEP-PREEXISTING'); before=p.evaluate(state); assert before[1] and len(json.loads(before[2])['records'])==1
 p.evaluate('writes.length=0');raw=p.evaluate(mkInput,fixture);another=p.evaluate(mkInput,extra)
 def upload(s,key='importBackup'):
  p.locator('#'+key).set_input_files({'name':'synthetic.json','mimeType':'application/json','buffer':s.encode() if isinstance(s,str) else s})
 def expect_zero(against):assert p.evaluate(state)==against and p.evaluate('writes')==[]
 # Inspection and chooser never add any record or touch the old recovery snapshot.
 p.locator('#pairedInspector summary').click();upload(before[0],'finance');upload(raw,'bol');expect(p.locator('#pairStatus')).to_contain_text('Both originals passed');expect_zero(before)
 upload(raw);expect(p.locator('#storageStatus')).to_contain_text('Review ready');expect(p.locator('#backupReviewSummary')).to_contain_text('drafts to add: 1');assert p.locator('#confirmBackupImport').evaluate('x=>x===document.activeElement');expect_zero(before)
 p.locator('#cancelBackupImport').click();expect(p.locator('#storageStatus')).to_contain_text('cancelled');assert p.locator('#importBackup').evaluate('x=>x===document.activeElement');expect_zero(before)
 upload(raw);expect(p.locator('#backupReview')).to_be_visible();bad=json.loads(raw);bad['records'][0]['revisions'][0]['cargoLines'][0]['attachments']=[];upload(json.dumps(bad));expect(p.locator('#storageStatus')).to_contain_text('Unsupported');expect(p.locator('#backupReview')).to_be_hidden();expect_zero(before)
 upload(b' '*(12*1024*1024+1));expect(p.locator('#storageStatus')).to_contain_text('12 MiB');expect_zero(before)
 upload(raw);expect(p.locator('#backupReview')).to_be_visible()
 t=c.new_page();t.goto(uri);t.evaluate(saveSynthetics,'SECOND-TAB');after=t.evaluate(state);assert after[:2]==before[:2] and len(json.loads(after[2])['records'])==2
 p.locator('#confirmBackupImport').click();expect(p.locator('#storageStatus')).to_contain_text('Nothing was restored');expect_zero(after)
 upload(raw);expect(p.locator('#backupReview')).to_be_visible();p.locator('#confirmBackupImport').evaluate('x=>{x.click();x.click()}');expect(p.locator('#storageStatus')).to_contain_text('Restored 1');written=p.evaluate(state);assert written[:2]==before[:2] and len(json.loads(written[2])['records'])==3
 assert p.evaluate('writes')==['bolDrafts:add'];p.evaluate('writes.length=0')
 assert p.evaluate("""async raw=>{const l=await import('./store.mjs');const h=await l.previewBackupImport(raw);const a=await l.confirmBackupImport(h);try{await l.confirmBackupImport(h);return false}catch{return a.added===0}}""",raw)
 assert p.evaluate("""async raw=>{const l=await import('./store.mjs');const h=await l.previewBackupImport(raw);l.cancelBackupImport(h);try{await l.confirmBackupImport(h);return false}catch{return true}}""",another)
 assert p.evaluate("""async ([a,b])=>{const l=await import('./store.mjs');const one=await l.previewBackupImport(a);const two=await l.previewBackupImport(b);try{await l.confirmBackupImport(one);return false}catch{l.cancelBackupImport(two);return true}}""",[raw,another]);expect_zero(written)
 p.get_by_role('button',name='Load fictional shipment').click();expect(p.locator('#report')).to_contain_text('Shipment weight (lb): 290 lb')
 seen.clear();c.set_offline(True)
 for typ in ['PDF','DOCX','XLSX']:
  with p.expect_download() as d:p.get_by_role('button',name=typ,exact=True).click()
  d.value.save_as(out/('r84.'+typ.lower()))
 p.evaluate("()=>{window.p84PrintCalls=0;window.print=()=>{window.p84PrintCalls++}}")
 dimensions=[]
 # P84 has no in-app paper toggle; the real Print / Save PDF command opens the
 # browser's native paper chooser. Chromium requests each native paper format.
 for i,paper in enumerate(['Letter','A4','Letter']):
  p.get_by_role('button',name='Print / Save PDF',exact=True).press('Enter')
  path=out/('offline-print-'+str(i)+'.pdf')
  p.emulate_media(media='print')
  p.pdf(path=path,format=paper,prefer_css_page_size=False)
  p.emulate_media(media='screen')
  with fitz.open(path) as rendered:
   dimensions.append((round(rendered[0].rect.width),round(rendered[0].rect.height)))
   assert '290 lb' in ' '.join(pg.get_text() for pg in rendered)
 assert p.evaluate('window.p84PrintCalls')==3,p.evaluate('window.p84PrintCalls')
 assert all(abs(w-e[0])<=2 and abs(h-e[1])<=2 for (w,h),e in zip(dimensions,[(612,792),(595,842),(612,792)])),dimensions
 assert not seen,seen;assert not errors,errors;b.close()
server.shutdown()
for name in ['r84.pdf','blank.pdf']:
 p=fitz.open(out/name);text=' '.join(f.get_text() for f in p)
 assert 'STRAIGHT BILL OF LADING' in text and p[0].rect.width==612 and p[0].rect.height==792
 if name.startswith('r84'):assert '290 lb' in text and 'carton): 7' in text
else:
 doc=Document(out/'r84.docx');txt=' '.join(x.text for x in doc.paragraphs);assert '290 lb' in txt and 'carton): 7' in txt
 wb=load_workbook(out/'r84.xlsx',data_only=True).active;values={r[0].value:r[1].value for r in wb if r[0].value};assert values['Shipment weight (lb)']==290 and values['Package count (carton)']==7
r={'base':os.environ.get('BDS_TEST_EXACT_MAIN','099965358b0ce80c3d53657fb091a5e9c20b03e6'),'oldBuildFilesByteIdentical':len(a)-len(delta),'localDispatchersOnly':sorted(delta),'additionalHTMLPaths':newhtml,'sameStationerAndOriginalCSP':True,'publicNoJSOrIDB':True,'widths':[320,360,390,430,1280],'actualIDBWriteAudit':True,'cleanOriginReviewCreatedNoDatabase':True,'initialExplicitRestoreCreatedOnlyTransportV1':True,'chooserPairInspectionCancelInvalidOversizeStaleAllZeroWrites':True,'explicitConfirmWrites':['bolDrafts:add'],'replayAndSupersededReviewRejected':True,'v4AndLegacyRecoverySnapshotByteIdentical':True,'firstOfflineDownloadHTTP':0,'nativeOfflineLetterA4LetterPrintDimensions':dimensions,'R84':{'carton':7,'lb':290,'realFormats':['pdf','docx','xlsx']}}
(out/'results.json').write_text(json.dumps(r,indent=2));print(json.dumps(r,indent=2));print(out)

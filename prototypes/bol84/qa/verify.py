import threading,http.server,functools,json,re,os
from pathlib import Path
from playwright.sync_api import sync_playwright
import fitz
from docx import Document
from openpyxl import load_workbook
from zipfile import ZipFile
q=Path(__file__).resolve().parent; repo=q.parent/'repo';files={}
class Quiet(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a): pass
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(repo)));threading.Thread(target=server.serve_forever,daemon=True).start()
url=f'http://127.0.0.1:{server.server_port}/prototypes/bol84/'
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=__import__('os').environ.get('BDS_CHROMIUM_EXECUTABLE') or None,headless=True,args=['--no-sandbox','--disable-dev-shm-usage']);ctx=b.new_context(viewport={'width':390,'height':844},accept_downloads=True);p=ctx.new_page();seen=[];errors=[];p.on('request',lambda r:seen.append(r.url));p.on('pageerror',lambda e:errors.append(str(e)));p.goto(url);p.get_by_role('button',name='Load fictional shipment').click();assert 'Shipment weight (lb): 290 lb' in p.locator('#report').inner_text()
 for width in [360,390,430,1280]:
  p.set_viewport_size({'width':width,'height':844});assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
 p.locator('#add').click();assert p.locator('#description2').evaluate('e=>e===document.activeElement');p.get_by_role('button',name='Remove line 3').click();assert p.locator('#add').evaluate('e=>e===document.activeElement')
 p.locator('#mode').select_option('detailed');p.locator('#notes').fill('Side door at pickup');p.locator('#mode').select_option('short');assert p.locator('#notes').input_value()=='Side door at pickup'
 p.locator('#basis0').select_option('line');p.locator('#weight0').fill('200');assert 'Shipment weight (lb): 290 lb' in p.locator('#report').inner_text();p.locator('#basis0').select_option('each');p.locator('#weight0').fill('50')
 p.locator('#count0').fill('-1');assert p.get_by_role('button',name='PDF',exact=True).is_disabled();p.locator('#count0').fill('4');seen.clear();ctx.set_offline(True)
 for typ in ['PDF','DOCX','XLSX']:
  with p.expect_download() as d:p.get_by_role('button',name=typ,exact=True).click()
  path=q/('r84.'+typ.lower());d.value.save_as(path);files[path.name]=path.stat().st_size
 p.get_by_text('Get an empty worksheet instead').click()
 for typ in ['PDF','DOCX','XLSX']:
  with p.expect_download() as d:p.get_by_role('button',name='Blank '+typ,exact=True).click()
  path=q/('blank.'+typ.lower());d.value.save_as(path);files[path.name]=path.stat().st_size
 assert not [s for s in seen if s.startswith('http')],seen;assert not errors,errors
 b.close();server.shutdown()
pdf=fitz.open(q/'r84.pdf');t='\n'.join(x.get_text() for x in pdf);assert all(s in t for s in ['290 lb','200 lb','90 lb','SAMPLE-84','Example Road Carrier','Fictional','Package count (carton): 7','Side door at pickup']),t;assert pdf[0].rect.width==612 and pdf[0].rect.height==792;pdf[0].get_pixmap(matrix=fitz.Matrix(1,1)).save(q/'r84-preview.png')
doc=Document(q/'r84.docx');t=' '.join([x.text for x in doc.paragraphs]+[c.text for table in doc.tables for row in table.rows for c in row.cells]);assert all(s in t for s in ['290 lb','200 lb','90 lb','SAMPLE-84','Example Road Carrier','Side door at pickup']),t
w=load_workbook(q/'r84.xlsx',data_only=False).active;v=load_workbook(q/'r84.xlsx',data_only=True).active;nums={r[0].value:r[1].row for r in w.iter_rows() if r[0].value};assert v.cell(nums['Package count (carton)'],2).value==7;assert v.cell(nums['Shipment weight (lb)'],2).value==290;assert w.cell(nums['Shipment weight (lb)'],2).value.startswith('=SUMIF');assert v.cell(nums['Cabinet brackets'],7).value==200;assert v.cell(nums['Hinge sets'],7).value==90;assert w.cell(nums['Cabinet brackets'],7).value.startswith('=IF')
for path in ['blank.docx','blank.xlsx']:
 with ZipFile(q/path) as z:assert b'SAMPLE-84' not in b''.join(z.read(n) for n in z.namelist())
assert 'SAMPLE-84' not in fitz.open(q/'blank.pdf')[0].get_text()
print(json.dumps(dict(baseline=os.environ.get('BDS_QA_BASE','8d936c2'),downloads=files,mobileNoOverflow=[360,390,430],desktopNoOverflow=1280,offlineHTTPRequests=len([s for s in seen if s.startswith('http')]),PDFPages=len(pdf),PDFLetterPoints=[612,792],xlsxCachedWeights=[200,90,290],formulaCheck=True,docxTextCheck=True,keyboardFocus=True,dirtyDetailedFieldsPreserved=True,reader='Chromium / PyMuPDF / python-docx / openpyxl'),indent=2))

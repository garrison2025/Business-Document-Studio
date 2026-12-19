import functools,hashlib,http.server,json,os,struct,sys,tempfile,threading
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
root=Path(sys.argv[1]);tmp=Path(tempfile.mkdtemp())
class Quiet(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(root)));threading.Thread(target=server.serve_forever,daemon=True).start();base=f'http://127.0.0.1:{server.server_port}'
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.environ.get('BDS_CHROMIUM_EXECUTABLE') or None,headless=True,args=['--no-sandbox','--disable-dev-shm-usage']);c=b.new_context(accept_downloads=True);p=c.new_page();p.goto(base+'/workspace/bill-of-lading-generator/');p.locator('#pairedInspector summary').click()
 p.evaluate("""async()=>{const date='2026-12-19',legacy=await import('/workspace/document-store.mjs'),{example}=await import('../model.mjs').catch(()=>import('/workspace/bill-of-lading-generator/model.mjs')),cargo=await import('/workspace/bill-of-lading-generator/store.mjs');await legacy.saveDocument({kind:'invoice',currency:'USD',style:'classic',business:'Synthetic P84 packing desk',customer:'Fictional receiving unit',number:'SYN-LOCAL',issueDate:date,dueDate:date,discount:'0',shipping:'0',shippingRate:'0',notes:'Not real',inclusive:false,example:false,lines:[{description:'Fixture',quantity:'3',price:'2.50',taxRate:'0'}]});await legacy.saveWorkspaceTheme('dark');await cargo.save(example());}""")
 read="""async()=>{const legacy=await import('/workspace/document-store.mjs'),cargo=await import('/workspace/bill-of-lading-generator/store.mjs');return [await legacy.exportDocumentBackup('2026-12-19'),await cargo.backup(),(await legacy.previousWorkspaceBackup())??null]}"""
 f0,t0,recovery=p.evaluate(read);assert recovery is None and json.loads(f0)['schemaVersion']==4
 finance=(' \n'+f0+'\t').encode();cargo=t0.encode();fd=hashlib.sha256(finance).hexdigest();td=hashlib.sha256(cargo).hexdigest()
 def packet(a,b):return b'BDS-P84-PAIR-01\n'+struct.pack('>II',len(a),len(b))+a+b
 def select(id,name,content):p.locator('#'+id).set_input_files({'name':name,'mimeType':'application/octet-stream','buffer':content})
 def download(id,dest):
  with p.expect_download() as d:p.locator('#'+id).click()
  d.value.save_as(tmp/dest);return (tmp/dest).read_bytes()
 broken=json.loads(t0);broken['records'][0]['revisions'][0]['cargoLines'][0]['attachments']=[];rawBad=json.dumps(broken).encode()
 select('pair','bad-second.bds-pair',packet(finance,rawBad));expect(p.locator('#state-finance')).to_contain_text(fd);expect(p.locator('#state-bol')).to_contain_text('Not accepted');expect(p.locator('#get-pair')).to_be_disabled();expect(p.locator('#get-bol')).to_be_disabled();assert download('get-finance','workspace.json')==finance;assert p.evaluate(read)==[f0,t0,None]
 wrong=json.loads(f0);wrong['transportRecords']=[];select('pair','bad-first.bds-pair',packet(json.dumps(wrong).encode(),cargo));expect(p.locator('#state-finance')).to_contain_text('Not accepted');expect(p.locator('#state-bol')).to_contain_text(td);assert download('get-bol','transport.json')==cargo;assert p.evaluate(read)==[f0,t0,None]
 select('finance','workspace-original.json',finance);expect(p.locator('#state-finance')).to_contain_text('workspace-original.json');select('bol','cargo-original.json',cargo);expect(p.locator('#pairStatus')).to_contain_text('Both originals passed');expect(p.locator('#state-bol')).to_contain_text('cargo-original.json');good=download('get-pair','combined.bds-pair');assert good==packet(finance,cargo)
 select('pair','combined.bds-pair',good);expect(p.locator('#pairStatus')).to_contain_text('Both originals passed');expect(p.locator('#state-finance')).to_contain_text('packet member (combined.bds-pair)');assert download('get-finance','roundtrip-workspace.json')==finance;assert download('get-bol','roundtrip-transport.json')==cargo;assert p.evaluate(read)==[f0,t0,None]
 select('pair','truncated.bds-pair',good[:-1]);expect(p.locator('#pairStatus')).to_contain_text('Truncated');expect(p.locator('#get-finance')).to_be_disabled();expect(p.locator('#get-bol')).to_be_disabled();assert p.evaluate(read)==[f0,t0,None]
 b.close()
server.shutdown();print(json.dumps({'testOrigin':'new localhost per run, synthetic isolated Chromium profile','oldSchema4Library':'1 synthetic invoice draft, dark theme; actual production save/export/preImport reader used on this private test origin','invalidSecondPayload':'checked first original downloadable byte-for-byte; both stores + recovery snapshot identical','invalidFirstPayload':'checked second original downloadable byte-for-byte; both stores + recovery snapshot identical','validPacket':'independent source names, SHA-256 and exact bytes; no writes','badLength':'no extraction or writes','workspaceSHA256':fd,'transportSHA256':td,'noOneClickRestore':True},indent=2))

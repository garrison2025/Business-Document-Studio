from pathlib import Path
import fitz
from openpyxl import load_workbook
from docx import Document
from zipfile import ZipFile
from lxml import etree as E
q=Path(__file__).resolve().parent
pdf=fitz.open(q/'long.pdf');t=''.join(p.get_text() for p in pdf)
assert len(pdf)>1 and all(('Load position '+str(i).zfill(3)) in t for i in range(1,121)) and '17400 lb' in t
for p in pdf:
 for w in p.get_text('words'):assert w[0]>=0 and w[1]>=0 and w[2]<=612 and w[3]<=792,(p.number,w)
doc=Document(q/'long.docx');assert len(doc.tables[0].rows)==121;assert 'Load position 120' in doc.tables[-1].rows[-1].cells[0].text
w=load_workbook(q/'long.xlsx',data_only=False).active;v=load_workbook(q/'long.xlsx',data_only=True).active;idx={r[0].value:r[1].row for r in w.iter_rows() if r[0].value};r=idx['Shipment weight (lb)'];assert v.cell(r,2).value==17400 and w.cell(r,2).value.startswith('=SUMIF');last=next(row for row in w if str(row[0].value).startswith('Load position 120'));assert last[0].alignment.wrap_text and w.row_dimensions[last[0].row].height>60
print(f'{len(pdf)} Letter PDF pages, 120/120 markers in bounds; Word 120 cargo table lines, last present; XLSX wrapped rows and grouped 17,400 lb. DOCX page breaks not visually validated in Word.')

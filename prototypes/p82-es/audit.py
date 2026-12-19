"""Inspect exact project-generated formats, plus a copied fixture for real Calc recalc."""
import re
import shutil
import sys
import zipfile
from pathlib import Path
from xml.etree import ElementTree as E
stage=Path("dist/p82-local/es/plantillas-de-facturas/archivos")
witness=Path("witness")
witness.mkdir(exist_ok=True)
sheet="xl/worksheets/sheet1.xml"
NS={"s":"http://schemas.openxmlformats.org/spreadsheetml/2006/main","w":"http://schemas.openxmlformats.org/wordprocessingml/2006/main"}
def cells(z): return {c.attrib["r"]:c for c in E.fromstring(z.read(sheet)).findall(".//s:c",NS)}
def text(e): return " ".join(t.text or "" for t in e.iter() if t.tag.rsplit("}",1)[-1]=="t")
def value(c): return c.find("s:v",NS).text
for f in sorted(stage.glob("*.docx")):
 with zipfile.ZipFile(f) as z:
  assert z.testzip() is None
  root=E.fromstring(z.read("word/document.xml")); t=text(root)
  assert "FACTURA" in t and "Fecha de emisión" in t and "Orden de compra" in t and "Impuesto sobre las ventas" in t
  assert root.find(".//w:documentProtection",NS) is None
  assert ("Ejemplo ficticio" in t)==("ejemplo" in f.name)
  assert ("Paola Núñez" in t)==("limpieza-residencial-ejemplo" in f.name)
for f in sorted(stage.glob("*.xlsx")):
 with zipfile.ZipFile(f) as z:
  assert z.testzip() is None
  raw=z.read(sheet).decode();root=E.fromstring(raw)
  c=cells(z); assert any(e.find("s:f",NS) is not None for e in c.values())
  assert value(c["G18"]) in {"0.00","64.92","215.00"}
  assert c["G18"].find("s:f",NS) is not None
  assert text(c["A1"]).startswith("FACTURA") and text(c["A7"])=="Descripción"
  assert "Largest remainder" not in raw and "Workbook limits:" not in raw
  assert ("es-ES" not in raw)
  assert ("showZeros" in raw)==("blanco" in f.name)
  if "ejemplo" in f.name:
   assert c["B4"].attrib["s"]=="9" and float(value(c["B4"]))>40000
   assert c["B8"].find("s:v",NS) is not None
  else: assert c["B4"].find("s:v",NS) is None
  wb=z.read("xl/workbook.xml").decode()
  assert "Factura editable" in wb and "Print_Area" in wb and "!$A$1:$H$" in wb
  assert root.find("s:sheetProtection",NS) is None
input=stage/"factura-limpieza-residencial-ejemplo.xlsx"
edited=witness/"prueba-cambio-cantidad.xlsx"
with zipfile.ZipFile(input) as raw,zipfile.ZipFile(edited,"w") as out:
 for member in raw.namelist():
  data=raw.read(member)
  if member==sheet:
   data,n=re.subn(rb'(<c r="B8" s="4"><v>)3(</v></c>)',rb'\g<1>4\2',data)
   assert n==1
  out.writestr(member,data)
with zipfile.ZipFile(edited) as z:
 c=cells(z)
 assert value(c["B8"])=="4" and value(c["G18"])=="64.92"  # stale cache before real opening
if len(sys.argv)>1:
 with zipfile.ZipFile(sys.argv[1]) as z:
  c=cells(z)
  assert float(value(c["B8"]))==4
  assert all(abs(float(value(c[k]))-v)<1e-8 for k,v in {"E13":79.96,"H17":6.60,"G18":86.56}.items())
  assert c["G18"].find("s:f",NS) is not None
  print("LibreOffice Calc recalculated E13=79.96, H17=6.60, G18=86.56 from editable quantity 4; formulas retained.")
else: print("Four DOCX and four XLSX packages opened and audited; blank/sample names, locales, actual formulas, native editable date/quantity, US style print range and fixture caches verified.")

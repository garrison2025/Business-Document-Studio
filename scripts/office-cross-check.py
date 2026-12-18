"""Independent LibreOffice Writer/Calc acceptance of fictional generated files.
Requires soffice, python-docx, openpyxl and PyMuPDF. Not Microsoft Office acceptance.
"""
from pathlib import Path
from datetime import datetime
import json, shutil, subprocess, tempfile
from docx import Document
from openpyxl import load_workbook
import fitz

out=Path("artifacts/office-acceptance").resolve()
generated=out/"generated"
assert (generated/"filled-classic.docx").is_file(), "Run node scripts/office-fixtures.mjs after building."
site=Path("dist/site").resolve()
for folder in ("inputs", "roundtrip", "pdf"):
    (out/folder).mkdir(parents=True,exist_ok=True)
inputs,roundtrip,pdf=(out/f for f in ("inputs","roundtrip","pdf"))
soffice=shutil.which("soffice") or shutil.which("libreoffice")
assert soffice, "LibreOffice is required"
version=subprocess.check_output([soffice,"--version"],text=True).strip()
report={"application":version,"microsoftOfficeVerified":False,"word":[],"excel":[]}

def convert(files,fmt,dest):
    files=list(files)
    assert files
    # Fresh isolated profile for each invocation; destinations never overwrite inputs.
    for p in files:
        target=dest/(p.stem+"."+fmt)
        target.unlink(missing_ok=True)
    with tempfile.TemporaryDirectory() as profile:
        proc=subprocess.run([soffice,"-env:UserInstallation="+Path(profile).as_uri(),"--headless",
            "--convert-to",fmt,"--outdir",str(dest),*[str(p) for p in files]],
            capture_output=True,text=True,timeout=300)
        assert proc.returncode==0,(proc.stdout,proc.stderr)
    for p in files:
        target=dest/(p.stem+"."+fmt)
        assert target.is_file() and target.stat().st_size>0,(p,proc.stdout,proc.stderr)

def doc_text(file):
    d=Document(file)
    return "\n".join([p.text for p in d.paragraphs]+[c.text for t in d.tables for r in t.rows for c in r.cells])

def pdf_text(file):
    with fitz.open(file) as doc:
        assert len(doc)>0
        return len(doc),"\n".join(p.get_text() for p in doc)

word=[]
for p in sorted(generated.glob("filled-*.docx")):
    d=Document(p)
    assert d.tables,p
    d.paragraphs[0].insert_paragraph_before("QA edited in test")
    dest=inputs/p.name;d.save(dest);word.append(dest)
for p in sorted((site/"invoice-templates/word").glob("*.docx")):
    d=Document(p);assert d.tables,p
    d.paragraphs[0].insert_paragraph_before("QA blank template edit")
    dest=inputs/("blank-"+p.name);d.save(dest);word.append(dest)
assert len(word)==24,len(word)
convert(word,"docx",roundtrip)
convert([roundtrip/p.name for p in word],"pdf",pdf)
for p in word:
    filled=p.name.startswith("filled-")
    tokens=["QA edited in test","Synthetic Studio","Synthetic Buyer","00042","110.00","1 Fictional Avenue","2 Fictional Street","seller@example.test","buyer@example.test","Synthetic office notes"] if filled else ["QA blank template edit"]
    doc=doc_text(roundtrip/p.name)
    pages,text=pdf_text(pdf/(p.stem+".pdf"))
    for t in tokens:
        assert t in doc,(p,t,"roundtrip DOCX")
        assert t in text,(p,t,"printed PDF")
    assert pages==1,(p,pages)
    report["word"].append({"file":p.name,"pages":pages,"editedTextAndContentPreserved":True})
print(f"{len(word)} DOCX edited, saved by Writer, reopened and printed.",flush=True)

expected={}
def new_sheet(source,name,values,checks):
    w=load_workbook(source);s=w.active
    for cell,value in values.items():s[cell]=value
    dest=inputs/(name+".xlsx");w.save(dest)
    expected[dest.name]=checks
    return dest
sheets=[]
values={"A8":"Synthetic service","B8":1,"C8":100,"D8":10,"A9":"Synthetic materials","B9":1,"C9":50,"D9":0,"B14":15,
        "B19":"1 Fictional Avenue","B20":"seller@example.test","B21":"2 Fictional Street","B22":"buyer@example.test","B23":"00042","B24":"Synthetic office notes"}
for name in ("excel","google-sheets"):
    source=site/f"invoice-templates/{name}/invoice-template.xlsx"
    sheets.append(new_sheet(source,name+"-initial",values,{"E13":150,"F8":10,"F9":5,"H17":9,"G18":144,"B23":"00042"}))
    sheets.append(new_sheet(source,name+"-changed",{**values,"B8":2},{"H17":18.8,"G18":253.8,"B23":"00042"}))
source=generated/"filled-editable.xlsx"
sheets.append(new_sheet(source,"filled-editable-recalc",{"B8":3},{"G14":165,"B19":"00042"}))
# Exact filename/contents are from current build, before Calc opens and resaves.
snapshot=generated/"filled-snapshot.xlsx"
shutil.copyfile(snapshot,inputs/snapshot.name);sheets.append(inputs/snapshot.name)
ss=load_workbook(snapshot).active
def locate(sheet,value):
    return next(c.coordinate for row in sheet for c in row if c.value==value)
expected[snapshot.name]={locate(ss,"00042"):"00042", "E15":110}
t=site/"invoice-tracker/invoice-tracker-template.xlsx"
row={"B3":datetime(2026,1,19),"A7":"QA-1","B7":"Synthetic Buyer","C7":datetime(2026,1,1),"D7":datetime(2026,1,30),"E7":1000,"F7":100,"G7":300,"J7":50}
sheets.append(new_sheet(t,"tracker-valid",row,{"K7":250,"L7":650,"E3":650,"K3":250}))
for name,change in [
    ("overrefund",{"J7":301}),("future",{"C7":datetime(2026,2,1)}),
    ("duplicate",{k[:-1]+"8":v for k,v in row.items() if k.endswith("7")})]:
    sheets.append(new_sheet(t,"tracker-"+name,{**row,**change},{"N7":"CHECK INPUT","E3":"CHECK INPUT","H3":"CHECK INPUT","K3":"CHECK INPUT"}))
convert(sheets,"xlsx",roundtrip)
for p in sheets:
    s=load_workbook(roundtrip/p.name,data_only=True).active
    for cell,value in expected[p.name].items():
        actual=s[cell].value
        assert (abs(actual-value)<1e-8 if isinstance(value,(int,float)) and isinstance(actual,(int,float)) else actual==value),(p,cell,value,actual)
    if p.name!="filled-snapshot.xlsx":
        f=load_workbook(roundtrip/p.name).active
        assert any(c.data_type=="f" for row in f for c in row),(p,"formulas lost")
    report["excel"].append({"file":p.name,"checks":expected[p.name],"roundtripPassed":True})
print(f"{len(sheets)} XLSX opened, recalculated, saved and reopened in Calc.",flush=True)
printed=[roundtrip/p.name for p in sheets if not p.name.startswith("tracker-")]
convert(printed,"pdf",pdf)
for p in printed:
    pages,text=pdf_text(pdf/(p.stem+".pdf"))
    assert pages==1,(p,pages)
    assert "00042" in text and "Synthetic office notes" in text,(p,text)
report["excelPrintFiles"]=len(printed)
# Independently inspect the actual 49 browser-generated export triples.
industry=Path("artifacts/industry-acceptance")
if (industry/"report.json").is_file():
    entries=json.loads((industry/"report.json").read_text())
    assert len(entries)==49 and all(not e.get("error") for e in entries)
    for item in entries:
        stem=item["slug"]
        pages,printed_text=pdf_text(industry/(stem+".pdf"))
        word_text=doc_text(industry/(stem+".docx"))
        x=load_workbook(industry/(stem+".xlsx"),data_only=True).active
        excel_text="\n".join(str(c.value) for row in x for c in row if c.value is not None)
        for token in ("93.50","Synthetic notes","Synthetic Studio","Synthetic Buyer"):
            assert token in printed_text and token in word_text and token in excel_text,(stem,token)
        assert pages==1,(stem,pages)
    report["industryExportTriples"]=len(entries)
(out/"report.json").write_text(json.dumps(report,indent=2,default=str))
print("Writer and Calc acceptance passed:",version,flush=True)

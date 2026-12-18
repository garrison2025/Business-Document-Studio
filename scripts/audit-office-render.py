"""Optional real LibreOffice render gate; requires soffice and PyMuPDF locally."""
from pathlib import Path
from tempfile import TemporaryDirectory
import collections, json, shutil, subprocess
import fitz

root=Path("dist/site")
files=sorted(p for p in root.rglob("*") if p.suffix in (".docx",".xlsx"))
assert files, "Run npm run build first."
office=shutil.which("soffice") or shutil.which("libreoffice")
assert office, "LibreOffice executable not available."
report={"application":subprocess.check_output([office,"--version"],text=True).strip(),"files":[]}
with TemporaryDirectory(prefix="bds-office-") as tmp:
    directory=Path(tmp)
    source=directory/"source";source.mkdir()
    output=directory/"output";output.mkdir()
    names={}
    for i, p in enumerate(files):
        dest=source/(str(i)+p.suffix)
        shutil.copyfile(p,dest)
        names[dest.stem]=p
    command=[office,"-env:UserInstallation="+(directory/"profile").as_uri(),"--headless","--convert-to","pdf","--outdir",str(output)]
    result=subprocess.run(command+[str(p) for p in sorted(source.iterdir())],capture_output=True,text=True,timeout=240)
    assert result.returncode==0,result.stderr
    for key,p in names.items():
        pdf=output/(key+".pdf")
        assert pdf.is_file() and pdf.stat().st_size>0,(p,"conversion failed")
        with fitz.open(pdf) as doc:
            texts=[page.get_text() for page in doc]
            assert texts and any(t.strip() for t in texts),(p,"empty text")
            if p.name=="invoice-tracker-template.xlsx":
                assert len(doc)<=3 and all("Invoice number" in t and "Notes" in t for t in texts),(p,"tracker print splits columns or omits repeated headers")
            else:
                assert len(doc)==1,(p,"blank template no longer fits one page")
            report["files"].append({"path":str(p.relative_to(root)),"pages":len(doc),"nonemptyPages":sum(bool(t.strip()) for t in texts)})
out=Path("artifacts/office-render-audit.json")
out.parent.mkdir(exist_ok=True)
out.write_text(json.dumps(report,indent=2))
print("Real LibreOffice render passed:",len(files),"files;",dict(collections.Counter(r["pages"] for r in report["files"])),"page counts")

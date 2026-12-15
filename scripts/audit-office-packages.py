"""Validate actual generated/downloaded OOXML packages, not Office app compatibility."""
from pathlib import Path, PurePosixPath
from zipfile import ZipFile
import xml.etree.ElementTree as ET
import json, posixpath, re, sys
ROOT=Path("dist/public-preview")
BROWSER=Path("artifacts/browser")
NS={"s":"http://schemas.openxmlformats.org/spreadsheetml/2006/main","w":"http://schemas.openxmlformats.org/wordprocessingml/2006/main","r":"http://schemas.openxmlformats.org/package/2006/relationships"}
def check(path):
    with ZipFile(path) as z:
        assert z.testzip() is None, path
        names=z.namelist()
        assert len(set(names))==len(names),path
        assert all(not PurePosixPath(n).is_absolute() and ".." not in PurePosixPath(n).parts for n in names),path
        assert not any(re.search(r"vbaProject|externalLinks|embeddings|activeX",n,re.I) for n in names),path
        tree={n:ET.fromstring(z.read(n)) for n in names if n.endswith((".xml",".rels"))}
        assert "[Content_Types].xml" in tree and "_rels/.rels" in tree,path
        # OPC relationships resolve against the source part's folder, not _rels.
        for n,root in tree.items():
            if not n.endswith(".rels"): continue
            base="" if n=="_rels/.rels" else n.rsplit("/_rels/",1)[0]
            for rel in root:
                assert rel.attrib.get("TargetMode")!="External",(path,n)
                target=rel.attrib["Target"]
                normalized=posixpath.normpath(posixpath.join(base,target.lstrip("/"))) if not target.startswith("/") else target.lstrip("/")
                assert normalized in names,(path,n,target)
        for node in tree["[Content_Types].xml"]:
            if "PartName" in node.attrib: assert node.attrib["PartName"].lstrip("/") in names,path
        details={"file":str(path),"parts":len(names),"xmlParts":len(tree),"crc":True,"relationships":True}
        if path.suffix==".docx":
            doc=tree["word/document.xml"]
            assert doc.find("w:body",NS) is not None,path
            assert not doc.findall(".//w:instrText",NS) and not doc.findall(".//w:fldSimple",NS),path
            details["tables"]=len(doc.findall(".//w:tbl",NS))
            details["repeatHeaders"]=len(doc.findall(".//w:tblHeader",NS))
        else:
            book=tree["xl/workbook.xml"]
            sh=tree["xl/worksheets/sheet1.xml"]
            assert book.find("s:sheets",NS) is not None,path
            cells=sh.findall(".//s:c",NS)
            refs=[c.attrib["r"] for c in cells]
            assert len(refs)==len(set(refs)),path
            fs=sh.findall(".//s:f",NS)
            for f in fs:
                v=f.text or ""
                assert not re.search(r"\b(?:WEBSERVICE|HYPERLINK|DDE|RTD|IMPORTXML|IMPORTRANGE)\s*\(",v,re.I),path
                assert not re.search(r"\[[^\]]+\]",v),path
            if fs:
                assert book.find("s:calcPr",NS) is not None,path
            details["formulas"]=len(fs)
            details["cachedErrorCells"]=sum(c.attrib.get("t")=="e" for c in cells)
            assert details["cachedErrorCells"]==0,path
        return details
files=sorted(p for d in [ROOT,BROWSER] for p in d.rglob("*") if p.suffix in [".docx",".xlsx"])
assert files,"No generated Office files"
assert all((BROWSER/f"docx-style-{s}.docx").is_file() for s in ["classic","modern","minimal"])
records=[check(p) for p in files]
out=BROWSER/"office-package-audit.json"
out.write_text(json.dumps({"summary":{"docx":sum(p.suffix==".docx" for p in files),"xlsx":sum(p.suffix==".xlsx" for p in files),"actualApplicationVerified":False},"files":records},indent=2))
print(f"{len(records)} actual Office packages passed CRC, XML, internal relationships and basic document/formula security checks.")

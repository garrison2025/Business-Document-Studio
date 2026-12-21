"""Independent PDF engine: fill actual browser downloads, save, reopen, render."""
import json
from pathlib import Path
import subprocess
import pymupdf as fitz
p = Path("artifacts/browser")
values = {"business": "QA Business\n12 Example Street", "customer": "QA Customer\n34 Test Road",
          "number": "QA-001", "issued": "2026-12-15", "due": "2027-01-14",
          "currency": "USD", "subtotal": "150.00", "discount": "15.00",
          "shipping": "0.00", "tax": "8.10", "total": "143.10", "notes": "Test only.\nPayment due in 30 days."}
for i in range(1, 6):
    for k, v in {"description": f"Test service {i}", "quantity": "1", "price": "30.00",
                 "tax_rate": "10" if i <= 3 else "0", "amount": "30.00"}.items():
        values[f"item_{i}_{k}"] = v
assert len(values) == 37
for paper, size in [("letter", (612, 792)), ("a4", (595, 842))]:
    src = p / f"public-fillable-{paper}.pdf"
    assert src.read_bytes() == (p / f"private-fillable-{paper}.pdf").read_bytes()
    with fitz.open(p / f"public-printable-{paper}.pdf") as printed:
        assert len(printed) == 1 and not list(printed[0].widgets())
        assert tuple(printed[0].rect)[2:] == size
        printed[0].get_pixmap(matrix=fitz.Matrix(1.5, 1.5)).save(p / f"printable-{paper}.png")
    target = p / f"filled-{paper}.pdf"
    with fitz.open(src) as d:
        assert len(d) == 1 and tuple(d[0].rect)[2:] == size
        assert not d.is_repaired
        page = d[0]
        blank = page.get_pixmap(matrix=fitz.Matrix(1.5, 1.5))
        blank.save(p / f"fillable-{paper}-blank.png")
        ws = list(page.widgets())
        assert {w.field_name for w in ws} == set(values)
        for w in ws:
            assert not w.field_value, w.field_name
            assert w.field_type == fitz.PDF_WIDGET_TYPE_TEXT
            w.field_value = values[w.field_name]
            w.update()
        d.save(target)
    with fitz.open(target) as d:
        page = d[0]
        actual = {w.field_name: w.field_value for w in page.widgets()}
        assert actual == values, (paper, actual)
        pix = page.get_pixmap(matrix=fitz.Matrix(1.5, 1.5))
        assert pix.samples != blank.samples
        pix.save(p / f"fillable-{paper}-filled.png")
        print(f"{paper}: 37/37 fields filled, saved, reopened; rendered blank, printable and filled.")

with fitz.open(p / "pdf-accented.pdf") as d:
    assert not d.is_repaired
    page = d[0]
    text = page.get_text()
    for expected in ["Café Müller – € £", "François / José", "USD 64.92"]:
        assert expected in text, (expected, text)
    font_refs = {f[0] for f in page.get_fonts()}
    assert len(font_refs) == 2
    for ref in font_refs:
        assert d.extract_font(ref)[3], "font is not embedded"
    page.get_pixmap(matrix=fitz.Matrix(1.5, 1.5)).save(p / "pdf-accented.png")
    print("Accented invoice: text extraction and both embedded fonts verified.")
for paper in ["letter", "a4"]:
    for kind in ["fillable", "printable"]:
        with fitz.open(p / f"public-{kind}-{paper}.pdf") as d:
            refs = {f[0] for f in d[0].get_fonts()}
            assert len(refs) == 2
            for ref in refs:
                assert d.extract_font(ref)[3], "blank template font not embedded"

# Independently open and render every new structured printable PDF from actual downloads.
pdf_paths = json.loads(subprocess.check_output(
    ["node", "--input-type=module", "-e",
     'import {pdfPaths} from "./src/config/format-demand.mjs"; console.log(JSON.stringify(pdfPaths));'],
    text=True,
))
expected = {f"structured-{path.strip('/').replace('/', '-')}-{paper}.pdf"
            for path in pdf_paths for paper in ("letter", "a4")}
assert len(expected) == 2 * len(pdf_paths), "Duplicate structured PDF filename in manifest"
files = sorted(p.glob("structured-*.pdf"))
actual = {file.name for file in files}
assert actual == expected, {"missing": sorted(expected - actual), "extra": sorted(actual - expected)}
for file in files:
    with fitz.open(file) as d:
        assert not d.is_repaired and 1 <= len(d) <= 4, file
        if file.name in {"structured-invoice-hvac-letter.pdf", "structured-invoice-hvac-a4.pdf"}:
            assert len(d) == 1, file
        if file.name in {"structured-invoice-towing-letter.pdf", "structured-invoice-towing-a4.pdf"}:
            assert len(d) == 1, (file, "keep the entire towing invoice, including totals, on one sheet")
            page = d[0]
            labels = page.get_text().splitlines()
            for label in ("Number", "From", "To", "Date", "Due date", "Currency", "Vehicle / registration",
                          "Pickup location", "Destination", "Billable tow miles", "Storage days", "Scope / terms",
                          "Item / charge", "Qty", "Unit", "Unit price", "Tax %", "Gross",
                          "Subtotal", "Discount", "Tax", "Total", "Notes / terms"):
                assert labels.count(label) == 1, (file, label)
            boxes = [x["rect"] for x in page.get_drawings()]
            width = page.rect.width - 80
            assert sum(abs(b.height - 20) < 0.1 and abs(b.width - (width - 16) / 2) < 0.1 for b in boxes) == 12, (file, "twelve writable field boxes")
            assert sum(abs(b.height - 28) < 0.1 for b in boxes) == 30, (file, "five rows of six item cells")
            assert any(abs(b.width - width) < 0.1 and abs(b.height - 46) < 0.1 for b in boxes), (file, "full-width notes box")
        if file.name in {"structured-estimate-generator-letter.pdf", "structured-quote-generator-letter.pdf",
                         "structured-invoice-generator-letter.pdf"}:
            assert len(d) == 1, file
            page = d[0]
            text = page.get_text()
            date_label = "Due date" if file.name == "structured-invoice-generator-letter.pdf" else "Valid until"
            for label in (date_label, "Tax", "Notes / terms", "Total", "No transaction is recorded."):
                assert label in text, (file, label)
            drawings = [x["rect"] for x in page.get_drawings()]
            assert sum(abs(box.height - 28) < 0.1 for box in drawings) == 25, (file, "five blank rows of five fields")
            assert any(abs(box.width - 532) < 0.1 and abs(box.height - 46) < 0.1 for box in drawings), (file, "full-width notes box")
        for page in d:
            assert not list(page.widgets()), file
            assert tuple(page.rect)[2:] == ((612, 792) if file.stem.endswith("-letter") else (595, 842)), file
            txt = page.get_text()
            assert "BLANK PRINTABLE TEMPLATE" in txt and "EXAMPLE-" not in txt, file
            for ref in {f[0] for f in page.get_fonts()}:
                assert d.extract_font(ref)[3], file
            for block in page.get_text("blocks"):
                assert block[0] >= 0 and block[1] >= 0 and block[2] <= page.rect.width + 0.1 and block[3] <= page.rect.height + 0.1, (file, block)
        d[0].get_pixmap(matrix=fitz.Matrix(1, 1)).save(p / (file.stem + ".png"))
print(f"{len(files)}/{len(expected)} structured printable PDFs opened, text and page bounds verified, first pages rendered.")

for paper, size in [("letter",(612,792)),("a4",(595,842))]:
    with fitz.open(p / f"public-example-{paper}.pdf") as d:
        assert not d.is_repaired and len(d)==1
        page=d[0]
        assert tuple(page.rect)[2:]==size and not list(page.widgets())
        txt=page.get_text()
        assert "FICTIONAL-EXAMPLE-NOT-FOR-ISSUE" in txt and "FICTIONAL EXAMPLE" in txt and "USD 129.60" in txt, txt
        page.get_pixmap(matrix=fitz.Matrix(1,1)).save(p/f"public-example-{paper}.png")
print("2/2 completed fictional example PDFs independently opened, extracted and rendered.")


# Confirm the actual printed project invoice, not merely computed print CSS.
for size in ("letter", "a4"):
    file = p / f"tree-service-itemized-{size}.pdf"
    with fitz.open(file) as d:
        assert not d.is_repaired and len(d) == 2, (file, len(d))
        pages = [page.get_text() for page in d]
        all_text = "\n".join(pages)
        for i in range(1, 17):
            label = f"Tree Line {i:02}"
            assert all_text.count(label) == 1, (file, label)
        assert "Draft billing document. No payment recorded." in all_text, file
        assert [i for i, text in enumerate(pages) if "Total: USD 585.00" in text] == [1], file
        for label in ("Subtotal: 585.00", "Discount: 0", "Tax: 0.00"):
            assert label not in pages[0] and label in pages[1], (file, label)
        assert "Save industry draft" not in all_text and "Download Word" not in all_text, file
print("Industry invoice A4/Letter: 16 item rows and all original totals read back; the summary stays together on page 2.")

# Browser output, including CSS print layout, is checked independently of the DOM.
for paper, size in [("letter", (612, 792)), ("a4", (595, 842))]:
    path = Path("artifacts/browser/invoice-es") / f"recibo-{paper}.pdf"
    with fitz.open(path) as receipt:
        assert len(receipt) == 1, (path, len(receipt))
        page = receipt[0]
        actual = (page.rect.width, page.rect.height)
        assert all(abs(a-b)<2 for a,b in zip(actual,size)), (path,actual)
        content = " ".join(page.get_text().split())
        for field in ["RECIBO DE PAGO", "USD 125.00", "María", "2026-12-19", "R-214"]:
            assert field in content, (path,field,content)
        assert "Guardar Word" not in content and "Preparar recibo" not in content, path
print("R83: both browser-printed receipt sizes, accented payer, original amount and date verified.")

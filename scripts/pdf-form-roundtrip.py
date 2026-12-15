"""Independent PDF engine: fill actual browser downloads, save, reopen, render."""
from pathlib import Path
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

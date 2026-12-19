from pathlib import Path
import subprocess
from PIL import Image, ImageDraw
base=Path("dist/p82-local/es/plantillas-de-facturas/archivos")
witness=Path("witness")
items=[(f,"PDF") for f in sorted(base.glob("*.pdf"))]+[(f,"Word") for f in sorted((witness/"office/docx").glob("*.pdf"))]+[(f,"Excel") for f in sorted((witness/"office/xlsx").glob("*.pdf"))]
assert len(items)==16
sheet=Image.new("RGB",(1120,1432),"#ede8df");d=ImageDraw.Draw(sheet)
for i,(f,typ) in enumerate(items):
 inp=subprocess.check_output(["pdfinfo",str(f)],text=True)
 read=subprocess.check_output(["pdftotext","-layout",str(f),"-"],text=True)
 assert "Pages:           1" in inp
 assert "FACTURA" in read and "Cliente" in read and "Fecha de emisión" in read
 assert ("Paola" in read or "Muñoz" in read) == ("ejemplo" in f.name)
 if "ejemplo" in f.name: assert ("64.92" in read or "215.00" in read)
 if "-a4" in f.name: assert "595 x 842 pts" in inp
 if "-carta" in f.name: assert "612 x 792 pts" in inp
 pref=witness/f"print-{i+1:02}"
 subprocess.run(["pdftoppm","-r","62","-singlefile","-png",str(f),str(pref)],check=True)
 source=Image.open(str(pref)+".png").convert("RGB")
 source.thumbnail((254,311))
 xx=(i%4)*280; yy=(i//4)*358
 sheet.paste(source,(xx+(280-source.width)//2,yy+8))
 label=typ+" | "+("Limpieza" if "limpieza" in f.name else "Creativos")+" | "+("Ejemplo" if "ejemplo" in f.name else "Blanco")+(" | "+("A4" if "-a4" in f.name else "Carta") if typ=="PDF" else "")
 d.text((xx+8,yy+326),label,fill="#24221f")
sheet.save(witness/"p82-print-contact-sheet.png")
print("Print/readback: 8 native PDFs + 4 real Writer + 4 real Calc PDFs = 16 one-page prints, Spanish fields and example-only personal fixture text.")

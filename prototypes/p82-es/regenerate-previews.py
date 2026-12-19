"""Regenerate two real compact WebP invoice previews from local synthetic US Letter PDFs."""
from pathlib import Path
from tempfile import TemporaryDirectory
import subprocess
from PIL import Image
output=Path(__file__).resolve().parent/"previews"
source=Path("dist/p82-local/es/plantillas-de-facturas/archivos")
output.mkdir(exist_ok=True)
with TemporaryDirectory() as directory:
 for id in ("limpieza-residencial","servicios-creativos"):
  p=Path(directory)/id
  fixture=source/f"factura-{id}-ejemplo-carta.pdf"
  subprocess.run(["pdftoppm","-r","62","-singlefile","-png",str(fixture),str(p)],check=True)
  image=Image.open(p.with_suffix(".png")).convert("RGB")
  assert image.size==(527,682), image.size
  image.save(output/(id+".webp"),quality=83,method=6)

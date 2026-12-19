#!/usr/bin/env python3
"""Subset the original bundled IBM Plex fonts, preserving the existing PDF character set.

Regenerate offline with fonttools 4.61.1 (dev only) from the original asset:
 git show 83edd0e985434aed3ed64e2b78ed822317eec2eb:src/preview/pdf-font-data.mjs > /tmp/bds-original-fonts.mjs
 python scripts/subset-pdf-fonts.py /tmp/bds-original-fonts.mjs src/preview/pdf-font-data.mjs
See src/preview/PDF-FONT-LICENSE.txt. The modified subsets are distributed as BD Studio Mono.
"""
import argparse
import base64
from io import BytesIO
from pathlib import Path
import re
from fontTools import subset
from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.ttLib import TTFont


FAMILY = "BD Studio Mono"
POSTSCRIPT_FAMILY = "BDStudioMono"
# The same 218 printable Windows-1252 entries as the runtime (no DEL or undefined bytes).
CODEPOINTS = {
    ord(decoded) for n in range(32, 256) if n != 127
    if (decoded := bytes([n]).decode("cp1252", errors="ignore"))
}
assert len(CODEPOINTS) == 218


def mapped_glyphs(font):
    glyphs = font.getGlyphSet()
    cmap = font.getBestCmap()
    result = {}
    for cp in CODEPOINTS:
        glyph = cmap[cp]
        pen = DecomposingRecordingPen(glyphs)
        glyphs[glyph].draw(pen)
        result[cp] = (font["hmtx"][glyph], pen.value)
    return result


def shrink(data, style):
    font = TTFont(BytesIO(data), recalcBBoxes=False, recalcTimestamp=False)
    original = mapped_glyphs(font)
    options = subset.Options()
    options.hinting = True
    options.name_IDs = [0, 1, 2, 3, 4, 5, 6, 13, 14, 16, 17]
    options.name_legacy = True
    options.name_languages = ["*"]
    sub = subset.Subsetter(options=options)
    sub.populate(unicodes=CODEPOINTS)
    sub.subset(font)
    replacements = {
        1: FAMILY, 2: style, 3: f"{POSTSCRIPT_FAMILY} {style} 1.0",
        4: f"{FAMILY} {style}", 6: f"{POSTSCRIPT_FAMILY}-{style}",
        16: FAMILY, 17: style,
    }
    for record in font["name"].names:
        if record.nameID in replacements:
            record.string = replacements[record.nameID].encode(record.getEncoding())
    out = BytesIO()
    font.save(out)
    compact = out.getvalue()
    reloaded = TTFont(BytesIO(compact), recalcTimestamp=False)
    assert mapped_glyphs(reloaded) == original, "glyph outlines or horizontal metrics changed"
    assert set(reloaded.getBestCmap()) == CODEPOINTS, "supported character set changed"
    assert all("plex" not in n.toUnicode().lower() for n in reloaded["name"].names
               if n.nameID in replacements), "reserved name remains in font identity"
    assert (reloaded["OS/2"].fsType & 2) == 0
    return base64.b64encode(compact).decode("ascii")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("original", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    source = args.original.read_text(encoding="utf-8")
    assert 'Unmodified IBM Plex Mono font bytes' in source, "use the original bundled asset"
    generated = [
        "// BD Studio Mono is a WinAnsi subset derived from IBM Plex Mono (IBM Corp., SIL OFL 1.1).",
        "// Reserved name not used for the modified font. See PDF-FONT-LICENSE.txt and scripts/subset-pdf-fonts.py.",
    ]
    for key, style in [("regular", "Regular"), ("bold", "Bold")]:
        encoded = re.search(rf'export const {key}="([A-Za-z0-9+/=]+)";', source).group(1)
        encoded = shrink(base64.b64decode(encoded, validate=True), style)
        generated.append(f'export const {key}="{encoded}";')
    args.output.write_text("\n".join(generated) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()

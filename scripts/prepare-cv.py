"""Builds the public CV from Paul's own CV PDF.

    python -I scripts/prepare-cv.py "<path to the source CV.pdf>"

Writes public/cv/Paul_Pignitter_CV.pdf. Changes to the source, nothing else:
  - contact line: the phone number is removed, the email address becomes
    paul@paulpignitter.com (clickable), and the website paulpignitter.com is
    added in the link colour of the CV (clickable);
  - the embedded photo is replaced by the site portrait
    (assets/originals/portrait.jpg, cropped to the same frame).
The source PDF is a LibreOffice export with subset fonts; the new text uses only
glyphs that already exist in that font (checked below, the script stops otherwise).
The source file itself is not part of the repository.
"""
import io
import os
import re
import sys

from PIL import Image
from pypdf import PdfReader, PdfWriter
from pypdf.annotations import Link
from pypdf.generic import (
    ArrayObject,
    ByteStringObject,
    ContentStream,
    FloatObject,
    NameObject,
    NumberObject,
)

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
SRC = sys.argv[1]
OUT = os.path.join(ROOT, "public", "cv", "Paul_Pignitter_CV.pdf")

EMAIL = "paul@paulpignitter.com"
SITE = "paulpignitter.com"
SITE_URL = "https://paulpignitter.com"
FONT = "/F2"
SIZE = 9.5
LINK_RGB = (0.11372549, 0.30588235, 0.37254902)  # colour of the GitHub/LinkedIn line in the CV


def raw(el):
    """Bytes of a PDF string as written in the file (glyph codes of the subset font)."""
    ob = getattr(el, "original_bytes", None)
    return bytes(ob) if ob is not None else bytes(el)


w = PdfWriter(clone_from=SRC)
page = w.pages[0]
font = page["/Resources"]["/Font"][FONT].get_object()

# ToUnicode map of the subset font: glyph code <-> character
tu = font["/ToUnicode"].get_object().get_data().decode("latin1")
code_to_char = {}
for blk in re.findall(r"beginbfchar(.*?)endbfchar", tu, re.S):
    for a, b in re.findall(r"<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>", blk):
        code_to_char[int(a, 16)] = bytes.fromhex(b).decode("utf-16-be")
for blk in re.findall(r"beginbfrange(.*?)endbfrange", tu, re.S):
    for a, b, c in re.findall(r"<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>", blk):
        for k in range(int(a, 16), int(b, 16) + 1):
            code_to_char[k] = chr(int(c, 16) + k - int(a, 16))
char_to_code = {v: k for k, v in code_to_char.items()}
first = int(font["/FirstChar"])
widths = [float(x) for x in font["/Widths"]]


def encode(text):
    missing = [c for c in text if c not in char_to_code]
    if missing:
        sys.exit(f"glyphs not in the subset font: {missing}")
    return bytes(char_to_code[c] for c in text)


def width(codes, kern=0.0):
    return (sum(widths[c - first] for c in codes) - kern) * SIZE / 1000


def decode(codes):
    return "".join(code_to_char.get(c, "?") for c in codes)


# --- find the contact line: the text-showing operation that contains an "@" ---
cs = ContentStream(page.get_contents(), w)
ops = cs.operations
idx = None
current = None
for i, (operands, op) in enumerate(ops):
    if op == b"Tf":
        current = operands[0]
    if op == b"TJ" and current == FONT:
        text = "".join(decode(raw(e)) for e in operands[0] if not isinstance(e, (int, float, FloatObject, NumberObject)))
        if "@" in text and text.startswith("Graz"):
            idx = i
            break
if idx is None:
    sys.exit("contact line not found")
# its position (the Td right before it) and the end of its marked-content block
td = next(ops[j][0] for j in range(idx, idx - 6, -1) if ops[j][1] == b"Td")
x0, y0 = float(td[0]), float(td[1])
end = next(j for j in range(idx, idx + 8) if ops[j][1] == b"EMC")

arr = ops[idx][0][0]
place = raw(arr[0])  # "Graz, Austria "
kern = float(arr[1])  # the small kern LibreOffice wrote between the pieces
if decode(place).strip() != "Graz, Austria":
    sys.exit(f"unexpected contact line start: {decode(place)!r}")

sep_email = encode("· " + EMAIL + " · ")
ops[idx] = ([ArrayObject([ByteStringObject(place), FloatObject(kern), ByteStringObject(sep_email)])], b"TJ")

# x positions (PDF units) of the email address and the website
x_email = x0 + width(place, kern) + width(encode("· "))
x_email_end = x_email + width(encode(EMAIL))
x_site = x0 + width(place, kern) + width(sep_email)
site_codes = encode(SITE)
x_site_end = x_site + width(site_codes)

# the website, in the link colour, as its own text object right after the contact line
new_ops = [
    ([], b"q"),
    ([FloatObject(c) for c in LINK_RGB], b"rg"),
    ([], b"BT"),
    ([FloatObject(round(x_site, 3)), FloatObject(y0)], b"Td"),
    ([NameObject(FONT), FloatObject(SIZE)], b"Tf"),
    ([ByteStringObject(site_codes)], b"Tj"),
    ([], b"ET"),
    ([], b"Q"),
]
ops[end + 1 : end + 1] = new_ops
page.replace_contents(cs)

# clickable areas, same height as the existing link annotations of the CV
box = (y0 - 2.5, y0 + 10)
for x1, x2, url in ((x_email, x_email_end, f"mailto:{EMAIL}"), (x_site, x_site_end, SITE_URL)):
    w.add_annotation(page_number=0, annotation=Link(rect=(round(x1, 3), box[0], round(x2, 3), box[1]), url=url, border=[0, 0, 0]))

# --- photo: the site portrait in the frame of the old one ---
img = next(v.get_object() for v in page["/Resources"]["/XObject"].values() if v.get_object().get("/Subtype") == "/Image")
fw, fh = int(img["/Width"]), int(img["/Height"])
src = Image.open(os.path.join(ROOT, "assets", "originals", "portrait.jpg")).convert("RGB")
W, H = src.size
cw = round(H * fw / fh)
cx = round(W * 0.49)
left = max(0, min(W - cw, cx - cw // 2))
pic = src.crop((left, 0, left + cw, H)).resize((fw, fh), Image.LANCZOS)
buf = io.BytesIO()
pic.save(buf, "JPEG", quality=90, optimize=True)
img._data = buf.getvalue()
img[NameObject("/Length")] = NumberObject(len(img._data))

w.write(OUT)

# --- checks on the written file ---
check = PdfReader(OUT)
text = check.pages[0].extract_text()
line = next(l for l in text.splitlines() if "@" in l)
assert EMAIL in line and SITE in line.replace(EMAIL, ""), line
assert "+43" not in text and "664" not in text, "phone number still in the text"
for num in range(1, int(check.trailer["/Size"])):
    try:
        o = check.get_object(num)
    except Exception:
        continue
    if hasattr(o, "get_data"):
        try:
            d = o.get_data()
        except Exception:
            continue
        assert b"aon" + b".at" not in d, "old address still in a stream"
uris = [a.get_object()["/A"]["/URI"] for a in check.pages[0]["/Annots"] if "/A" in a.get_object()]
print("contact line:", line)
print("links:", uris)
print("written:", OUT)

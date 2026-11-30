"""Prepares the portrait: crops the studio photo to 4:5 around the face.

Reads assets/originals/portrait.jpg (square studio shot, 960 x 960, neutral
light, so no colour correction is needed) and writes public/about/portrait.jpg
plus a smaller public/about/portrait-480.jpg. The original is never enlarged.
Usage: python -I scripts/prepare-portrait.py
"""
import os
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
im = Image.open(os.path.join(ROOT, "assets", "originals", "portrait.jpg")).convert("RGB")

# 4:5 at full height; the face sits slightly right of the middle (nose at ~49 %).
w, h = im.size
cw = round(h * 4 / 5)
cx = round(w * 0.49)
left = max(0, min(w - cw, cx - cw // 2))
im = im.crop((left, 0, left + cw, h))

out = os.path.join(ROOT, "public", "about", "portrait.jpg")
im.save(out, "JPEG", quality=86, optimize=True, progressive=True)
im.resize((480, 600), Image.LANCZOS).save(out.replace("portrait.jpg", "portrait-480.jpg"), "JPEG", quality=84, optimize=True, progressive=True)
print(im.size)

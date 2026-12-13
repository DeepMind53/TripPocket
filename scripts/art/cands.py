"""참고 사진 후보 시트. 사용: python cands.py <cc> <out.png> id id ..."""
import sys
from pathlib import Path
from PIL import Image, ImageDraw

cc, out, ids = sys.argv[1], sys.argv[2], sys.argv[3:]
S = 110
im = Image.new("RGB", (S * 4 + 130, len(ids) * S), "white")
d = ImageDraw.Draw(im)
for r, i in enumerate(ids):
    d.text((2, r * S + 40), i, fill="black")
    for k in range(4):
        try:
            t = Image.open(Path("D:/tools/art-refs") / cc / f"{i}-r{k}.jpg").convert("RGB")
            t.thumbnail((S - 4, S - 4))
            im.paste(t, (130 + k * S, r * S))
        except Exception:
            pass
im.save(out)

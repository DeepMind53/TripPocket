"""검토용 시트: 실물·스케치를 나란히, 아래에 번호. 사용: python sheet.py <cc> <out.png> [시작] [개수]"""
import sys
from pathlib import Path
from PIL import Image, ImageDraw

cc, out = sys.argv[1], sys.argv[2]
start, count = (int(sys.argv[3]), int(sys.argv[4])) if len(sys.argv) > 4 else (0, 40)
root = Path("D:/tools/art-out") / cc
ids = sorted(p.stem for p in (root / "photo").glob("*.png"))[start:start + count]
S, COLS = 112, 5
rows = (len(ids) + COLS - 1) // COLS
im = Image.new("RGB", (COLS * (S * 2 + 6), rows * (S + 14)), "white")
d = ImageDraw.Draw(im)
for i, sid in enumerate(ids):
    x, y = (i % COLS) * (S * 2 + 6), (i // COLS) * (S + 14)
    for j, kind in enumerate(("photo", "sketch")):
        f = root / kind / f"{sid}.png"
        if f.exists():
            im.paste(Image.open(f).resize((S, S)), (x + j * S, y))
    d.text((x + 2, y + S), sid, fill="black")
im.save(out)
print(len(ids))

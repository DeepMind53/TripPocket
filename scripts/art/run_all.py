"""여행 그림 전체 생성 (밤새 혼자 돌도록). FastSD CPU 가상환경 파이썬으로 실행.

사용: D:/tools/fastsdcpu/env/Scripts/python.exe scripts/art/run_all.py KR JP TW CN ...
나라마다:
  1) refs.py로 참고 사진 받기 (D:/tools/art-refs/<cc>)
  2) 실물(photo): 참고 사진을 밑그림으로 strength 0.3 → D:/tools/art-out/<cc>/photo/<id>.png
  3) 스케치(sketch): 실물에 연필선 필터 + strength 0.22 다듬기 → D:/tools/art-out/<cc>/sketch/<id>.png
- 참고 사진은 picks.json({id: "r2"})에 고른 것이 있으면 그것, 없으면 r0.
- 이미 만든 파일은 건너뛴다 (멈춘 뒤 다시 돌리면 이어서 한다).
"""
import json, subprocess, sys, time
from pathlib import Path

import cv2
import numpy as np
from PIL import Image
from optimum.intel import OVStableDiffusionImg2ImgPipeline

HERE = Path(__file__).parent
sys.path.insert(0, str(HERE))
import style  # noqa: E402

MODEL = "rupeshs/LCM-dreamshaper-v7-openvino"
SIZE = 384
REFS = Path("D:/tools/art-refs")
OUT = Path("D:/tools/art-out")
PHOTO = "beautiful professional photograph, vivid natural colors, sharp focus, faithful to the real place"
SKETCH = "pencil sketch drawing, graphite lines, cross hatching, light watercolor tint, on white paper"


def square(f):
    """가로 사진은 가운데를 정사각형으로 자르고(없는 연못이 생기지 않게), 세로 사진은 거울 패딩으로 채운다."""
    im = Image.open(f).convert("RGB")
    w, h = im.size
    if w >= h:
        s = h
        im = im.crop(((w - s) // 2, 0, (w - s) // 2 + s, s))
        return im.resize((SIZE, SIZE), Image.LANCZOS)
    fit = im.copy()
    fit.thumbnail((SIZE, SIZE), Image.LANCZOS)
    l, t = (SIZE - fit.width) // 2, (SIZE - fit.height) // 2
    a = cv2.copyMakeBorder(np.asarray(fit), t, SIZE - fit.height - t, l, SIZE - fit.width - l, cv2.BORDER_REFLECT)
    soft = cv2.GaussianBlur(a, (0, 0), 6)
    m = np.ones((SIZE, SIZE), np.float32)
    m[t:t + fit.height, l:l + fit.width] = 0
    m = cv2.GaussianBlur(m, (0, 0), 3)[..., None]
    return Image.fromarray((a * (1 - m) + soft * m).astype(np.uint8))


def items(data):
    yield from data["country"]["items"]
    for lst in data["cities"].values():
        yield from lst


def main():
    pipe = None
    for cc in sys.argv[1:]:
        src = HERE / "subjects" / f"{cc}.json"
        refs = REFS / cc.lower()
        subprocess.run(["python", "-I", str(HERE / "refs.py"), str(src), str(refs), "--max", "4"], check=False)
        data = json.loads(src.read_text(encoding="utf-8"))
        picks_f = HERE / "subjects" / f"{cc}.picks.json"
        picks = json.loads(picks_f.read_text(encoding="utf-8")) if picks_f.exists() else {}
        (OUT / cc.lower() / "photo").mkdir(parents=True, exist_ok=True)
        (OUT / cc.lower() / "sketch").mkdir(parents=True, exist_ok=True)
        for it in items(data):
            ref = refs / f"{it['id']}-{picks.get(it['id'], 'r0')}.jpg"
            pf = OUT / cc.lower() / "photo" / f"{it['id']}.png"
            sf = OUT / cc.lower() / "sketch" / f"{it['id']}.png"
            if not ref.exists() or (pf.exists() and sf.exists()):
                continue
            if pipe is None:
                pipe = OVStableDiffusionImg2ImgPipeline.from_pretrained(MODEL, ov_config={"CACHE_DIR": ""})
                pipe.reshape(batch_size=-1, height=SIZE, width=SIZE, num_images_per_prompt=1)
                pipe.compile()
            t = time.time()
            try:
                make(pipe, it, ref, pf, sf)
            except Exception as e:  # 깨진 사진 등: 건너뛰고 계속
                print(cc, it["id"], "ERR", e, flush=True)
                continue
            print(cc, it["id"], f"{time.time() - t:.0f}s", flush=True)


def make(pipe, it, ref, pf, sf):
    if not pf.exists():
        img = pipe(prompt=f"{PHOTO}, {it['subject']}", image=square(ref), strength=0.3,
                   num_inference_steps=8, guidance_scale=1.0).images[0]
        img.save(pf)
    base = cv2.imread(str(pf))
    sk = Image.fromarray(cv2.cvtColor(style.sketch(base), cv2.COLOR_BGR2RGB))
    img = pipe(prompt=f"{SKETCH}, {it['subject']}", image=sk, strength=0.22,
               num_inference_steps=8, guidance_scale=1.0).images[0]
    img.save(sf)


if __name__ == "__main__":
    main()

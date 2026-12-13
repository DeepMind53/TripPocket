"""참고 사진을 밑그림으로 그림 만들기 (FastSD CPU 가상환경 파이썬으로 실행).

사용: python gen_i2i.py <subjects.json> <refs_dir> <out_dir> <id=ref파일,...> [--strength 0.55] [--n 2]
- 사진을 가운데 정사각형으로 잘라 384px로 줄인 뒤, 소재의 그림체(style)로 다시 그린다.
- strength가 클수록 사진에서 멀어지고 그림 느낌이 강해진다.
"""
import json, sys, time
from pathlib import Path
import cv2
import numpy as np
from PIL import Image
from optimum.intel import OVStableDiffusionImg2ImgPipeline

MODEL = "rupeshs/LCM-dreamshaper-v7-openvino"
SIZE = 384
STYLE = {
    "oil": "oil painting, visible thick brush strokes, rich colors, impressionist, canvas texture",
    "watercolor": "watercolor painting, soft washes, paper texture, delicate ink lines",
    "anime": "anime background art, ghibli style, clean shapes, vivid colors, soft lighting",
    "sketch": "pencil sketch drawing, graphite lines, cross hatching, light watercolor tint, on white paper",
    "photo": "beautiful professional photograph, vivid natural colors, sharp focus",
}


KOREA = "Korean traditional architecture and culture, faithful to the real place,"


def opt(name, default):
    return type(default)(sys.argv[sys.argv.index(name) + 1]) if name in sys.argv else default


def square(f):
    """잘라내지 않고 정사각형에 넣는다 (탑·석상 꼭대기가 잘리지 않게). 빈 곳은 흐린 확대본으로 채운다."""
    im = Image.open(f).convert("RGB")
    fit = im.copy()
    fit.thumbnail((SIZE, SIZE), Image.LANCZOS)
    x, y = (SIZE - fit.width) // 2, (SIZE - fit.height) // 2
    # 빈 곳은 사진을 거울처럼 뒤집어 이어 붙인 뒤 흐린다 (하늘·땅 결이 자연스럽게 이어지게)
    f = np.asarray(fit)
    l, t = x, y
    a = cv2.copyMakeBorder(f, t, SIZE - fit.height - t, l, SIZE - fit.width - l, cv2.BORDER_REFLECT)
    soft = cv2.GaussianBlur(a, (0, 0), 6)
    mask = np.ones((SIZE, SIZE), np.float32)
    mask[t:t + fit.height, l:l + fit.width] = 0
    mask = cv2.GaussianBlur(mask, (0, 0), 3)[..., None]
    a = (a * (1 - mask) + soft * mask).astype(np.uint8)
    return Image.fromarray(a)


def main():
    pos = [a for i, a in enumerate(sys.argv[1:], 1) if not a.startswith("--") and not sys.argv[i - 1].startswith("--")]
    src, refs, out, picks = Path(pos[0]), Path(pos[1]), Path(pos[2]), pos[3]
    strength, n = opt("--strength", 0.55), opt("--n", 2)
    style = opt("--style", "")  # 2단계: 실물에 가깝게 만든 그림을 다른 그림체로 바꿀 때
    out.mkdir(parents=True, exist_ok=True)
    data = json.loads(src.read_text(encoding="utf-8"))
    by_id = {it["id"]: it for it in data["country"]["items"]}
    for lst in data["cities"].values():
        by_id.update({it["id"]: it for it in lst})
    t0 = time.time()
    pipe = OVStableDiffusionImg2ImgPipeline.from_pretrained(MODEL, ov_config={"CACHE_DIR": ""})
    pipe.reshape(batch_size=-1, height=SIZE, width=SIZE, num_images_per_prompt=1)
    pipe.compile()
    print(f"load {time.time() - t0:.0f}s", flush=True)
    for pick in picks.split(","):
        sid, ref = pick.split("=")
        it = by_id[sid]
        init = square(refs / ref)
        prompt = f"{STYLE[style or it['style']]}, {it['subject']}, {KOREA if src.stem == 'KR' else ''} beautiful, highly detailed"
        for k in range(n):
            f = out / f"{sid}{'-' + style if style else ''}-{k}.png"
            if f.exists():
                continue
            t = time.time()
            img = pipe(prompt=prompt, image=init, strength=strength, num_inference_steps=8,
                       guidance_scale=1.0).images[0]
            img.save(f)
            print(f"{f.name} {time.time() - t:.0f}s", flush=True)


if __name__ == "__main__":
    main()

"""여행 그림 일괄 생성 (FastSD CPU의 가상환경 파이썬으로 실행).

사용: D:/tools/fastsdcpu/env/Scripts/python.exe scripts/art/gen.py <subjects.json> <out_dir> [id,id,...] [--n 2]
- 모델은 한 번만 불러오고 소재마다 시드를 바꿔 n장 만든다.
- 이미 있는 파일은 건너뛴다 (중단 후 이어하기).
"""
import json, sys, time
from pathlib import Path
from optimum.intel import OVStableDiffusionPipeline

MODEL = "rupeshs/LCM-dreamshaper-v7-openvino"
STYLE = {
    "oil": "oil painting, visible thick brush strokes, rich colors, impressionist, canvas texture",
    "watercolor": "watercolor painting, soft washes, paper texture, delicate ink lines, pastel tones",
    "anime": "anime background art, studio ghibli style, clean shapes, vivid colors, soft lighting",
    "photo": "professional photograph, realistic, natural light, sharp focus, shallow depth of field",
}
TAIL = "centered composition, single subject, beautiful, highly detailed"


def items(data):
    for it in data["country"]["items"]:
        yield it
    for lst in data["cities"].values():
        yield from lst


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    n = int(sys.argv[sys.argv.index("--n") + 1]) if "--n" in sys.argv else 2
    if "--n" in sys.argv:
        args.remove(str(n))
    src, out = Path(args[0]), Path(args[1])
    only = set(args[2].split(",")) if len(args) > 2 else None
    out.mkdir(parents=True, exist_ok=True)
    data = json.loads(src.read_text(encoding="utf-8"))
    todo = [it for it in items(data) if not only or it["id"] in only]
    t0 = time.time()
    pipe = OVStableDiffusionPipeline.from_pretrained(MODEL, ov_config={"CACHE_DIR": ""})
    pipe.reshape(batch_size=-1, height=384, width=384, num_images_per_prompt=1)
    pipe.compile()
    print(f"load {time.time() - t0:.0f}s", flush=True)
    for it in todo:
        for k in range(n):
            f = out / f"{it['id']}-{k}.png"
            if f.exists():
                continue
            t = time.time()
            prompt = f"{STYLE[it['style']]}, {it['subject']}, {TAIL}"
            img = pipe(prompt=prompt, width=384, height=384, num_inference_steps=4,
                       guidance_scale=1.0, generator=None).images[0]
            img.save(f)
            print(f"{f.name} {time.time() - t:.0f}s", flush=True)


if __name__ == "__main__":
    main()

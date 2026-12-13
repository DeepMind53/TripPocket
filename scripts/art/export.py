"""만든 그림을 앱으로 내보내기 (FastSD 가상환경 파이썬: Pillow WebP 필요).

사용: python export.py KR JP TW CN ...
- 실물·스케치가 둘 다 있는 소재만: apps/web/public/art/<code>-p.<hash>.webp, -s.<hash>.webp (160px)
- code = 소재 id의 sha1 앞 7자리 (다시 만들어도 같은 code, 파일 내용이 바뀌면 hash만 바뀐다 → 서비스 워커 저장본이 낡지 않음)
- apps/web/src/shared/art/pics.ts 를 새로 쓴다 (도시·나라별 그림 목록)
"""
import hashlib, io, json, sys
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
SUBJ = ROOT / "scripts/art/subjects"
PUB = ROOT / "apps/web/public/art"
TS = ROOT / "apps/web/src/shared/art/pics.ts"
OUT = Path("D:/tools/art-out")
PX = 160


def webp(png):
    im = Image.open(png).convert("RGB").resize((PX, PX), Image.LANCZOS)
    b = io.BytesIO()
    im.save(b, "WEBP", quality=72, method=6)
    return b.getvalue()


def main():
    PUB.mkdir(parents=True, exist_ok=True)
    keep = set()
    pics, city, country, credits = {}, {}, {}, []
    for cc in sys.argv[1:]:
        d = json.loads((SUBJ / f"{cc}.json").read_text(encoding="utf-8"))
        groups = [("*", d["country"]["items"])] + list(d["cities"].items())
        for key, lst in groups:
            for it in lst:
                p = OUT / cc.lower() / "photo" / f"{it['id']}.png"
                s = OUT / cc.lower() / "sketch" / f"{it['id']}.png"
                if not (p.exists() and s.exists()):
                    continue
                code = hashlib.sha1(f"{cc}:{it['id']}".encode()).hexdigest()[:7]
                bp, bs = webp(p), webp(s)
                h = hashlib.sha1(bp + bs).hexdigest()[:6]
                for v, b in (("p", bp), ("s", bs)):
                    f = PUB / f"{code}-{v}.{h}.webp"
                    f.write_bytes(b)
                    keep.add(f.name)
                pics[code] = [it["name"], h]
                picks_f = SUBJ / f"{cc}.picks.json"
                pk = json.loads(picks_f.read_text(encoding="utf-8")) if picks_f.exists() else {}
                ref = f"{it['id']}-{pk.get(it['id'], 'r0')}.jpg"
                meta = Path("D:/tools/art-refs") / cc.lower() / f"{it['id']}.json"
                src = next((m for m in json.loads(meta.read_text(encoding="utf-8")) if m["file"] == ref), None) if meta.exists() else None
                if src:
                    credits.append(f"{it['name']} ({code}) — {src['artist'] or '작가 미상'}, {src['license']}, {src['page']}")
                (country.setdefault(cc, []) if key == "*" else city.setdefault(key, [])).append(code)
    (PUB / "credits.txt").write_text(
        "트립포켓 여행 그림 참고 사진 출처\n그림은 아래 사진을 밑그림으로 다시 그렸어요 (원본을 바꿔 만든 그림)\n\n" + "\n".join(credits) + "\n",
        encoding="utf-8")
    for f in PUB.glob("*.webp"):
        if f.name not in keep:
            f.unlink()
    j = lambda o: json.dumps(o, ensure_ascii=False, separators=(",", ":"))
    TS.write_text(
        "// 만든 파일: scripts/art/export.py (직접 고치지 않는다)\n"
        "// 여행 그림 (실물·스케치): code → [이름, 파일 hash]. 파일은 public/art/<code>-<p|s>.<hash>.webp\n"
        f"export const PICS: Record<string, readonly [string, string]> = {j(pics)};\n\n"
        f"export const CITY_PICS: Record<string, readonly string[]> = {j(city)};\n\n"
        f"export const COUNTRY_PICS: Record<string, readonly string[]> = {j(country)};\n",
        encoding="utf-8",
    )
    total = sum(f.stat().st_size for f in PUB.glob("*.webp"))
    print(len(pics), "pics", f"{total / 1024:.0f}KB")


if __name__ == "__main__":
    main()

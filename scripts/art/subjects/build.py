"""짧은 목록(<CC>.txt)을 subjects/<CC>.json 으로 바꾼다.

한 줄: 도시id|이름|영어 묘사|영어 검색어   (도시id 자리에 '*'이면 나라 소재)
검색어는 '도시 한국어 이름 + 소재 이름'(한국어)과 영어 검색어 둘 다 쓴다.
사용: python -I build.py JP   (WORLD.txt 한 줄: CC|도시id|이름|영어 묘사|영어 검색어)
"""
import json, sys
from pathlib import Path

here = Path(__file__).parent
names = json.loads((here / "city-names.json").read_text(encoding="utf-8"))


def lines(cc):
    """<CC>.txt 가 있으면 그것, 없으면 WORLD.txt 에서 'CC|' 로 시작하는 줄."""
    f = here / f"{cc}.txt"
    if f.exists():
        return [l for l in f.read_text(encoding="utf-8").splitlines() if l.strip() and not l.startswith("#")]
    w = (here / "WORLD.txt").read_text(encoding="utf-8").splitlines()
    return [l.split("|", 1)[1] for l in w if l.startswith(cc + "|")]


cc = sys.argv[1]
out = {"country": {"cc": cc, "items": []}, "cities": {}}
seen = set()
for line in lines(cc):
    city, name, subject, ref = [x.strip() for x in line.split("|")]
    base = cc.lower() if city == "*" else city
    n = 0
    while f"{base}-{n}" in seen:
        n += 1
    sid = f"{base}-{n}"
    seen.add(sid)
    ko = name if city == "*" else f"{names[city]} {name}"
    it = {"id": sid, "name": name, "subject": subject, "style": "photo", "ref": f"{ko}|{ref}"}
    if city == "*":
        out["country"]["items"].append(it)
    else:
        out["cities"].setdefault(city, []).append(it)
(here / f"{cc}.json").write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8")
print(cc, len(out["country"]["items"]), sum(len(v) for v in out["cities"].values()))

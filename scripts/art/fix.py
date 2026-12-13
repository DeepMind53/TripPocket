"""검토 결과 반영: 고른 참고 사진(picks)과 바꾼 검색어(requery)를 적고, 다시 만들 그림을 지운다.
사용: python -I fix.py <CC> '<json {"picks":{id:"r2"},"q":{id:"검색어|English"}}>'"""
import glob, json, os, sys
from pathlib import Path

cc, arg = sys.argv[1], json.loads(sys.argv[2])
here = Path(__file__).parent / "subjects"
pf = here / f"{cc}.picks.json"
picks = json.loads(pf.read_text(encoding="utf-8")) if pf.exists() else {}
picks.update(arg.get("picks", {}))
pf.write_text(json.dumps(picks, indent=1), encoding="utf-8")
q = arg.get("q", {})
if q:
    sf = here / f"{cc}.json"
    d = json.loads(sf.read_text(encoding="utf-8"))
    for it in d["country"]["items"] + [i for l in d["cities"].values() for i in l]:
        if it["id"] in q:
            it["ref"] = q[it["id"]]
    sf.write_text(json.dumps(d, ensure_ascii=False, indent=1), encoding="utf-8")
    # 검색어 바꾼 소재는 txt에도 남지 않으니 json이 기준 (build.py 다시 돌리면 덮어쓰므로 주의)
low = cc.lower()
for sid in list(arg.get("picks", {})) + list(q):
    for k in ("photo", "sketch"):
        f = f"D:/tools/art-out/{low}/{k}/{sid}.png"
        if os.path.exists(f):
            os.remove(f)
    if sid in q:
        picks.pop(sid, None)
        for f in glob.glob(f"D:/tools/art-refs/{low}/{sid}-r*") + glob.glob(f"D:/tools/art-refs/{low}/{sid}.json"):
            os.remove(f)
pf.write_text(json.dumps(picks, indent=1), encoding="utf-8")
print(cc, len(arg.get("picks", {})), len(q))

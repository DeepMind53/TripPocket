"""참고 사진 후보 받기 (위키미디어 공용, 사용 허락이 자유로운 것만).

사용: python -I scripts/art/refs.py <subjects.json> <out_dir> [id,id,...]
- 소재마다 `ref` 검색어로 찾고, 라이선스가 PD·CC0·CC BY인 사진만 최대 3장 받는다 (CC BY-SA 등은 건너뜀).
- 받은 사진의 출처·라이선스는 <out_dir>/<id>.json 에 적는다 (CC BY는 앱에 출처 표기 필요).
"""
import json, os, re, sys, time, urllib.parse, urllib.request

UA = {"User-Agent": "trip-art-reference/1.0 (drawing reference)"}
OK = re.compile(r"^(public domain|pd|cc0|cc by \d|cc-by-\d)", re.I)


def get(url):
    for i in range(4):
        try:
            return urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=30).read()
        except Exception as e:  # 429 등은 쉬었다 다시
            if i == 3:
                raise
            time.sleep(10 * (i + 1))


def items(data):
    yield from data["country"]["items"]
    for lst in data["cities"].values():
        yield from lst


def main():
    pos = [a for i, a in enumerate(sys.argv[1:], 1) if not a.startswith("--") and sys.argv[i - 1] != "--max"]
    src, out = pos[0], pos[1]
    only = set(pos[2].split(",")) if len(pos) > 2 else None
    force = "--force" in sys.argv
    cap = int(sys.argv[sys.argv.index("--max") + 1]) if "--max" in sys.argv else (8 if force else 3)
    os.makedirs(out, exist_ok=True)
    data = json.load(open(src, encoding="utf-8"))
    for it in items(data):
        if only and it["id"] not in only:
            continue
        meta_f = os.path.join(out, it["id"] + ".json")
        if os.path.exists(meta_f) and not force and json.load(open(meta_f, encoding="utf-8")):
            continue
        try:
            got = fetch(it, out, cap)
        except Exception as e:  # 한 소재가 실패해도 나머지는 계속
            print(it["id"], "ERR", e, flush=True)
            continue
        json.dump(got, open(meta_f, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
        print(it["id"], len(got), flush=True)
        time.sleep(3)


def openverse(it, out, got, cap):
    """위키미디어에 자유 라이선스 사진이 없으면 Openverse(CC0·CC BY·공유 저작물)에서 찾는다."""
    q = it["ref"].split("|")[-1]
    api = "https://api.openverse.org/v1/images/?" + urllib.parse.urlencode(
        {"q": q, "license": "cc0,by,pdm", "page_size": 10, "mature": "false"})
    for r in json.loads(get(api)).get("results", []):
        u = r.get("thumbnail") or r.get("url")
        if not u:
            continue
        time.sleep(2)
        try:
            data = get(u)
        except Exception:
            continue
        f = f"{it['id']}-r{len(got)}.jpg"
        open(os.path.join(out, f), "wb").write(data)
        got.append({"file": f, "page": r.get("foreign_landing_url"), "license": f"{r.get('license', '').upper()} {r.get('license_version') or ''}".strip(),
                    "artist": r.get("creator") or ""})
        if len(got) == cap:
            break


def fetch(it, out, cap):
        pages = []
        for q in it["ref"].split("|"):  # 검색어 여러 개: "제주 돌하르방|Dol hareubang Jeju"
            api = "https://commons.wikimedia.org/w/api.php?" + urllib.parse.urlencode({
                "action": "query", "format": "json", "generator": "search", "gsrsearch": q + " filetype:bitmap",
                "gsrnamespace": 6, "gsrlimit": 30, "prop": "imageinfo", "iiprop": "url|extmetadata", "iiurlwidth": 640})
            pages += sorted(json.loads(get(api)).get("query", {}).get("pages", {}).values(), key=lambda p: p.get("index", 99))
        got = []
        for pg in pages:
            ii = pg.get("imageinfo", [{}])[0]
            em = ii.get("extmetadata", {})
            lic = em.get("LicenseShortName", {}).get("value", "")
            u = ii.get("thumburl", "")
            if not OK.match(lic) or "-sa" in lic.lower() or " sa" in lic.lower() or not u:
                continue
            time.sleep(2)
            f = f"{it['id']}-r{len(got)}.jpg"
            open(os.path.join(out, f), "wb").write(get(u))
            artist = re.sub(r"<[^>]+>", "", em.get("Artist", {}).get("value", "")).strip()
            got.append({"file": f, "page": ii.get("descriptionurl"), "license": lic, "artist": artist})
            if len(got) == cap:
                break
        if not got:
            openverse(it, out, got, cap)
        return got


if __name__ == "__main__":
    main()

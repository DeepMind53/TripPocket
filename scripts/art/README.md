# 여행 그림 만들기 (실험실 `tripArt`)

2026-12-13 사용자 요청: 도시·나라 특징을 먼저 정리하고, 참고 사진을 고른 뒤, 그림 생성 도구로 실제 사진과 비슷하게 그린다.

- 도시마다 3개 이상, 나라마다 6개 이상
- 그림체는 소재에 맞춰 고른다: 유화(oil)·애니메이션(anime)·수채(watercolor)·실사(photo)

## 순서

1. **특징 정리**: `subjects/<나라코드>.json`
   - 도시·나라마다 명소·문화재·음식·특산품·자연을 적는다.
   - 항목: `id`, `name`(한국어), `subject`(영어 묘사), `style`, `ref`(참고 사진 검색어)
2. **참고 사진 고르기**: 위키미디어 공용에서 찾아 특징이 잘 보이는 사진을 고른다.
   - 사진 주소는 `ref.url`에 적는다.
   - `refs.py`가 PD·CC0·CC BY 사진만 받아 출처를 `<id>.json`에 남긴다 (CC BY-SA 제외).
   - 사진을 밑그림(img2img)으로 쓴다 (2026-12-13 사용자 결정: 글 설명만으로는 작은 모델이 한국 명소를 못 그림).
3. **생성**: 이 컴퓨터의 FastSD CPU(`D:\tools\fastsdcpu`, 무료·오픈소스)로 만든다.
   - `gen_i2i.py` (384px, 장당 약 40초). strength 0.45~0.6: 낮을수록 사진에 가깝다.
   - 모델 `rupeshs/LCM-dreamshaper-v7-openvino`; 캐시의 model_index.json에서 CLIPFeatureExtractor→CLIPImageProcessor로 고쳐 둠.
   - 결과 `D:\tools\art-out\<cc>`, 참고 사진 `D:\tools\art-refs\<cc>`.
   - 소재마다 2~4장을 만들어 잘 나온 것을 고른다.
   - 모델은 상업적 사용이 허용되는 것만 쓴다.
4. **앱에 넣기**: 작은 WebP로 줄여 `apps/web/public/art/`에 둔다. 고를 때만 받는다(첫 화면 크기 밖).

## 진행 상황 (2026-12-13 사용자 결정)

- 그림은 **실물(photo)과 스케치(sketch) 두 가지**, 그림 고를 때 둘 중 하나를 고른다.
- 순서: KR → JP → TW → CN, 그다음 나머지 나라 (`subjects/<CC>.txt` → `python -I subjects/build.py <CC>`).
- 밤새 도는 작업: `run_all.py KR JP TW CN` (Claude와 따로 도는 프로세스, 로그 `D:\tools\art-logs\run.log`).
  - 결과 `D:\tools\art-out\<cc>\photo|sketch\<id>.png`; 참고 사진이 틀리면 `subjects/<CC>.picks.json`에 `{id: "r2"}`로 바꾸고 그 파일 두 개를 지운 뒤 다시 돌린다.
- [x] 특징 정리: KR(7+150), JP·TW·CN(각 7+90)
- [ ] 참고 사진·생성: 1차(KR·JP·TW·CN) 거의 끝, 2차(빈 사진 다시 찾기 + 동남아 10개국)는 1차 끝나면 자동 시작 (`D:\tools\art-logs\next.ps1`, 로그 run2.log)
- [ ] 검토: `sheet.py`(결과)·`cands.py`(후보) 시트로 보고 `fix.py`로 반영. 1차 KR·JP·TW·CN(일부) 검토 끝, 2차 결과는 아직
- [x] 앱 연결 (커밋 전, 사용자 확인 대기): `export.py KR JP TW CN ...` → public/art + pics.ts + credits.txt, 고르기에 실물·스케치 단추
- [ ] 나머지 나라 특징 정리: 14개국 끝(WORLD.txt에 동남아까지), 남은 나라 MN NP KZ UZ AE QA TR MV GU MP US AU NZ FJ CA MX FR GB IT ES PT CZ AT HU DE CH NL DK IS GR HR

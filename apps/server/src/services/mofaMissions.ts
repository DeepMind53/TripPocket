import type { KoreanMission } from '@trippocket/shared';
import { guardApi, trackApi } from './apiUsage';
import { dataItems } from './publicInfo';

/**
 * 재외공관 연락처 (docs/34 §4.4 K6) — 외교부 재외공관 정보 (공공데이터포털 EmbassyService2).
 * 나라 코드만 보낸다. 나라마다 하루 한 번 받아 서버 메모리에 둔다 (공공 정보, 사용자 데이터 아님).
 * 2026-12-12 실제 응답 확인: 필드 embassy_kor_nm·embassy_ty_cd_nm·emblgbd_addr·tel_no·urgency_tel_no·embassy_lat·embassy_lng,
 * 정상 resultCode "0", 없는 나라는 빈 목록. 전화는 "(81) 92-771-0461"·"+81-3-…"·"(1) 671-647-6488/9"처럼 섞여 온다
 */
const URL_BASE = 'https://apis.data.go.kr/1262000/EmbassyService2/getEmbassyList2';
const DAY = 86_400_000;

const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
const coord = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/** 전화번호 모양 맞추기: "(81) 92-771-0461" → "+81-92-771-0461", "/9" 같은 덧번호는 뺀다 */
export function normalizeTel(raw: unknown): string {
  const first = str(raw).split(/[/,]/)[0]!.trim();
  if (!/\d/.test(first)) return '';
  return first
    .replace(/^\(?\+?(\d{1,3})\)\s*-?\s*/, '+$1-')
    .replace(/\s+/g, '-')
    .replace(/-{2,}/g, '-');
}

/** 대사관 먼저, 그다음 받은 순서 (외교부 분류 코드: 10 대사관, 20 총영사관 …) */
export function parseMissions(raw: unknown): KoreanMission[] {
  return dataItems(raw)
    .map((i, n) => ({
      n,
      cd: Number(str(i.embassy_ty_cd)) || 999,
      m: {
        name: str(i.embassy_kor_nm),
        type: str(i.embassy_ty_cd_nm),
        address: str(i.emblgbd_addr),
        tel: normalizeTel(i.tel_no),
        urgentTel: normalizeTel(i.urgency_tel_no),
        lat: coord(i.embassy_lat),
        lng: coord(i.embassy_lng),
      },
    }))
    .filter((x) => x.m.name)
    .sort((a, b) => a.cd - b.cd || a.n - b.n)
    .map((x) => x.m);
}

const cache = new Map<string, { at: number; value: KoreanMission[] }>();
export const resetMissionsCache = () => cache.clear();

/** 나라 하나의 공관 목록 (하루 캐시, 실패하면 지난 값, 없으면 throw) */
export async function koreanMissions(cc: string, key: string): Promise<KoreanMission[]> {
  const hit = cache.get(cc);
  if (hit && Date.now() - hit.at < DAY) return hit.value;
  try {
    guardApi('mofa_missions');
    trackApi('mofa_missions');
    const q = `serviceKey=${encodeURIComponent(key)}&returnType=JSON&numOfRows=50&pageNo=1&cond[country_iso_alp2::EQ]=${cc}`;
    const res = await fetch(`${URL_BASE}?${q}`, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw new Error(`mofa_missions ${res.status}`);
    const value = parseMissions(await res.json());
    if (cache.size > 300) cache.delete(cache.keys().next().value!);
    cache.set(cc, { at: Date.now(), value });
    return value;
  } catch (e) {
    if (hit) return hit.value;
    throw e;
  }
}

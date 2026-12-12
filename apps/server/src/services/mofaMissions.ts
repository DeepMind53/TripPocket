import type { KoreanMission } from '@trippocket/shared';
import { guardApi, trackApi } from './apiUsage';
import { dataItems } from './publicInfo';

/**
 * 재외공관 연락처 (docs/34 §4.4 K6) — 외교부 재외공관 정보 (공공데이터포털 EmbassyService2)
 * + 국가·지역별 현지연락처 (LocalContactService2, 경찰·구급·병원 — 2026-12-12 활용신청 승인).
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

// ── 현지 연락처 (LocalContactService2) ──
// contact_remark는 엔티티로 한 번 감싼 HTML 덩어리 (2026-12-12 확인: 일본은 편집기 확장 프로그램 찌꺼기 <gdiv>까지 들어 있다).
// 화면에 HTML로 넣지 않고 글자로만 바꾼다
const ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
};
const decodeEntities = (s: string) =>
  s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e.startsWith('#')) {
      const n = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : Number(e.slice(1));
      return Number.isInteger(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : '';
    }
    return ENTITIES[e.toLowerCase()] ?? m;
  });
/** 안의 글자까지 버리는 태그 (스크립트·스타일·버튼, 확장 프로그램 찌꺼기 gdiv·ga) */
const SKIP_TAG = /^(script|style|head|title|button|gdiv|ga)$/i;
/** 줄을 바꾸는 태그 */
const BLOCK_TAG = /^(p|div|br|li|tr|h[1-6]|table|ul|ol|section)$/i;

/** HTML(엔티티로 감싼 것 포함) → 줄 단위 글자. 태그·속성은 모두 버린다 (순수 함수) */
export function htmlToText(raw: unknown): string {
  let s = str(raw);
  if (!/<[a-z]/i.test(s) && /&lt;/i.test(s)) s = decodeEntities(s);
  let out = '';
  let skip = 0;
  for (const part of s.split(/(<[^>]*>)/)) {
    const tag = /^<(\/?)([a-z][a-z0-9]*)/i.exec(part);
    if (tag) {
      const name = tag[2]!;
      if (SKIP_TAG.test(name)) {
        if (!part.endsWith('/>')) skip = Math.max(0, skip + (tag[1] ? -1 : 1));
      } else if (BLOCK_TAG.test(name)) out += '\n';
      else if (/^t[dh]$/i.test(name)) out += ' ';
      continue;
    }
    if (part.startsWith('<')) continue; // 주석·<!DOCTYPE> 같은 것
    if (skip === 0) out += part;
  }
  return decodeEntities(out)
    .split('\n')
    .map((l) => l.replace(/[\s\u200b]+/g, ' ').trim())
    .filter(Boolean)
    .join('\n')
    .slice(0, 6000);
}

/** 나라 하나의 현지 연락처 글 (없으면 빈 문자열) */
export function parseLocalContacts(raw: unknown): string {
  return dataItems(raw)
    .map((i) => htmlToText(i.contact_remark))
    .filter(Boolean)
    .join('\n');
}

const CONTACTS_BASE = 'https://apis.data.go.kr/1262000/LocalContactService2/getLocalContactList2';

const cache = new Map<string, { at: number; value: unknown }>();
export const resetMissionsCache = () => cache.clear();

/** 하루 캐시, 실패하면 지난 값, 없으면 throw */
async function cachedGet<T>(
  api: 'mofa_missions' | 'mofa_contacts',
  base: string,
  cc: string,
  key: string,
  parse: (raw: unknown) => T,
): Promise<T> {
  const id = `${api}:${cc}`;
  const hit = cache.get(id) as { at: number; value: T } | undefined;
  if (hit && Date.now() - hit.at < DAY) return hit.value;
  try {
    guardApi(api);
    trackApi(api);
    const q = `serviceKey=${encodeURIComponent(key)}&returnType=JSON&numOfRows=50&pageNo=1&cond[country_iso_alp2::EQ]=${cc}`;
    const res = await fetch(`${base}?${q}`, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw new Error(`${api} ${res.status}`);
    const value = parse(await res.json());
    if (cache.size > 600) cache.delete(cache.keys().next().value!);
    cache.set(id, { at: Date.now(), value });
    return value;
  } catch (e) {
    if (hit) return hit.value;
    throw e;
  }
}

/** 나라 하나의 공관 목록 */
export const koreanMissions = (cc: string, key: string): Promise<KoreanMission[]> =>
  cachedGet('mofa_missions', URL_BASE, cc, key, parseMissions);

/** 나라 하나의 현지 연락처 (경찰·구급·병원 등, 외교부 글 그대로) */
export const localContacts = (cc: string, key: string): Promise<string> =>
  cachedGet('mofa_contacts', CONTACTS_BASE, cc, key, parseLocalContacts);

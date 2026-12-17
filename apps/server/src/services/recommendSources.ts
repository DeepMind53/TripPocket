import type { AiCategory } from '@trippocket/shared';
import { guardApi, trackApi } from './apiUsage';
import { DATA_GO_KR, getDataGoKr, memo, okItems, str } from './dataGoKr';

/**
 * AI 추천 "정확도 높이기"의 확인용 출처 (2026-12-17 사용자 요청, docs/14 §6.1). 모두 무료.
 * - 한국관광공사 위치기반 관광정보 (국내, 축제와 같은 키): 근처 음식점·관광지 공식 목록
 * - Wikivoyage (해외, 영어 여행 백과, CC BY-SA): 근처 문서의 볼거리·먹거리·마실 곳 목록과 좌표
 * 기준 좌표는 사용자 위치가 아니라 추천 후보 가게의 좌표(공개 장소)를 쓴다 — 사용자 위치를 밖으로 보내지 않는다
 */

const round3 = (v: number) => Math.round(v * 1000) / 1000;

export interface NamedSpot {
  name: string;
  lat: number;
  lng: number;
}

/** 관광공사 콘텐츠 종류: 39 음식점, 12 관광지, 14 문화시설, 28 레포츠, 38 쇼핑 */
const TOUR_TYPES: Record<AiCategory, readonly string[]> = {
  food: ['39'],
  cafe: ['39'],
  play: ['12', '14', '28', '38'],
  custom: ['39', '12', '14', '28'],
};

/** 관광공사: 중심 5km 안 공식 목록 (같은 곳은 하루 보관) */
export function tourAround(
  at: { lat: number; lng: number },
  key: string,
  category: AiCategory,
): Promise<NamedSpot[]> {
  const lat = round3(at.lat);
  const lng = round3(at.lng);
  return memo(`tourAround:${category}:${lat},${lng}`, 1440, async () => {
    const out: NamedSpot[] = [];
    for (const type of TOUR_TYPES[category]) {
      const q = `serviceKey=${encodeURIComponent(key)}&MobileOS=ETC&MobileApp=TripPocket&_type=json&numOfRows=100&pageNo=1&arrange=E&mapX=${lng}&mapY=${lat}&radius=5000&contentTypeId=${type}`;
      const items = okItems(
        await getDataGoKr('tourapi', `${DATA_GO_KR}/B551011/KorService2/locationBasedList2?${q}`),
      );
      for (const i of items) {
        const name = str(i.title).slice(0, 80);
        const y = Number(str(i.mapy));
        const x = Number(str(i.mapx));
        if (name && Number.isFinite(y) && Number.isFinite(x) && y !== 0)
          out.push({ name, lat: y, lng: x });
      }
    }
    return out;
  });
}

const UA = 'TripPocket/1.0 (https://trippocket.day)';
const WV = 'https://en.wikivoyage.org/w/api.php';

/** Wikivoyage 목록 종류 → 추천 카테고리 */
const WV_TYPES: Record<AiCategory, readonly string[]> = {
  food: ['eat'],
  cafe: ['drink', 'eat'],
  play: ['see', 'do', 'buy'],
  custom: ['see', 'do', 'buy', 'eat', 'drink'],
};

export interface Listing extends NamedSpot {
  type: string;
}

/**
 * 위키 문서의 목록 틀 읽기: {{see | name=… | lat=… | long=…}} 또는 {{listing | type=see …}}.
 * 좌표가 없는 항목은 뺀다 (가게와 좌표로 맞춘다)
 */
export function parseListings(wikitext: string): Listing[] {
  const out: Listing[] = [];
  const re = /\{\{\s*(see|do|buy|eat|drink|sleep|go|listing)\s*\|((?:[^{}]|\{\{[^{}]*\}\})*)\}\}/gi;
  for (const m of wikitext.matchAll(re)) {
    // 안쪽 틀({{…}})은 지우고 | 로 나눈다
    const body = m[2]!.replace(/\{\{[^{}]*\}\}/g, '');
    const params = new Map<string, string>();
    for (const part of body.split('|')) {
      const eq = part.indexOf('=');
      if (eq > 0) params.set(part.slice(0, eq).trim().toLowerCase(), part.slice(eq + 1).trim());
    }
    const kind = m[1]!.toLowerCase();
    const type = kind === 'listing' ? (params.get('type') ?? '').toLowerCase() : kind;
    const name = (params.get('name') ?? '').replace(/\[\[|\]\]|'''?/g, '').slice(0, 80);
    const lat = Number(params.get('lat'));
    const lng = Number(params.get('long') ?? params.get('lon'));
    if (type && name && params.get('lat') && Number.isFinite(lat) && Number.isFinite(lng))
      out.push({ name, type, lat, lng });
  }
  return out;
}

async function wvGet(params: Record<string, string>): Promise<unknown> {
  guardApi('wikivoyage');
  trackApi('wikivoyage');
  const res = await fetch(`${WV}?${new URLSearchParams({ format: 'json', ...params })}`, {
    headers: { 'User-Agent': UA, Accept: 'application/json' },
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`wikivoyage ${res.status}`);
  return res.json();
}

/** 중심 10km 안 문서 2개의 목록 (문서는 하루 보관) */
export async function wikivoyageAround(
  at: { lat: number; lng: number },
  category: AiCategory,
): Promise<Listing[]> {
  const lat = round3(at.lat);
  const lng = round3(at.lng);
  const titles = await memo(`wvNear:${lat},${lng}`, 1440, async () => {
    const raw = (await wvGet({
      action: 'query',
      list: 'geosearch',
      gscoord: `${lat}|${lng}`,
      gsradius: '10000',
      gslimit: '2',
    })) as { query?: { geosearch?: { title?: unknown }[] } };
    return (raw.query?.geosearch ?? [])
      .map((g) => (typeof g.title === 'string' ? g.title : ''))
      .filter(Boolean);
  });
  const lists = await Promise.all(
    titles.map((title) =>
      memo(`wvPage:${title}`, 1440, async () => {
        const raw = (await wvGet({
          action: 'parse',
          page: title,
          prop: 'wikitext',
          formatversion: '2',
        })) as { parse?: { wikitext?: unknown } };
        const text = raw.parse?.wikitext;
        return typeof text === 'string' ? parseListings(text) : [];
      }).catch(() => [] as Listing[]),
    ),
  );
  const types = WV_TYPES[category];
  return lists.flat().filter((l) => types.includes(l.type));
}

/** "서울 성동구 아차산로9길 8" → "아차산로9길 8" (인허가 자료의 도로명주소와 맞출 부분) */
export function roadPart(address: string): string | null {
  const m = /([가-힣0-9]+(?:로|길))\s*(\d+(?:-\d+)?)/.exec(address);
  return m ? `${m[1]} ${m[2]}` : null;
}

/** 응답 항목에서 이름이 바뀔 수 있는 칸 찾기 (문서에 출력 항목이 없어 접미사로 찾는다) */
const field = (row: Record<string, unknown>, re: RegExp) => {
  const k = Object.keys(row).find((x) => re.test(x));
  return k ? str(row[k]) : '';
};

/** 영업상태: 01 영업/정상 · 02 휴업 · 03 폐업 · 04 취소·말소 (지방행정 인허가 공통 코드) */
export function isClosedRow(row: Record<string, unknown>): boolean {
  const code = field(row, /^(?!DTL_).*SALS_STTS_CD$/i);
  const name = field(row, /^(?!DTL_).*SALS_STTS_NM$/i);
  return code === '03' || code === '04' || /폐업|취소|말소/.test(name);
}

/**
 * 행정안전부 식품 인허가로 국내 가게가 문을 닫았는지 (2026-12-17 사용자 요청, docs/14 §6.1).
 * 도로명주소로 그 건물의 업소를 받아 이름이 맞는 것만 본다. 맞는 업소가 있고 모두 폐업·말소면 true,
 * 영업 중인 것이 하나라도 있거나 못 찾으면 false (모르면 빼지 않는다). 같은 가게는 하루 보관
 */
export function restaurantClosed(
  name: string,
  address: string,
  key: string,
  kind: 'general' | 'cafe',
  same: (a: string, b: string) => boolean,
): Promise<boolean> {
  const road = roadPart(address);
  if (!road) return Promise.resolve(false);
  const path = kind === 'cafe' ? 'rest_cafes' : 'general_restaurants';
  return memo(`mois:${path}:${road}:${name}`, 1440, async () => {
    const q = new URLSearchParams({
      serviceKey: key,
      pageNo: '1',
      numOfRows: '100',
      returnType: 'json',
      'cond[ROAD_NM_ADDR::LIKE]': road,
    });
    const rows = okItems(
      await getDataGoKr('mois_restaurants', `${DATA_GO_KR}/1741000/${path}/info?${q}`),
    ).filter((r) => {
      const n = field(r, /BPLC_NM$/i);
      return !!n && same(n, name);
    });
    return rows.length > 0 && rows.every(isClosedRow);
  });
}

import type { Db } from '../db/database';
import { guardApi, trackApi } from './apiUsage';
import { DATA_GO_KR, getDataGoKr, memo, okItems, str } from './dataGoKr';

/**
 * 실험실 2차 (2026-12-14 사용자 요청 "API를 더 활용"):
 * - tourNear: 한국관광공사 위치기반 관광정보(KorService2 locationBasedList2, 축제와 같은 서비스·키) — 일정 장소 근처 관광지·음식점
 * - wikiNear: 위키백과 좌표 검색(무료·키 없음) — 해외 일정 장소 근처 명소
 * - fxTrend: 서버에 쌓아 둔 수출입은행 고시 환율(외부 호출 없음) — 최근 2주
 * 받는 좌표는 일정 장소(사용자 위치 아님). 약 100m로 줄여 캐시 키로만 쓰고 저장·기록하지 않는다
 */
export interface NearPick {
  title: string;
  /** 관광지·음식점·문화시설 / 위키 문서 */
  kind: 'spot' | 'food' | 'culture' | 'wiki';
  meters: number;
  lat: number;
  lng: number;
  address?: string;
  url?: string;
}

const round3 = (v: number) => Math.round(v * 1000) / 1000;
const KTO_TYPES: Record<string, NearPick['kind']> = { '12': 'spot', '39': 'food', '14': 'culture' };

export function parseTourNear(raw: unknown): NearPick[] {
  return okItems(raw).flatMap((i) => {
    const kind = KTO_TYPES[str(i.contenttypeid)];
    const lat = Number(str(i.mapy));
    const lng = Number(str(i.mapx));
    const title = str(i.title).slice(0, 80);
    const address = str(i.addr1).slice(0, 120);
    if (!kind || !title || !Number.isFinite(lat) || !Number.isFinite(lng) || lat === 0) return [];
    return [
      {
        title,
        kind,
        meters: Math.round(Number(str(i.dist)) || 0),
        lat,
        lng,
        ...(address ? { address } : {}),
      },
    ];
  });
}

/** 국내 일정 장소 1km 안 관광지·음식점·문화시설, 종류마다 가까운 3곳 (같은 곳 근처는 하루 보관) */
export function tourNear(at: { lat: number; lng: number }, key: string): Promise<NearPick[]> {
  const lat = round3(at.lat);
  const lng = round3(at.lng);
  return memo(`tourNear:${lat},${lng}`, 1440, async () => {
    const out: NearPick[] = [];
    for (const type of Object.keys(KTO_TYPES)) {
      const q = `serviceKey=${encodeURIComponent(key)}&MobileOS=ETC&MobileApp=TripPocket&_type=json&numOfRows=4&pageNo=1&arrange=E&mapX=${lng}&mapY=${lat}&radius=1000&contentTypeId=${type}`;
      const list = parseTourNear(
        await getDataGoKr('tourapi', `${DATA_GO_KR}/B551011/KorService2/locationBasedList2?${q}`),
      );
      // 그 장소 자신(아주 가까운 같은 이름)은 앱이 거른다 — 여기서는 3곳만
      out.push(...list.slice(0, 3));
    }
    return out;
  });
}

const UA = 'TripPocket/1.0 (https://trippocket.day)';

export function parseWikiNear(raw: unknown, lang: 'ko' | 'en'): NearPick[] {
  const list = (raw as { query?: { geosearch?: unknown[] } }).query?.geosearch;
  if (!Array.isArray(list)) return [];
  return list.flatMap((g) => {
    const r = g as { title?: unknown; lat?: unknown; lon?: unknown; dist?: unknown };
    const title = typeof r.title === 'string' ? r.title.slice(0, 80) : '';
    const lat = Number(r.lat);
    const lng = Number(r.lon);
    if (!title || !Number.isFinite(lat) || !Number.isFinite(lng)) return [];
    return [
      {
        title,
        kind: 'wiki' as const,
        meters: Math.round(Number(r.dist) || 0),
        lat,
        lng,
        url: `https://${lang}.m.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, '_'))}`,
      },
    ];
  });
}

async function geosearch(lang: 'ko' | 'en', lat: number, lng: number): Promise<NearPick[]> {
  guardApi('wikipedia');
  trackApi('wikipedia');
  const res = await fetch(
    `https://${lang}.wikipedia.org/w/api.php?action=query&list=geosearch&gscoord=${lat}%7C${lng}&gsradius=1000&gslimit=6&format=json`,
    { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(10_000) },
  );
  if (!res.ok) throw new Error(`wikipedia ${res.status}`);
  return parseWikiNear(await res.json(), lang);
}

/** 해외 일정 장소 1km 안 위키백과 문서 — 한국어가 3개보다 적으면 영어로 채움, 최대 5 */
export function wikiNear(at: { lat: number; lng: number }): Promise<NearPick[]> {
  const lat = round3(at.lat);
  const lng = round3(at.lng);
  return memo(`wikiNear:${lat},${lng}`, 7 * 1440, async () => {
    const ko = await geosearch('ko', lat, lng);
    const list = ko.length >= 3 ? ko : [...ko, ...(await geosearch('en', lat, lng))];
    return list.slice(0, 5);
  });
}

/** 한 통화의 최근 고시 환율 (오래된 날부터, 최대 days개) — 원화 기준 값(fx_rates.rate 그대로) */
export function fxTrend(db: Db, currency: string, days = 14): { date: string; rate: number }[] {
  const rows = db
    .prepare('SELECT date, rate FROM fx_rates WHERE currency = ? ORDER BY date DESC LIMIT ?')
    .all(currency, days) as { date: string; rate: number }[];
  return rows.reverse();
}

import { COUNTRY_CURRENCY } from '@trippocket/shared';
import type { Db } from '../db/database';
import { guardApi, trackApi } from './apiUsage';
import { fxHistory } from './fxHistory';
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

/** 날짜별 보조 환율 (currency-api, jsDelivr) — 지난 날짜 파일은 바뀌지 않으니 한 번 받으면 서버 메모리에 둔다 */
const CDN_DAY = (date: string) =>
  `https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@${date}/v1/currencies/krw.min.json`;
const cdnDays = new Map<string, Record<string, number> | null>();
export const KNOWN = new Set(Object.values(COUNTRY_CURRENCY));

export async function cdnDay(date: string): Promise<Record<string, number> | null> {
  if (cdnDays.has(date)) return cdnDays.get(date) ?? null;
  guardApi('jsdelivr');
  trackApi('jsdelivr');
  const res = await fetch(CDN_DAY(date), { signal: AbortSignal.timeout(10_000) });
  if (!res.ok) return null; // 그날 파일이 아직 없으면 다음에 다시
  const body = (await res.json()) as { krw?: Record<string, unknown> };
  const rates: Record<string, number> = {};
  for (const [code, v] of Object.entries(body.krw ?? {}))
    if (typeof v === 'number' && v > 0 && /^[a-z]{3}$/.test(code))
      rates[code.toUpperCase()] = 1 / v;
  if (cdnDays.size > 60) cdnDays.delete(cdnDays.keys().next().value as string);
  cdnDays.set(date, rates);
  return rates;
}

/**
 * 환율 2주 흐름 (2026-12-15 사용자 제보 "대만은 그래프가 안 보여"): 수출입은행 고시가 없는 통화
 * (대만 달러·베트남 동·필리핀 페소 등)는 보조 출처의 날짜별 기록으로 지난 14일을 채운다. 하루 6시간 묶음
 */
export async function fxTrendAny(
  db: Db,
  currency: string,
  now = new Date(),
): Promise<{ date: string; rate: number }[]> {
  const kept = fxTrend(db, currency);
  if (kept.length >= 2 || !KNOWN.has(currency)) return kept;
  // 서버가 날마다 쌓는 보조 환율 기록이 있으면 그것 (services/fxHistory.ts, 2026-12-15)
  const history = fxHistory(db, currency, 14);
  if (history.length >= 2) return history;
  return memo(`fxTrendCdn:${currency}`, 360, async () => {
    const dates = Array.from({ length: 14 }, (_, i) =>
      new Date(now.getTime() - (14 - i) * 86_400_000).toISOString().slice(0, 10),
    );
    const days = await Promise.all(dates.map((d) => cdnDay(d).catch(() => null)));
    return dates.flatMap((date, i) => {
      const rate = days[i]?.[currency];
      return rate ? [{ date, rate }] : [];
    });
  });
}

import { distanceKm, type LatLng } from '@trippocket/shared';
import { guardApi, trackApi } from './apiUsage';
import { memo } from './dataGoKr';

/**
 * 미국 국립공원 알림 (실험실 "npsAlerts", 2026-12-14): 미국 국립공원관리청(NPS) Data API — 무료 키(NPS_API_KEY).
 * - 공원 목록(이름·좌표)을 하루 한 번 받아 여행지·일정 장소 근처(25km) 공원을 고른다
 * - 고른 공원 코드만 보내 알림(도로 통제·폐쇄·주의)을 30분마다 받는다
 * 키는 머리글(X-Api-Key)로만 보내 주소·기록에 남지 않게. 장소 좌표는 서버 안 거리 계산에만 쓰고 남기지 않는다
 */
const BASE = 'https://developer.nps.gov/api/v1';
const NEAR_KM = 25;
const MAX_PARKS = 5;

export interface NpsPark {
  code: string;
  name: string;
  at: LatLng;
}

export interface NpsAlert {
  park: string;
  /** NPS 분류: Park Closure · Danger · Caution · Information */
  category: string;
  title: string;
  url?: string;
}

const s = (v: unknown) => (typeof v === 'string' ? v.trim() : '');

export function parseParks(raw: unknown): NpsPark[] {
  const data = (raw as { data?: unknown })?.data;
  if (!Array.isArray(data)) throw new Error('nps parks shape');
  return data.flatMap((p: Record<string, unknown>) => {
    const lat = Number(p.latitude);
    const lng = Number(p.longitude);
    const code = s(p.parkCode);
    if (!code || !s(p.latitude) || !Number.isFinite(lat) || !Number.isFinite(lng)) return [];
    return [{ code, name: s(p.fullName) || code, at: { lat, lng } }];
  });
}

export function parseAlerts(raw: unknown, names: ReadonlyMap<string, string>): NpsAlert[] {
  const data = (raw as { data?: unknown })?.data;
  if (!Array.isArray(data)) throw new Error('nps alerts shape');
  return data.flatMap((a: Record<string, unknown>) => {
    const title = s(a.title);
    if (!title) return [];
    const url = s(a.url);
    return [
      {
        park: names.get(s(a.parkCode)) ?? s(a.parkCode),
        category: s(a.category) || 'Information',
        title,
        ...(/^https:\/\//.test(url) ? { url } : {}),
      },
    ];
  });
}

async function nps(path: string, key: string): Promise<unknown> {
  guardApi('nps');
  trackApi('nps');
  const res = await fetch(`${BASE}${path}`, {
    headers: { 'X-Api-Key': key },
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`nps ${res.status}`);
  return res.json();
}

/** 장소들 근처 공원 (가까운 순, 최대 5곳) */
export function parksNear(parks: readonly NpsPark[], points: readonly LatLng[]): NpsPark[] {
  return parks
    .map((p) => ({ p, km: Math.min(...points.map((pt) => distanceKm(pt, p.at))) }))
    .filter((x) => x.km <= NEAR_KM)
    .sort((a, b) => a.km - b.km)
    .slice(0, MAX_PARKS)
    .map((x) => x.p);
}

export async function npsAlerts(points: readonly LatLng[], key: string): Promise<NpsAlert[]> {
  const parks = await memo('nps-parks', 1440, async () =>
    parseParks(await nps('/parks?limit=600&fields=parkCode', key)),
  );
  const near = parksNear(parks, points);
  if (!near.length) return [];
  const codes = near
    .map((p) => p.code)
    .sort()
    .join(',');
  const names = new Map(near.map((p) => [p.code, p.name]));
  return memo(`nps-alerts:${codes}`, 30, async () =>
    parseAlerts(await nps(`/alerts?parkCode=${codes}&limit=30`, key), names),
  );
}

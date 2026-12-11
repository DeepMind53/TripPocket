import { guardApi, trackApi } from './apiUsage';

/**
 * 장소 영업시간 OSM 백업 (실험실 "영업시간 OSM으로도", 2026-12-11, docs/23 §2).
 * 고른 장소 좌표 주변 60m의 OpenStreetMap `opening_hours`를 Overpass로 — 이름이 맞는 것, 없으면 25m 안에서 가장 가까운 것.
 * Google 좌표는 받지 않는다 (ADR-0007). 좌표는 장소 위치이며 로그·DB에 남기지 않고, 같은 장소는 메모리에 하루 둔다 (공용 서버 한도 하루 100)
 */
export type OsmHoursResult = { found: false } | { found: true; name: string; hours: string };

type El = {
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
};

const cache = new Map<string, { exp: number; value: OsmHoursResult }>();
const DAY = 86_400_000;

const norm = (s: string) => s.toLowerCase().replace(/[\s·・\-()（）]/g, '');

/** 두 점 거리(m) 어림 — 60m 안에서만 쓰니 평면 근사로 충분 */
function meters(a: { lat: number; lng: number }, b: { lat: number; lon: number }): number {
  const dy = (b.lat - a.lat) * 111_320;
  const dx = (b.lon - a.lng) * 111_320 * Math.cos((a.lat * Math.PI) / 180);
  return Math.hypot(dx, dy);
}

export function pickOsmHours(
  elements: readonly El[],
  at: { lat: number; lng: number },
  name: string,
): OsmHoursResult {
  const want = norm(name);
  const rows = elements.flatMap((e) => {
    const p =
      e.center ?? (e.lat !== undefined && e.lon !== undefined ? { lat: e.lat, lon: e.lon } : null);
    const hours = e.tags?.opening_hours;
    if (!p || !hours || !e.tags) return [];
    const names = Object.entries(e.tags)
      .filter(([k]) => k === 'name' || k.startsWith('name:') || k === 'brand')
      .map(([, v]) => norm(v))
      .filter(Boolean);
    const match = want.length >= 2 && names.some((n) => n.includes(want) || want.includes(n));
    return [{ d: meters(at, p), match, hours, label: e.tags['name:ko'] ?? e.tags.name ?? '' }];
  });
  rows.sort((a, b) => Number(b.match) - Number(a.match) || a.d - b.d);
  const best = rows[0];
  if (!best || (!best.match && best.d > 25)) return { found: false };
  return { found: true, name: best.label, hours: best.hours.slice(0, 300) };
}

export async function osmHours(
  at: { lat: number; lng: number },
  name: string,
): Promise<OsmHoursResult> {
  const lat = Math.round(at.lat * 1e5) / 1e5;
  const lng = Math.round(at.lng * 1e5) / 1e5;
  const key = `${lat},${lng},${norm(name)}`;
  const hit = cache.get(key);
  if (hit && hit.exp > Date.now()) return hit.value;
  const query = `[out:json][timeout:10];nwr(around:60,${lat},${lng})["opening_hours"];out tags center 30;`;
  guardApi('overpass');
  trackApi('overpass');
  const res = await fetch('https://overpass-api.de/api/interpreter', {
    method: 'POST',
    headers: {
      'content-type': 'application/x-www-form-urlencoded',
      // 공용 서버 정책: 누가 부르는지 알 수 있게
      'user-agent': 'TripPocket/1.0 (+https://trippocket.day)',
    },
    body: new URLSearchParams({ data: query }),
    signal: AbortSignal.timeout(12_000),
  });
  if (!res.ok) throw new Error(`overpass ${res.status}`);
  const body = (await res.json()) as { elements?: El[] };
  const value = pickOsmHours(body.elements ?? [], { lat, lng }, name);
  if (cache.size > 500) cache.delete(cache.keys().next().value!);
  cache.set(key, { exp: Date.now() + DAY, value });
  return value;
}

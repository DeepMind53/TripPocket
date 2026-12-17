import type { Coords, LegEta, LegMeasure, LegPart, RouteEta } from '@trippocket/shared';
import { apiAllowed, guardApi, trackApi } from './apiUsage';

/**
 * 두 장소 사이 걸어서·대중교통 소요 시간 (사용자 결정 2026-10-26, 2026-10-27 "실제 지도상 시간으로 둘 다"):
 * - Google Routes가 먼저 (걷기·대중교통). 멈췄거나 실패하면 Google 좌표가 아닐 때만 Geoapify (약관상 Google 좌표는 다른 회사로 보내지 않는다)
 * - Google Routes: Compute Routes Essentials(걷기·대중교통은 기본 기능) 월 10,000 무료
 * - Geoapify: 걷기 + approximated_transit(OSM 노선으로 어림) — 하루 3,000 크레딧을 검색 백업과 같이 씀
 * 좌표는 일정 장소의 좌표(내 위치가 아님)이고, 요청에만 쓰고 저장·로그하지 않는다.
 * 같은 두 곳은 메모리에만 하루 보관해 다시 부르지 않는다
 */
const timeout = () => AbortSignal.timeout(8000);
const DAY_MS = 24 * 60 * 60 * 1000;
const CACHE_MAX = 500;
const cache = new Map<string, { at: number; eta: RouteEta }>();
/** 일정 사이 이동 수단 결과 (같은 두 곳·같은 수단은 하루 메모리에만) */
const legCache = new Map<string, { at: number; eta: LegEta }>();

const key = (a: Coords, b: Coords, provider: string) =>
  [a.lat, a.lng, b.lat, b.lng].map((n) => n.toFixed(4)).join(',') + provider;

function cached(k: string): RouteEta | undefined {
  const hit = cache.get(k);
  if (!hit) return undefined;
  if (Date.now() - hit.at > DAY_MS) {
    cache.delete(k);
    return undefined;
  }
  return hit.eta;
}

function remember(k: string, eta: RouteEta): RouteEta {
  if (cache.size >= CACHE_MAX) cache.delete(cache.keys().next().value!);
  cache.set(k, { at: Date.now(), eta });
  return eta;
}

/** 시험용: 메모리 보관 비우기 */
export function clearRouteCache(): void {
  cache.clear();
  legCache.clear();
}

const kmOf = (meters: number | undefined) =>
  meters === undefined || !Number.isFinite(meters) ? undefined : Math.round(meters / 100) / 10;

const minutesOf = (seconds: number | undefined) =>
  seconds === undefined || !Number.isFinite(seconds)
    ? undefined
    : Math.max(1, Math.round(seconds / 60));

async function googleOne(
  from: Coords,
  to: Coords,
  mode: 'WALK' | 'TRANSIT',
  apiKey: string,
): Promise<number | undefined> {
  guardApi('google_routes');
  trackApi('google_routes');
  const ll = (c: Coords) => ({ location: { latLng: { latitude: c.lat, longitude: c.lng } } });
  const res = await fetch('https://routes.googleapis.com/directions/v2:computeRoutes', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'X-Goog-Api-Key': apiKey,
      // 시간만 — 다른 필드를 받으면 더 비싼 등급이 될 수 있다
      'X-Goog-FieldMask': 'routes.duration',
    },
    body: JSON.stringify({ origin: ll(from), destination: ll(to), travelMode: mode }),
    signal: timeout(),
  });
  if (!res.ok) throw new Error(`google routes ${res.status}`);
  const d = (await res.json()) as { routes?: { duration?: string }[] };
  // "754s" 꼴
  const raw = d.routes?.[0]?.duration;
  return minutesOf(raw ? Number.parseFloat(raw) : undefined);
}

export async function googleEta(
  from: Coords,
  to: Coords,
  apiKey: string,
  live = false,
): Promise<RouteEta> {
  const k = key(from, to, 'g');
  const hit = live ? undefined : cached(k);
  if (hit) return hit;
  // 한 쪽만 실패해도 다른 쪽은 쓴다. 둘 다 실패면 오류 (키 제한·장애)
  const [w, tr] = await Promise.allSettled([
    googleOne(from, to, 'WALK', apiKey),
    // 대중교통 노선이 없는 곳(가까운 거리, 일본 등)은 빈 결과
    googleOne(from, to, 'TRANSIT', apiKey),
  ]);
  if (w.status === 'rejected' && tr.status === 'rejected') throw w.reason;
  const walk = w.status === 'fulfilled' ? w.value : undefined;
  const transit = tr.status === 'fulfilled' ? tr.value : undefined;
  const eta: RouteEta = { walk, transit, source: 'google' };
  // 내 위치에서 출발하는 요청은 메모리에도 남기지 않는다
  return live ? eta : remember(k, eta);
}

async function geoapifyOne(
  from: Coords,
  to: Coords,
  mode: 'walk' | 'approximated_transit',
  apiKey: string,
): Promise<number | undefined> {
  guardApi('geoapify');
  trackApi('geoapify');
  const url = new URL('https://api.geoapify.com/v1/routing');
  url.searchParams.set('waypoints', `${from.lat},${from.lng}|${to.lat},${to.lng}`);
  url.searchParams.set('mode', mode);
  url.searchParams.set('apiKey', apiKey);
  const res = await fetch(url, { signal: timeout() });
  if (!res.ok) throw new Error(`geoapify routing ${res.status}`);
  const d = (await res.json()) as { features?: { properties?: { time?: number } }[] };
  return minutesOf(d.features?.[0]?.properties?.time);
}

export async function geoapifyEta(
  from: Coords,
  to: Coords,
  apiKey: string,
  live = false,
): Promise<RouteEta> {
  const k = key(from, to, 'o');
  const hit = live ? undefined : cached(k);
  if (hit) return hit;
  const [walk, transit] = await Promise.all([
    geoapifyOne(from, to, 'walk', apiKey),
    geoapifyOne(from, to, 'approximated_transit', apiKey).catch(() => undefined),
  ]);
  const eta: RouteEta = { walk, transit, source: 'osm' };
  return live ? eta : remember(k, eta);
}

/**
 * 자동차 시간·거리 (사용자 요청 2026-11-13): [자동차]를 고를 때만 한 번. Google Routes DRIVE(교통 반영 안 함 = Essentials 등급,
 * 걷기·대중교통과 같은 무료량) → 실패하거나 멈추면 Google 좌표가 아닐 때만 Geoapify drive
 */
export async function googleDrive(
  from: Coords,
  to: Coords,
  apiKey: string,
  live = false,
): Promise<RouteEta> {
  const k = key(from, to, 'gd');
  const hit = live ? undefined : cached(k);
  if (hit) return hit;
  guardApi('google_routes');
  trackApi('google_routes');
  const ll = (c: Coords) => ({ location: { latLng: { latitude: c.lat, longitude: c.lng } } });
  const res = await fetch('https://routes.googleapis.com/directions/v2:computeRoutes', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'X-Goog-Api-Key': apiKey,
      // 시간·거리만 (Essentials 기본 필드)
      'X-Goog-FieldMask': 'routes.duration,routes.distanceMeters',
    },
    body: JSON.stringify({ origin: ll(from), destination: ll(to), travelMode: 'DRIVE' }),
    signal: timeout(),
  });
  if (!res.ok) throw new Error(`google routes ${res.status}`);
  const d = (await res.json()) as { routes?: { duration?: string; distanceMeters?: number }[] };
  const r = d.routes?.[0];
  const eta: RouteEta = {
    drive: minutesOf(r?.duration ? Number.parseFloat(r.duration) : undefined),
    driveKm: kmOf(r?.distanceMeters),
    source: 'google',
  };
  return live ? eta : remember(k, eta);
}

export async function geoapifyDrive(
  from: Coords,
  to: Coords,
  apiKey: string,
  live = false,
): Promise<RouteEta> {
  const k = key(from, to, 'od');
  const hit = live ? undefined : cached(k);
  if (hit) return hit;
  guardApi('geoapify');
  trackApi('geoapify');
  const url = new URL('https://api.geoapify.com/v1/routing');
  url.searchParams.set('waypoints', `${from.lat},${from.lng}|${to.lat},${to.lng}`);
  url.searchParams.set('mode', 'drive');
  url.searchParams.set('apiKey', apiKey);
  const res = await fetch(url, { signal: timeout() });
  if (!res.ok) throw new Error(`geoapify routing ${res.status}`);
  const d = (await res.json()) as {
    features?: { properties?: { time?: number; distance?: number } }[];
  };
  const p = d.features?.[0]?.properties;
  const eta: RouteEta = { drive: minutesOf(p?.time), driveKm: kmOf(p?.distance), source: 'osm' };
  return live ? eta : remember(k, eta);
}

// ── 일정 사이 이동 수단으로 재기 (사용자 요청 2026-12-07) ──
// Compute Routes Essentials 그대로: 교통 반영(TRAFFIC_AWARE)·경유지 최적화 없음. 대중교통 종류 고르기·단계 정보는
// Pro 조건이 아니다 (Google SKU 문서의 Pro·Enterprise 조건 목록에 없음, 2026-12-07 확인)

/** 고른 대중교통 → Google allowedTravelModes */
const TRANSIT_GOOGLE: Record<'bus' | 'subway' | 'train' | 'tram', string[]> = {
  bus: ['BUS'],
  subway: ['SUBWAY', 'LIGHT_RAIL'],
  train: ['TRAIN', 'RAIL'],
  // 트램은 Google에서 경전철(LIGHT_RAIL)로 고른다 (2026-12-17)
  tram: ['LIGHT_RAIL'],
};
/** 정류장으로 세는 탈것 (나머지는 역) */
const BUS_TYPES = new Set(['BUS', 'INTERCITY_BUS', 'TROLLEYBUS', 'SHARE_TAXI']);

interface GoogleLegStep {
  travelMode?: string;
  distanceMeters?: number;
  staticDuration?: string;
  transitDetails?: { stopCount?: number; transitLine?: { vehicle?: { type?: string } } };
}
interface GoogleLegRoute {
  duration?: string;
  distanceMeters?: number;
  legs?: { steps?: GoogleLegStep[] }[];
}

/** 지하철로 셀 탈것 (나머지 철도는 기차) */
const SUBWAY_TYPES = new Set(['SUBWAY', 'METRO_RAIL', 'LIGHT_RAIL', 'MONORAIL', 'TRAM']);
const RAIL_TYPES = new Set([
  'RAIL',
  'HEAVY_RAIL',
  'COMMUTER_TRAIN',
  'HIGH_SPEED_TRAIN',
  'LONG_DISTANCE_TRAIN',
]);

/**
 * 단계 → 수단별 거리·시간 (사용자 요청 2026-12-12 "버스 3km + 지하철 10km면 각각 더해 줘").
 * 걷는 단계는 walk, 탈것은 종류로. 모르는 탈것(배 등)은 고른 첫 수단으로.
 * 전체 시간에서 단계 시간을 뺀 나머지(기다리는 시간)는 가장 오래 탄 탈것에 더한다
 */
export function legParts(
  steps: readonly GoogleLegStep[],
  totalMin: number | undefined,
  via: readonly LegPart['mode'][],
): LegPart[] {
  const sum = new Map<LegPart['mode'], { m: number; s: number }>();
  for (const st of steps) {
    const type = st.transitDetails?.transitLine?.vehicle?.type ?? '';
    const mode: LegPart['mode'] =
      st.travelMode !== 'TRANSIT'
        ? 'walk'
        : BUS_TYPES.has(type)
          ? 'bus'
          : type === 'TRAM' && via.includes('tram')
            ? 'tram'
            : SUBWAY_TYPES.has(type)
              ? 'subway'
              : RAIL_TYPES.has(type) || type === 'TRAIN'
                ? 'train'
                : (via[0] ?? 'bus');
    const cur = sum.get(mode) ?? { m: 0, s: 0 };
    cur.m += st.distanceMeters ?? 0;
    cur.s += st.staticDuration ? Number.parseFloat(st.staticDuration) : 0;
    sum.set(mode, cur);
  }
  const parts = [...sum.entries()]
    .filter(([, v]) => v.m > 0)
    .map(([mode, v]) => ({ mode, km: Math.round(v.m / 100) / 10, min: Math.round(v.s / 60) }));
  const rides = parts.filter((p) => p.mode !== 'walk');
  const longest = rides.sort((a, b) => b.min - a.min)[0];
  const wait = (totalMin ?? 0) - parts.reduce((n, p) => n + p.min, 0);
  if (longest && wait > 0) longest.min += wait;
  return parts;
}

/** 이동 수단 하나 또는 대중교통 조합 → 시간·거리·정류장·역 (Google Routes) */
export async function googleLeg(
  from: Coords,
  to: Coords,
  measure: NonNullable<LegMeasure>,
  apiKey: string,
  /** 출발 예정 시각 (UTC ms) — 차 길 교통 예측에만 */
  depart?: number,
): Promise<LegEta> {
  const via = measure.kind === 'transit' ? measure.via.join('+') : '';
  // 차 길은 교통 반영(Pro, 월 5,000 무료) — 무료량을 다 쓰면(자동 중지) 막힘 없는 시간(Essentials)
  const traffic = measure.kind === 'drive' && apiAllowed('google_routes_traffic');
  // 지난 시각은 Google이 받지 않는다 → 지금 교통. 1분 뒤부터만 예정 시각으로
  const departAt =
    traffic && depart !== undefined && depart > Date.now() + 60_000 ? depart : undefined;
  // 교통 반영 결과는 같은 출발 시각(시 단위)끼리만 다시 쓴다 (지금 교통은 1시간)
  const slot = traffic ? `:t${departAt ? Math.floor(departAt / 3_600_000) : 'now'}` : '';
  const k = key(from, to, `gl:${measure.kind}:${via}${slot}`);
  const hit = legCache.get(k);
  const ttl = traffic && !departAt ? 3_600_000 : DAY_MS;
  if (hit && Date.now() - hit.at < ttl) return hit.eta;
  const api = traffic ? 'google_routes_traffic' : 'google_routes';
  guardApi(api);
  trackApi(api);
  const ll = (c: Coords) => ({ location: { latLng: { latitude: c.lat, longitude: c.lng } } });
  const travelMode =
    measure.kind === 'walk'
      ? 'WALK'
      : measure.kind === 'bike'
        ? 'BICYCLE'
        : measure.kind === 'drive'
          ? 'DRIVE'
          : 'TRANSIT';
  const transit = measure.kind === 'transit';
  const res = await fetch('https://routes.googleapis.com/directions/v2:computeRoutes', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'X-Goog-Api-Key': apiKey,
      'X-Goog-FieldMask': transit
        ? 'routes.duration,routes.distanceMeters,routes.legs.steps.travelMode,routes.legs.steps.distanceMeters,routes.legs.steps.staticDuration,routes.legs.steps.transitDetails.stopCount,routes.legs.steps.transitDetails.transitLine.vehicle.type'
        : 'routes.duration,routes.distanceMeters',
    },
    body: JSON.stringify({
      origin: ll(from),
      destination: ll(to),
      travelMode,
      ...(traffic
        ? {
            routingPreference: 'TRAFFIC_AWARE',
            ...(departAt ? { departureTime: new Date(departAt).toISOString() } : {}),
          }
        : {}),
      ...(transit
        ? {
            transitPreferences: {
              // 가장 빠른 길 (환승 적게·덜 걷기 같은 선호는 두지 않는다)
              allowedTravelModes: measure.via.flatMap((m) => TRANSIT_GOOGLE[m]),
            },
          }
        : {}),
    }),
    signal: timeout(),
  });
  if (!res.ok) throw new Error(`google routes ${res.status}`);
  const r = ((await res.json()) as { routes?: GoogleLegRoute[] }).routes?.[0];
  let stops = 0;
  let stations = 0;
  for (const s of r?.legs?.flatMap((l) => l.steps ?? []) ?? []) {
    const n = s.transitDetails?.stopCount;
    if (s.travelMode !== 'TRANSIT' || !n) continue;
    if (BUS_TYPES.has(s.transitDetails?.transitLine?.vehicle?.type ?? '')) stops += n;
    else stations += n;
  }
  const min = minutesOf(r?.duration ? Number.parseFloat(r.duration) : undefined);
  const parts =
    transit && min !== undefined
      ? legParts(r?.legs?.flatMap((l) => l.steps ?? []) ?? [], min, measure.via)
      : [];
  const eta: LegEta = {
    min,
    km: kmOf(r?.distanceMeters),
    ...(stops ? { stops } : {}),
    ...(stations ? { stations } : {}),
    ...(parts.length ? { parts } : {}),
    ...(traffic && min !== undefined ? { traffic: true } : {}),
    source: 'google',
  };
  if (legCache.size >= CACHE_MAX) legCache.delete(legCache.keys().next().value!);
  legCache.set(k, { at: Date.now(), eta });
  return eta;
}

/** Google에 길이 없을 때(한국 걷기 등) — Google 좌표가 아닐 때만. 대중교통은 OSM 어림 시간만 */
export async function geoapifyLeg(
  from: Coords,
  to: Coords,
  measure: NonNullable<LegMeasure>,
  apiKey: string,
): Promise<LegEta> {
  guardApi('geoapify');
  trackApi('geoapify');
  const mode =
    measure.kind === 'walk'
      ? 'walk'
      : measure.kind === 'bike'
        ? 'bicycle'
        : measure.kind === 'drive'
          ? 'drive'
          : 'approximated_transit';
  const url = new URL('https://api.geoapify.com/v1/routing');
  url.searchParams.set('waypoints', `${from.lat},${from.lng}|${to.lat},${to.lng}`);
  url.searchParams.set('mode', mode);
  url.searchParams.set('apiKey', apiKey);
  const res = await fetch(url, { signal: timeout() });
  if (!res.ok) throw new Error(`geoapify routing ${res.status}`);
  const d = (await res.json()) as {
    features?: { properties?: { time?: number; distance?: number } }[];
  };
  const p = d.features?.[0]?.properties;
  return { min: minutesOf(p?.time), km: kmOf(p?.distance), source: 'osm' };
}

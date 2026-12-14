import { distanceKm, type LatLng } from '@trippocket/shared';
import { guardApi, trackApi } from './apiUsage';
import { memo } from './dataGoKr';

/**
 * 홍콩 버스 도착 (실험실 "hkBus", 2026-12-14): 구룡버스(KMB) 공개 도착 예정 API (data.gov.hk) — 무료·키 없음.
 * - 정류장 목록(이름·좌표)을 하루 한 번 받아 일정 장소에서 가장 가까운 정류장(400m 안)을 고른다
 * - 그 정류장 번호만 보내 노선마다 다음 버스 도착 예정 분을 받는다 (1분 보관)
 * 장소 좌표는 서버 안 거리 계산에만 쓰고 보내거나 남기지 않는다
 */
const BASE = 'https://data.etabus.gov.hk/v1/transport/kmb';
const NEAR_M = 400;
const MAX_ROWS = 8;

export interface HkStop {
  id: string;
  name: string;
  at: LatLng;
}

export interface HkBusArrival {
  route: string;
  /** 행선지 (번체 중국어 원문) */
  dest: string;
  /** 몇 분 뒤 (0 = 곧) */
  min: number;
}

export interface HkBusEta {
  stop: string;
  /** 장소에서 정류장까지 (m) */
  meters: number;
  arrivals: HkBusArrival[];
}

const s = (v: unknown) => (typeof v === 'string' ? v.trim() : '');

export function parseStops(raw: unknown): HkStop[] {
  const data = (raw as { data?: unknown })?.data;
  if (!Array.isArray(data)) throw new Error('kmb stops shape');
  return data.flatMap((r: Record<string, unknown>) => {
    const lat = Number(r.lat);
    const lng = Number(r.long);
    const id = s(r.stop);
    if (!/^[0-9A-F]{16}$/.test(id) || !Number.isFinite(lat) || !Number.isFinite(lng)) return [];
    return [{ id, name: s(r.name_tc) || s(r.name_en), at: { lat, lng } }];
  });
}

/** 노선·방향마다 가장 이른 버스 하나, 이른 순 */
export function parseEta(raw: unknown, now: number): HkBusArrival[] {
  const data = (raw as { data?: unknown })?.data;
  if (!Array.isArray(data)) throw new Error('kmb eta shape');
  const first = new Map<string, HkBusArrival>();
  for (const r of data as Record<string, unknown>[]) {
    const at = Date.parse(s(r.eta));
    const route = s(r.route);
    if (!route || !Number.isFinite(at)) continue;
    const min = Math.max(0, Math.round((at - now) / 60_000));
    const key = `${route}|${s(r.dir)}`;
    const cur = first.get(key);
    if (!cur || min < cur.min) first.set(key, { route, dest: s(r.dest_tc), min });
  }
  return [...first.values()].sort((a, b) => a.min - b.min).slice(0, MAX_ROWS);
}

async function kmb(path: string): Promise<unknown> {
  guardApi('kmb_eta');
  trackApi('kmb_eta');
  const res = await fetch(`${BASE}${path}`, { signal: AbortSignal.timeout(10_000) });
  if (!res.ok) throw new Error(`kmb ${res.status}`);
  return res.json();
}

export function nearestStop(
  stops: readonly HkStop[],
  at: LatLng,
): { stop: HkStop; m: number } | null {
  let best: { stop: HkStop; m: number } | null = null;
  for (const stop of stops) {
    const m = distanceKm(at, stop.at) * 1000;
    if (m <= NEAR_M && (!best || m < best.m)) best = { stop, m };
  }
  return best;
}

export async function hkBusNear(at: LatLng): Promise<HkBusEta | null> {
  const stops = await memo('kmb-stops', 1440, async () => parseStops(await kmb('/stop')), 7 * 1440);
  const near = nearestStop(stops, at);
  if (!near) return null;
  const arrivals = await memo(`kmb-eta:${near.stop.id}`, 1, async () =>
    parseEta(await kmb(`/stop-eta/${near.stop.id}`), Date.now()),
  );
  return { stop: near.stop.name, meters: Math.round(near.m), arrivals };
}

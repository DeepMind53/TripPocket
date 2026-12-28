import { findAirport, flightPointTimeZone, type Booking } from '@trippocket/shared';
import { zonedEpoch } from './checkinOpen';
import { airportCode } from './labWorld';

/**
 * 실험실 "해 드는 창가" (sunSideSeat, 2026-12-22): 항공편 동안 해가 어느 쪽 창으로 드는지.
 * 출발·도착 공항 좌표로 대권 항로를 12곳 나눠, 그때 해의 방위·높이를 비행 방향과 비교한다.
 * 외부 호출 없음 (NOAA 태양 위치 근사식, domain/sun.ts와 같은 식)
 */
const rad = Math.PI / 180;

export interface SunPos {
  /** 방위 (북 0°, 시계 방향) */
  az: number;
  /** 고도 (지평선 0°) */
  alt: number;
}

export function sunPos(ms: number, lat: number, lng: number): SunPos {
  const d = new Date(ms);
  const y = d.getUTCFullYear();
  const n = Math.floor((ms - Date.UTC(y, 0, 1)) / 86_400_000) + 1;
  const hours = d.getUTCHours() + d.getUTCMinutes() / 60;
  const g = ((2 * Math.PI) / 365) * (n - 1 + (hours - 12) / 24);
  const eqTime =
    229.18 *
    (0.000075 +
      0.001868 * Math.cos(g) -
      0.032077 * Math.sin(g) -
      0.014615 * Math.cos(2 * g) -
      0.040849 * Math.sin(2 * g));
  const decl =
    0.006918 -
    0.399912 * Math.cos(g) +
    0.070257 * Math.sin(g) -
    0.006758 * Math.cos(2 * g) +
    0.000907 * Math.sin(2 * g) -
    0.002697 * Math.cos(3 * g) +
    0.00148 * Math.sin(3 * g);
  const solarMin = hours * 60 + eqTime + 4 * lng;
  const ha = (solarMin / 4 - 180) * rad;
  const phi = lat * rad;
  const cosZ = Math.sin(phi) * Math.sin(decl) + Math.cos(phi) * Math.cos(decl) * Math.cos(ha);
  const alt = 90 - Math.acos(Math.max(-1, Math.min(1, cosZ))) / rad;
  const az =
    (Math.atan2(Math.sin(ha), Math.cos(ha) * Math.sin(phi) - Math.tan(decl) * Math.cos(phi)) / rad +
      180 +
      360) %
    360;
  return { az, alt };
}

interface Pt {
  lat: number;
  lng: number;
}

/** 대권 위의 점 (f: 0~1) */
function along(a: Pt, b: Pt, f: number): Pt {
  const [p1, l1, p2, l2] = [a.lat * rad, a.lng * rad, b.lat * rad, b.lng * rad];
  const dist =
    2 *
    Math.asin(
      Math.sqrt(
        Math.sin((p2 - p1) / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin((l2 - l1) / 2) ** 2,
      ),
    );
  if (dist === 0) return a;
  const A = Math.sin((1 - f) * dist) / Math.sin(dist);
  const B = Math.sin(f * dist) / Math.sin(dist);
  const x = A * Math.cos(p1) * Math.cos(l1) + B * Math.cos(p2) * Math.cos(l2);
  const y = A * Math.cos(p1) * Math.sin(l1) + B * Math.cos(p2) * Math.sin(l2);
  const z = A * Math.sin(p1) + B * Math.sin(p2);
  return { lat: Math.atan2(z, Math.sqrt(x * x + y * y)) / rad, lng: Math.atan2(y, x) / rad };
}

/** a에서 b로 가는 처음 방향 (북 0°) */
function bearing(a: Pt, b: Pt): number {
  const [p1, p2, dl] = [a.lat * rad, b.lat * rad, (b.lng - a.lng) * rad];
  const y = Math.sin(dl) * Math.cos(p2);
  const x = Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dl);
  return (Math.atan2(y, x) / rad + 360) % 360;
}

export interface SunSide {
  /** 해가 주로 드는 쪽. 비행 내내 밤이거나 해가 정면·꼬리 쪽이면 null */
  side: 'left' | 'right' | null;
  /** 낮인데 해가 정면·꼬리 쪽이라 어느 창가도 아님 (밤 비행과 구분, 2026-12-28) */
  ahead?: true;
  /** 비행 중 해가 뜨거나 짐 */
  event?: 'sunrise' | 'sunset';
}

const SAMPLES = 12;

/** 항공 예약 → 해 드는 쪽. 공항 좌표·출발 시각을 모르면 null */
export function sunSideOf(b: Booking): SunSide | null {
  if (b.kind !== 'flight') return null;
  const from = findAirport(airportCode(b.start.place) ?? '')?.coords;
  const to = findAirport(airportCode(b.end?.place) ?? '')?.coords;
  if (!from || !to || !b.start.time) return null;
  let dep: number;
  try {
    dep = zonedEpoch(b.start.date, b.start.time, flightPointTimeZone(b.start, 'Asia/Seoul'));
  } catch {
    return null;
  }
  let arr = NaN;
  if (b.end?.date && b.end.time) {
    try {
      arr = zonedEpoch(b.end.date, b.end.time, flightPointTimeZone(b.end, 'Asia/Seoul'));
    } catch {
      arr = NaN;
    }
  }
  // 도착 시각을 모르면 대권 거리를 시속 800km + 30분으로 어림
  if (!(arr > dep)) {
    arr = dep + (greatKm(from, to) / 800 + 0.5) * 3_600_000;
  }
  let left = 0;
  let right = 0;
  let day = 0;
  let prevUp: boolean | null = null;
  let event: SunSide['event'];
  for (let i = 0; i <= SAMPLES; i++) {
    const f = i / SAMPLES;
    const here = along(from, to, f);
    const head = f < 1 ? bearing(here, to) : bearing(along(from, to, 0.99), to);
    const sun = sunPos(dep + (arr - dep) * f, here.lat, here.lng);
    const up = sun.alt > -1;
    if (prevUp !== null && up !== prevUp) event ??= up ? 'sunrise' : 'sunset';
    prevUp = up;
    if (!up) continue;
    day++;
    const rel = (sun.az - head + 360) % 360;
    // 정면·꼬리 쪽(±15°)은 어느 쪽도 아니다
    if (rel > 15 && rel < 165) right++;
    else if (rel > 195 && rel < 345) left++;
  }
  const side = left === 0 && right === 0 ? null : left >= right ? 'left' : 'right';
  return { side, ...(!side && day ? { ahead: true as const } : {}), ...(event ? { event } : {}) };
}

function greatKm(a: Pt, b: Pt): number {
  const [p1, p2] = [a.lat * rad, b.lat * rad];
  const h =
    Math.sin((p2 - p1) / 2) ** 2 +
    Math.cos(p1) * Math.cos(p2) * Math.sin(((b.lng - a.lng) * rad) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

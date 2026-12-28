import type { ItemKind, ItineraryItem } from '@trippocket/shared';
import { pastItemIds } from './dayTools';

/**
 * 실험실 "여행 경로 다시 보기" (routeReplay, 2026-12-22): 여행 일정 좌표를 날짜·순서대로 그림 좌표로.
 * 미방문으로 남긴 일정·메모·좌표 없는 일정은 뺀다. 위도에 따라 경도 폭을 줄여(등장방형) 모양이 덜 찌그러지게
 */
export interface ReplayPoint {
  x: number;
  y: number;
  /** 몇째 날 (0부터) */
  day: number;
}

export function replayPoints(
  items: readonly ItineraryItem[],
  days: readonly string[],
  size: { w: number; h: number; pad: number },
): ReplayPoint[] {
  const raw = items
    .filter(
      (i) =>
        i.date && i.place?.coords && i.kind !== 'note' && i.visit !== 'skipped' && !i.deletedAt,
    )
    .map((i) => ({ i, day: days.indexOf(i.date!) }))
    .filter((r) => r.day >= 0)
    .sort((a, z) => a.day - z.day || (a.i.order < z.i.order ? -1 : a.i.order > z.i.order ? 1 : 0));
  if (raw.length < 2) return [];
  const lats = raw.map((r) => r.i.place!.coords!.lat);
  const midLat = (Math.max(...lats) + Math.min(...lats)) / 2;
  const k = Math.cos((midLat * Math.PI) / 180);
  const xs = raw.map((r) => r.i.place!.coords!.lng * k);
  const ys = raw.map((r) => -r.i.place!.coords!.lat);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const span = Math.max(x1 - x0, y1 - y0, 1e-6);
  const scale = Math.min(size.w - size.pad * 2, size.h - size.pad * 2) / span;
  const ox = (size.w - (x1 - x0) * scale) / 2;
  const oy = (size.h - (y1 - y0) * scale) / 2;
  return raw.map((r, n) => ({
    x: ox + (xs[n]! - x0) * scale,
    y: oy + (ys[n]! - y0) * scale,
    day: r.day,
  }));
}

/* ── 지도 위 재생 (2026-12-23 사용자 요청: 도시 지도 위 순서대로 이동·추억 카드·그때 날씨·조작/요약/비행/저장) ── */

export type ReplayMode = 'walk' | 'car' | 'train' | 'plane';

export interface ReplayStop {
  id: string;
  title: string;
  lat: number;
  lng: number;
  /** 몇째 날 (0부터) */
  day: number;
  date: string;
  time?: string | undefined;
  /** 앞 장소에서 여기까지 이동수단 (첫 장소는 walk) */
  mode: ReplayMode;
  /** 앞 장소에서 여기까지 직선 km */
  km: number;
  /** 일정 종류 (맛집·관광 등) — 추억 카드에 (2026-12-23) */
  kind: ItemKind;
  /** 내가 적은 메모 첫 줄 */
  memo?: string | undefined;
}

/** 직선 거리로 고른 이동수단 — 1.5km 안 걷기, 40km 안 차, 400km 안 기차, 그 너머 비행기 */
export function modeFor(km: number): ReplayMode {
  return km < 1.5 ? 'walk' : km < 40 ? 'car' : km < 400 ? 'train' : 'plane';
}

function haversineKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const r = Math.PI / 180;
  const dLat = (b.lat - a.lat) * r;
  const dLng = (b.lng - a.lng) * r;
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * 여행 중이면 지금까지의 일정만 (2026-12-25 사용자 요청 "일정이 다 끝나지 않았어도 현재까지로 다시 보기"):
 * 지난 날 일정 + 오늘 이미 지났거나 방문으로 적은 일정
 */
export function replaySoFar<T extends ItineraryItem>(
  items: readonly T[],
  today: string,
  now: string,
): T[] {
  const past = pastItemIds(items, today, now);
  // 오늘은 이미 시작했거나 지났거나 방문으로 적은 일정 가운데 마지막 것까지 (그 앞의 시각 없는 일정 포함)
  const todays = items
    .filter((i) => i.date === today)
    .sort((a, z) => (a.order < z.order ? -1 : a.order > z.order ? 1 : 0));
  let last = -1;
  todays.forEach((i, k) => {
    if (past.has(i.id) || i.visit === 'visited' || (!!i.startTime && i.startTime <= now)) last = k;
  });
  const sofar = new Set(todays.slice(0, last + 1).map((i) => i.id));
  return items.filter((i) => !!i.date && (i.date < today || sofar.has(i.id)));
}

/** 재생할 장소 — replayPoints와 같은 순서·같은 거르기 */
export function replayStops(
  items: readonly ItineraryItem[],
  days: readonly string[],
): ReplayStop[] {
  const raw = items
    .filter(
      (i) =>
        i.date && i.place?.coords && i.kind !== 'note' && i.visit !== 'skipped' && !i.deletedAt,
    )
    .map((i) => ({ i, day: days.indexOf(i.date!) }))
    .filter((r) => r.day >= 0)
    .sort((a, z) => a.day - z.day || (a.i.order < z.i.order ? -1 : a.i.order > z.i.order ? 1 : 0));
  const out: ReplayStop[] = [];
  for (const { i, day } of raw) {
    const c = i.place!.coords!;
    const prev = out[out.length - 1];
    const km = prev ? haversineKm(prev, c) : 0;
    out.push({
      id: i.id,
      title: i.title,
      lat: c.lat,
      lng: c.lng,
      day,
      date: i.date!,
      time: i.startTime,
      mode: prev ? modeFor(km) : 'walk',
      km,
      kind: i.kind,
      memo: i.memo
        ?.split('\n')
        .find((l) => l.trim())
        ?.trim(),
    });
  }
  return out;
}

export interface ReplaySummary {
  km: number;
  places: number;
  days: { day: number; km: number; places: number }[];
  /** 걸은 거리가 가장 긴 날 (걸은 구간이 없으면 없음) */
  walkiestDay?: number | undefined;
  /** 종류별 곳 수, 많은 것 먼저 (맛집 4·관광 6) */
  kinds: { kind: ItemKind; n: number }[];
}

export function replaySummary(stops: readonly ReplayStop[]): ReplaySummary {
  const byDay = new Map<number, { day: number; km: number; places: number; walk: number }>();
  for (const s of stops) {
    const d = byDay.get(s.day) ?? { day: s.day, km: 0, places: 0, walk: 0 };
    d.places += 1;
    // 날이 바뀌는 첫 이동(숙소에서 다음 날 첫 장소)도 그날 거리에 넣는다
    d.km += s.km;
    if (s.mode === 'walk') d.walk += s.km;
    byDay.set(s.day, d);
  }
  const days = [...byDay.values()];
  const walkiest = days.reduce<(typeof days)[number] | undefined>(
    (best, d) => (d.walk > 0 && (!best || d.walk > best.walk) ? d : best),
    undefined,
  );
  const kinds = new Map<ItemKind, number>();
  for (const s of stops) kinds.set(s.kind, (kinds.get(s.kind) ?? 0) + 1);
  return {
    kinds: [...kinds].map(([kind, n]) => ({ kind, n })).sort((a, z) => z.n - a.n),
    km: stops.reduce((a, s) => a + s.km, 0),
    places: stops.length,
    days: days.map(({ day, km, places }) => ({ day, km, places })),
    walkiestDay: walkiest?.day,
  };
}

/** 재생 시간표 (ms, 1배속): 장소마다 이동 → 머무름, 날이 바뀌면 자막. 2026-12-23 절반 속도로 (사용자 요청) */
export const REPLAY_STAY = 3200;
export const REPLAY_CAPTION = 2800;
const MOVE: Record<ReplayMode, number> = { walk: 2400, car: 3000, train: 4000, plane: 6400 };

export interface ReplayStep {
  i: number;
  /** 이 날 첫 장소 — 앞에 자막 */
  dayStart: boolean;
  /** 자막 시작 (dayStart일 때), 아니면 moveStart와 같다 */
  captionStart: number;
  moveStart: number;
  arrive: number;
  leave: number;
}

export function replayTimeline(stops: readonly ReplayStop[]): {
  steps: ReplayStep[];
  total: number;
} {
  const steps: ReplayStep[] = [];
  let t = 0;
  stops.forEach((s, i) => {
    const dayStart = i === 0 || s.day !== stops[i - 1]!.day;
    const captionStart = t;
    if (dayStart) t += REPLAY_CAPTION;
    const moveStart = t;
    const arrive = i === 0 ? t : t + MOVE[s.mode];
    const leave = arrive + REPLAY_STAY;
    steps.push({ i, dayStart, captionStart, moveStart, arrive, leave });
    t = leave;
  });
  return { steps, total: t };
}

export type ReplayPhase = 'caption' | 'move' | 'stay' | 'end';

/** t 시각의 상태: 몇째 장소로 가는 중/머무는 중, 이동 진행(0~1) */
export function replayAt(
  steps: readonly ReplayStep[],
  t: number,
): { i: number; phase: ReplayPhase; f: number } {
  if (steps.length === 0) return { i: 0, phase: 'end', f: 1 };
  const last = steps[steps.length - 1]!;
  if (t >= last.leave) return { i: last.i, phase: 'end', f: 1 };
  for (const s of steps) {
    if (t >= s.leave) continue;
    if (t < s.moveStart) return { i: s.i, phase: 'caption', f: 0 };
    if (t < s.arrive)
      return { i: s.i, phase: 'move', f: (t - s.moveStart) / (s.arrive - s.moveStart) };
    return { i: s.i, phase: 'stay', f: 1 };
  }
  return { i: last.i, phase: 'end', f: 1 };
}

/** 이동수단마다 지도 확대 정도 */
export const REPLAY_ZOOM: Record<ReplayMode, number> = {
  walk: 15,
  car: 13,
  train: 11,
  plane: 11.5,
};

/** 지금까지 지나온 길(일차별 색을 위해 날과 함께)과 들른 곳 수. 이동 중이면 마지막 선은 f만큼만 */
export function replayTrail(
  stops: readonly ReplayStop[],
  now: { i: number; phase: ReplayPhase; f: number },
): { segments: { coords: [number, number][]; day: number }[]; seen: number } {
  const seen = now.phase === 'move' || now.phase === 'caption' ? now.i : now.i + 1;
  const segments = stops.slice(1, seen).map((b, k) => {
    const a = stops[k]!;
    const coords: [number, number][] = [
      [a.lng, a.lat],
      [b.lng, b.lat],
    ];
    return { coords, day: b.day };
  });
  const cur = stops[now.i];
  const prev = stops[now.i - 1];
  if (cur && prev && now.phase === 'move')
    segments.push({
      coords: [
        [prev.lng, prev.lat],
        [prev.lng + (cur.lng - prev.lng) * now.f, prev.lat + (cur.lat - prev.lat) * now.f],
      ],
      day: cur.day,
    });
  return { segments, seen };
}

/** 날씨 코드(WMO) → 지도 위에 내릴 것 */
export function replaySky(code: number | undefined): 'rain' | 'snow' | null {
  if (code === undefined) return null;
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow';
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82) || code >= 95) return 'rain';
  return null;
}

/** 재생 속도 — 누를 때마다 1 → 2 → 0.5 → 1 (0.5배 2026-12-23) */
export type ReplaySpeed = 0.5 | 1 | 2;
export const nextSpeed = (s: ReplaySpeed): ReplaySpeed => (s === 1 ? 2 : s === 2 ? 0.5 : 1);

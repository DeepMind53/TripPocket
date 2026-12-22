import type { ItineraryItem } from '@trippocket/shared';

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

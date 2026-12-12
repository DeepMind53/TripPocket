import type { ReactNode } from 'react';

/** 미니맵에 필요한 일정 칸만 (샘플 미리보기도 같은 부품을 쓴다) */
export interface MiniMapItem {
  kind: string;
  place?:
    | { coords?: { lat: number; lng: number } | undefined; coordsSource?: string | undefined }
    | undefined;
  /** 기차·버스 예약이면 도착역 (출발역 다음 점, 2026-12-03) */
  exit?: { lat: number; lng: number } | undefined;
}

const W = 56;
const H = 28;
const PAD = 4;

/**
 * 일차 노선 미니맵 (설정 "노선도" routeMap, 2026-11-10 실험실에서 정식): 일차 머리 옆에 그날 장소 위치를 노선 색 점·선으로.
 * 지도 API 없이 좌표만 쓴다 (요청 0). Google에서 받은 좌표는 Google 지도에만 (docs/10 §2.1) → 빼고 그린다.
 * 그림이라 스크린리더에는 숨긴다 (같은 정보가 아래 목록에 있음)
 */
export function DayMiniMap({
  items,
  fallback = null,
}: {
  items: readonly MiniMapItem[];
  /** 그릴 점이 2개보다 적을 때 대신 보일 것 */
  fallback?: ReactNode;
}) {
  const pts = items
    .filter((i) => i.kind !== 'note' && i.place?.coords && i.place.coordsSource !== 'google')
    .flatMap((i) => (i.exit ? [i.place!.coords!, i.exit] : [i.place!.coords!]));
  if (pts.length < 2) return fallback;
  const lats = pts.map((p) => p.lat);
  const lngs = pts.map((p) => p.lng);
  const [minLat, maxLat] = [Math.min(...lats), Math.max(...lats)];
  const [minLng, maxLng] = [Math.min(...lngs), Math.max(...lngs)];
  // 경도는 위도에 따라 줄어든다 — 가로세로 비율을 지켜 한 칸 안에 맞춘다
  const kx = Math.cos(((minLat + maxLat) / 2) * (Math.PI / 180));
  const spanX = Math.max((maxLng - minLng) * kx, 1e-6);
  const spanY = Math.max(maxLat - minLat, 1e-6);
  const s = Math.min((W - PAD * 2) / spanX, (H - PAD * 2) / spanY);
  const ox = (W - spanX * s) / 2;
  const oy = (H - spanY * s) / 2;
  const xy = pts.map((p) => [ox + (p.lng - minLng) * kx * s, oy + (maxLat - p.lat) * s] as const);
  const arrow = startArrow(xy);
  return (
    <svg
      aria-hidden="true"
      viewBox={`0 0 ${W} ${H}`}
      className="h-7 w-14 shrink-0 rounded-chip bg-bg-subtle"
    >
      <polyline
        points={xy.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ')}
        fill="none"
        stroke="var(--route)"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* 출발 방향 화살표 하나 — 시작점에서 첫 구간 위 (사용자 요청 2026-12-13) */}
      {arrow && <path data-start-arrow d={arrow} fill="var(--route-ink)" />}
      {/* 시작점은 맨 나중에 그려 다른 점에 가리지 않게 (사용자 요청 2026-12-13) */}
      {[...xy.keys()]
        .slice(1)
        .concat(0)
        .map((i) => (
          <circle
            key={i}
            data-start={i === 0 ? '' : undefined}
            cx={xy[i]![0]}
            cy={xy[i]![1]}
            r="2.2"
            // 시작점은 채운 점 — 어디서 출발하는지 (사용자 요청 2026-12-10)
            fill={i === 0 ? 'var(--route-ink)' : 'var(--tp-surface)'}
            stroke="var(--route-ink)"
            strokeWidth="1.2"
          />
        ))}
    </svg>
  );
}

/**
 * 시작점에서 처음으로 떨어진 점 쪽을 가리키는 작은 삼각형 (SVG path) — 선 위, 시작점 원 바로 바깥.
 * 모든 점이 시작점과 겹치면 없음
 */
export function startArrow(xy: readonly (readonly [number, number])[]): string | null {
  const [x0, y0] = xy[0]!;
  const next = xy.slice(1).find(([x, y]) => Math.hypot(x - x0, y - y0) >= 6);
  if (!next) return null;
  const len = Math.hypot(next[0] - x0, next[1] - y0);
  const [ux, uy] = [(next[0] - x0) / len, (next[1] - y0) / len];
  // 화살 끝은 시작점에서 6.5px(구간이 짧으면 구간의 3/4), 길이 3px, 폭 2.4px
  const tip = Math.min(6.5, len * 0.75);
  const [tx, ty] = [x0 + ux * tip, y0 + uy * tip];
  const [bx, by] = [tx - ux * 3, ty - uy * 3];
  const f = (n: number) => n.toFixed(1);
  return `M${f(tx)} ${f(ty)}L${f(bx - uy * 1.2)} ${f(by + ux * 1.2)}L${f(bx + uy * 1.2)} ${f(by - ux * 1.2)}Z`;
}

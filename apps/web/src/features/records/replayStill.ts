import { replayTrail, type ReplayPhase, type ReplayStop } from '../../domain/routeReplay';
import { mountFrameMap, type FrameMap } from '../../shared/maps/replayMap';
import { DAY_COLORS, DAY_LINE_HEX } from '../../shared/ui/routeColor';

/** 화면 밖에 지도를 잠깐 띄워 쓰고 바로 치운다 (size = 한 변 화면 px) */
export async function withFrameMap<T>(
  start: { lng: number; lat: number },
  size: number,
  ratio: number,
  work: (map: FrameMap) => Promise<T>,
): Promise<T> {
  const box = document.createElement('div');
  box.setAttribute('aria-hidden', 'true');
  box.style.cssText = `position:fixed;left:-9999px;top:0;width:${size}px;height:${size}px;pointer-events:none`;
  document.body.append(box);
  let map: FrameMap | null = null;
  try {
    map = await mountFrameMap(box, start, ratio);
    return await work(map);
  } finally {
    map?.destroy();
    box.remove();
  }
}

/** 지도 그림 위에 지나온 길(일차 색)과 들른 곳. s = 그림판 px / 화면 px */
export function drawRoute(
  ctx: CanvasRenderingContext2D,
  map: FrameMap,
  stops: readonly ReplayStop[],
  now: { i: number; phase: ReplayPhase; f: number },
  s: number,
): void {
  const colorOf = (day: number) => DAY_LINE_HEX[day % DAY_COLORS]!;
  const { segments, seen } = replayTrail(stops, now);
  const lines = segments.map((g) => ({
    color: colorOf(g.day),
    pts: g.coords.map(([lng, lat]) => map.project(lng, lat)),
  }));
  ctx.lineCap = 'round';
  const stroke = (width: number, color?: string) => {
    ctx.lineWidth = width * s;
    for (const l of lines) {
      ctx.strokeStyle = color ?? l.color;
      ctx.beginPath();
      l.pts.forEach((p, i) => (i ? ctx.lineTo(p.x * s, p.y * s) : ctx.moveTo(p.x * s, p.y * s)));
      ctx.stroke();
    }
  };
  stroke(7, 'rgba(255,255,255,0.9)');
  stroke(4);
  ctx.fillStyle = '#ffffff';
  ctx.lineWidth = 3 * s;
  for (const stop of stops.slice(0, seen)) {
    const p = map.project(stop.lng, stop.lat);
    ctx.strokeStyle = colorOf(stop.day);
    ctx.beginPath();
    ctx.arc(p.x * s, p.y * s, 6 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
}

/** 재생 전 미리보기: 지도 위 전체 동선 한 장 (2026-12-28 사용자 요청) */
export function makeReplayStill(
  stops: readonly ReplayStop[],
  size: number,
  ratio: number,
): Promise<HTMLCanvasElement> {
  return withFrameMap(stops[0]!, size, ratio, async (map) => {
    const canvas = document.createElement('canvas');
    canvas.width = size * ratio;
    canvas.height = size * ratio;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('no 2d canvas');
    await map.show(map.cameraFor(stops));
    ctx.drawImage(map.canvas(), 0, 0, canvas.width, canvas.height);
    drawRoute(ctx, map, stops, { i: stops.length - 1, phase: 'end', f: 1 }, ratio);
    return canvas;
  });
}

import { getTripDays, type Trip } from '@trippocket/shared';
import { useEffect, useRef } from 'react';
import { useTripItems } from '../../data/hooks';
import { replayPoints, type ReplayPoint } from '../../domain/routeReplay';
import { useTranslation } from '../../i18n';
import { DAY_COLORS, DAY_LINE_HEX } from '../../shared/ui/routeColor';

const W = 320;
const H = 320;
/** 다 그리는 데 걸리는 시간 (ms) */
const DURATION = 4000;

/**
 * 경로 다시 보기 그림 (지도 없이 기기 안에서, 2026-12-22): 재생 전 미리보기(다 그린 모습)와
 * 지도를 못 불러올 때(오프라인 등) 대신 그리는 애니메이션. run이 바뀌면 처음부터 다시
 */
export function RouteReplayCanvas({ trip, run }: { trip: Trip; run: number }) {
  const { t } = useTranslation();
  const items = useTripItems(trip.id);
  const ref = useRef<HTMLCanvasElement>(null);
  const days = getTripDays(trip.startDate, trip.endDate);
  const points = items ? replayPoints(items, days, { w: W, h: H, pad: 28 }) : [];
  const key = points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(';');

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx || points.length < 2) return;
    const ratio = window.devicePixelRatio || 1;
    canvas.width = W * ratio;
    canvas.height = H * ratio;
    ctx.scale(ratio, ratio);
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    let frame = 0;
    const start = performance.now();
    const step = (now: number) => {
      const f = reduce || run === 0 ? 1 : Math.min(1, (now - start) / DURATION);
      draw(ctx, points, f, trip.title);
      if (f < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [key, run]); // eslint-disable-line react-hooks/exhaustive-deps -- 좌표가 바뀌거나 다시 그릴 때만

  if (points.length < 2) return null;
  return (
    <canvas
      ref={ref}
      role="img"
      aria-label={t('routeReplay.aria', { title: trip.title, n: points.length })}
      style={{ width: W, height: H, maxWidth: '100%' }}
    />
  );
}

/** f: 0~1 그린 정도 — 흰 바탕(저장 그림도 같게)에 일차 색 선과 점 */
function draw(
  ctx: CanvasRenderingContext2D,
  pts: readonly ReplayPoint[],
  f: number,
  title: string,
) {
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#5a6b85';
  ctx.font = '500 12px system-ui, sans-serif';
  ctx.fillText(title, 12, 20);
  const total = (pts.length - 1) * f;
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  for (let i = 0; i < pts.length - 1 && i < total; i++) {
    const a = pts[i]!;
    const b = pts[i + 1]!;
    const part = Math.min(1, total - i);
    ctx.strokeStyle = DAY_LINE_HEX[b.day % DAY_COLORS]!;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(a.x + (b.x - a.x) * part, a.y + (b.y - a.y) * part);
    ctx.stroke();
  }
  const shown = Math.floor(total) + 1;
  for (const p of pts.slice(0, shown)) {
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = DAY_LINE_HEX[p.day % DAY_COLORS]!;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
}

import { getTripDays, type Trip } from '@trippocket/shared';
import { ImageDown, Play } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useTripItems } from '../../data/hooks';
import { useLab } from '../../data/labsStore';
import { replayPoints, type ReplayPoint } from '../../domain/routeReplay';
import { useTranslation } from '../../i18n';
import { Button, toast } from '../../shared/ui';
import { DAY_COLORS, DAY_LINE_HEX } from '../../shared/ui/routeColor';

const W = 320;
const H = 320;
/** 다 그리는 데 걸리는 시간 (ms) */
const DURATION = 4000;

/**
 * 실험실 "여행 경로 다시 보기" (routeReplay, 2026-12-22): 기록 탭에서 다녀온 여행을 골라
 * 일차 색으로 동선이 그려지는 그림 (지도 없이 기기 안에서), [이미지 저장]은 PNG
 */
export function RouteReplay({ pastTrips }: { pastTrips: readonly Trip[] }) {
  const { t } = useTranslation();
  const on = useLab('routeReplay');
  const recent = [...pastTrips].sort((a, b) => b.startDate.localeCompare(a.startDate));
  const [tripId, setTripId] = useState<string | undefined>(undefined);
  const trip = recent.find((tr) => tr.id === tripId) ?? recent[0];
  if (!on || !trip) return null;
  return (
    <section aria-label={t('routeReplay.title')} className="flex flex-col gap-2">
      <h2 className="text-body-1 font-semibold">{t('routeReplay.title')}</h2>
      {recent.length > 1 && (
        <select
          aria-label={t('routeReplay.trip')}
          value={trip.id}
          onChange={(e) => setTripId(e.target.value)}
          className="h-11 rounded-btn border border-line bg-surface px-3 text-body-2"
        >
          {recent.map((tr) => (
            <option key={tr.id} value={tr.id}>
              {`${tr.cover.emoji ?? ''} ${tr.title}`.trim()}
            </option>
          ))}
        </select>
      )}
      <ReplayCanvas key={trip.id} trip={trip} />
    </section>
  );
}

function ReplayCanvas({ trip }: { trip: Trip }) {
  const { t } = useTranslation();
  const items = useTripItems(trip.id);
  const ref = useRef<HTMLCanvasElement>(null);
  const [run, setRun] = useState(0);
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
      const f = reduce ? 1 : Math.min(1, (now - start) / DURATION);
      draw(ctx, points, f, trip.title);
      if (f < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [key, run]); // eslint-disable-line react-hooks/exhaustive-deps -- 좌표가 바뀌거나 다시 그리기를 누를 때만

  if (!items) return null;
  if (points.length < 2)
    return <p className="text-caption text-fg-muted">{t('routeReplay.none')}</p>;

  const save = () => {
    const canvas = ref.current;
    if (!canvas) return;
    canvas.toBlob((blob) => {
      if (!blob) return;
      void import('../backup/backupUtils')
        .then((m) => m.saveFile('trippocket-route.png', blob, trip.title, 'image/png'))
        .then((ok) => ok && toast(t('routeReplay.saved')))
        .catch(() => toast(t('common.failed')));
    }, 'image/png');
  };

  return (
    <div className="flex flex-col items-center gap-2 rounded-card border border-line bg-surface p-3">
      <canvas
        ref={ref}
        role="img"
        aria-label={t('routeReplay.aria', { title: trip.title, n: points.length })}
        style={{ width: W, height: H, maxWidth: '100%' }}
      />
      <div className="flex w-full gap-2">
        <Button
          variant="secondary"
          className="flex-1"
          leading={<Play aria-hidden="true" className="size-4" />}
          onClick={() => setRun((n) => n + 1)}
        >
          {t('routeReplay.replay')}
        </Button>
        <Button
          variant="secondary"
          className="flex-1"
          leading={<ImageDown aria-hidden="true" className="size-4" />}
          onClick={save}
        >
          {t('routeReplay.save')}
        </Button>
      </div>
    </div>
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

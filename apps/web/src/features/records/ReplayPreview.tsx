import type { Trip } from '@trippocket/shared';
import { useEffect, useState } from 'react';
import type { ReplayStop } from '../../domain/routeReplay';
import { useTranslation } from '../../i18n';
import { ReplayMapCredit } from './ReplayMapCredit';
import { RouteReplayCanvas } from './RouteReplayCanvas';

const SIZE = 320;

/** 재생 전 첫 화면 (2026-12-28): 지도 위 전체 동선 한 장. 지도가 오기 전·못 불러오면 지도 없는 그림 */
export function ReplayPreview({ trip, stops }: { trip: Trip; stops: readonly ReplayStop[] }) {
  const { t } = useTranslation();
  const [still, setStill] = useState<{ key: string; canvas: HTMLCanvasElement } | null>(null);
  const key = stops.map((s) => `${s.lng},${s.lat},${s.day}`).join(';');

  useEffect(() => {
    if (navigator.onLine === false) return;
    let alive = true;
    void import('./replayStill')
      .then((m) => (alive ? m.makeReplayStill(stops, SIZE, 2) : null))
      .then((canvas) => alive && canvas && setStill({ key, canvas }))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps -- 동선이 바뀔 때만 다시 그린다

  if (still?.key !== key) return <RouteReplayCanvas trip={trip} run={0} />;
  return (
    <div className="flex w-full max-w-80 flex-col gap-3">
      <canvas
        key={key}
        ref={(el) => el?.getContext('2d')?.drawImage(still.canvas, 0, 0)}
        data-map="1"
        width={still.canvas.width}
        height={still.canvas.height}
        role="img"
        aria-label={t('routeReplay.aria', { title: trip.title, n: stops.length })}
        className="aspect-square w-full rounded-card border border-line"
      />
      <ReplayMapCredit />
    </div>
  );
}

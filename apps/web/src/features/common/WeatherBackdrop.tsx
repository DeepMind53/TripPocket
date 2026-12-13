import { lazy, Suspense } from 'react';
import { useLab } from '../../data/labsStore';

const Layers = lazy(() => import('./WeatherBackdropLayers'));

/** 날씨 배경 (실험실 weatherBackdrop) — 켰을 때만 그림·날씨 코드를 불러온다 (첫 화면 크기에 안 들어감) */
export function WeatherBackdrop({ tripId }: { tripId?: string | undefined }) {
  const on = useLab('weatherBackdrop');
  if (!on) return null;
  return (
    <Suspense fallback={null}>
      <Layers tripId={tripId} />
    </Suspense>
  );
}

import { lazy, Suspense } from 'react';

const Layers = lazy(() => import('./WeatherBackdropLayers'));

/** 날씨 배경 (2026-12-14 정식, 늘 켜짐) — 그림·날씨 코드는 따로 불러온다 (첫 화면 크기에 안 들어감) */
export function WeatherBackdrop({ tripId }: { tripId?: string | undefined }) {
  return (
    <Suspense fallback={null}>
      <Layers tripId={tripId} />
    </Suspense>
  );
}

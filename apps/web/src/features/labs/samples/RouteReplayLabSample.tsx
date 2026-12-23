import { Play } from 'lucide-react';
import { lazy, Suspense, useState } from 'react';
import { useTranslation } from '../../../i18n';
import { Button } from '../../../shared/ui';
import { DAY_LINE_HEX } from '../../../shared/ui/routeColor';

const RouteReplaySample = lazy(() =>
  import('../../records/RouteReplaySample').then((m) => ({ default: m.RouteReplaySample })),
);

/**
 * 실험실 "여행 경로 다시 보기" 샘플 (2026-12-23): 동선 그림, [샘플 재생]을 누르면
 * 실제 지도 위에서 예시 사진이 붙은 도쿄 2일 여행을 재생
 */
export function RouteReplayLabSample() {
  const { t } = useTranslation();
  const [play, setPlay] = useState(false);
  if (play)
    return (
      <Suspense
        fallback={<p className="text-caption text-fg-muted">{t('routeReplay.loadingMap')}</p>}
      >
        <RouteReplaySample />
      </Suspense>
    );
  return (
    <>
      <div className="relative overflow-hidden rounded-btn bg-[#eef1ec]">
        <svg
          viewBox="0 0 200 120"
          role="img"
          aria-label={t('routeReplay.title')}
          className="w-full"
        >
          <path
            d="M0 30 Q80 20 200 45 M0 95 Q90 80 200 100 M60 0 Q70 60 50 120 M150 0 Q140 70 165 120"
            stroke="#ffffff"
            strokeWidth="5"
            fill="none"
          />
          <path d="M0 62 Q100 50 200 70" stroke="#cfe0ef" strokeWidth="9" fill="none" />
          <polyline
            points="20,90 60,70 90,80"
            fill="none"
            stroke="#fff"
            strokeWidth="6"
            strokeLinecap="round"
          />
          <polyline
            points="20,90 60,70 90,80"
            fill="none"
            stroke={DAY_LINE_HEX[0]}
            strokeWidth="3.5"
            strokeLinecap="round"
          />
          <polyline
            points="90,80 130,40"
            fill="none"
            stroke="#fff"
            strokeWidth="6"
            strokeLinecap="round"
          />
          <polyline
            points="90,80 130,40"
            fill="none"
            stroke={DAY_LINE_HEX[1]}
            strokeWidth="3.5"
            strokeLinecap="round"
          />
          {[
            [20, 90, 0],
            [60, 70, 0],
            [90, 80, 0],
          ].map(([x, y, d]) => (
            <circle
              key={`${x}-${y}`}
              cx={x}
              cy={y}
              r="4"
              fill="#fff"
              stroke={DAY_LINE_HEX[d!]}
              strokeWidth="2.5"
            />
          ))}
          <circle cx="130" cy="40" r="9" fill="#fff" stroke={DAY_LINE_HEX[1]} strokeWidth="2.5" />
        </svg>
        <span className="absolute right-2 bottom-2 left-2 flex items-center gap-2 rounded-btn bg-surface/90 px-2 py-1.5 text-caption shadow">
          <span className="size-6 shrink-0 rounded bg-day-3/60" aria-hidden="true" />
          <span className="min-w-0 truncate font-semibold text-fg">{t('sample.skytree')}</span>
          <span className="shrink-0 text-fg-muted">{t('routeReplay.day', { day: 2 })}</span>
        </span>
      </div>
      <Button
        variant="secondary"
        leading={<Play aria-hidden="true" className="size-4" />}
        onClick={() => setPlay(true)}
      >
        {t('routeReplay.samplePlay')}
      </Button>
    </>
  );
}

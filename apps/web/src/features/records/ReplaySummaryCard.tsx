import { formatDistance } from '@trippocket/shared';
import type { ReplaySummary } from '../../domain/routeReplay';
import { useTranslation } from '../../i18n';
import { KIND_ICON } from '../itinerary/itemKinds';

/** 경로 다시 보기 마지막 요약 (2026-12-23): 전체 동선 위에 총 거리·다녀온 곳·사진·가장 많이 걸은 날 */
export function ReplaySummaryCard({ sum, photos }: { sum: ReplaySummary; photos: number }) {
  const { t } = useTranslation();
  const cells = [
    { label: t('routeReplay.km'), value: formatDistance(sum.km) },
    { label: t('routeReplay.places'), value: t('routeReplay.placesN', { n: sum.places }) },
    { label: t('routeReplay.photos'), value: t('routeReplay.photosN', { n: photos }) },
    ...(sum.walkiestDay !== undefined
      ? [
          {
            label: t('routeReplay.walkiest'),
            value: t('routeReplay.day', { day: sum.walkiestDay + 1 }),
          },
        ]
      : []),
  ];
  return (
    <div className="tp-roll absolute inset-x-3 bottom-3 flex flex-col gap-2 rounded-card bg-surface/90 p-3 shadow-lg backdrop-blur-md">
      <p className="text-body-2 font-semibold">{t('routeReplay.done')}</p>
      <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5">
        {cells.map((c) => (
          <div key={c.label} className="flex flex-col">
            <dt className="text-micro text-fg-muted">{c.label}</dt>
            <dd className="tabular text-body-2 font-semibold">{c.value}</dd>
          </div>
        ))}
      </dl>
      {/* 어떤 곳을 다녀왔는지 — 종류별 곳 수 (2026-12-23) */}
      {sum.kinds.length > 0 && (
        <p className="flex flex-wrap gap-x-3 gap-y-1 text-caption text-fg-sub">
          {sum.kinds.map(({ kind, n }) => {
            const Icon = KIND_ICON[kind];
            return (
              <span key={kind} className="flex items-center gap-1">
                <Icon aria-hidden="true" className="size-3.5" />
                {t('routeReplay.kindN', { kind: t(`kind.${kind}`), n })}
              </span>
            );
          })}
        </p>
      )}
    </div>
  );
}

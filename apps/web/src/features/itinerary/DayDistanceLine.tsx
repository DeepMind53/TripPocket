import { formatDistance, LEG_MODES, walkMinutes } from '@trippocket/shared';
import { Footprints } from 'lucide-react';
import { HEAVY_WALK_KM, type LegBucket } from '../../domain/dayTools';
import { useTranslation } from '../../i18n';

/**
 * 날짜 아래 하루 이동 거리 한 줄 (설정 "하루 이동 거리", docs/35 B6):
 * "걷기 6.2km · 약 1시간 25분 · 지하철 8km · 버스 3km (직선)" — 일정 사이에서 고른 이동 수단별 (2026-12-06).
 * 걷기 = 도보 + 아직 안 고른 구간, 10km 넘으면 주황 "많이 걷는 날"
 */
export function DayDistanceLine({
  byMode,
  walkKm,
}: {
  byMode: Partial<Record<LegBucket, number>>;
  walkKm: number;
}) {
  const { t } = useTranslation();
  const min = walkMinutes(walkKm);
  const dur =
    min >= 60
      ? t('tool.timerHM', { h: Math.floor(min / 60), m: min % 60 })
      : t('tool.timerM', { m: min });
  const heavy = walkKm >= HEAVY_WALK_KM;
  const rides = [...LEG_MODES, 'transit' as const].filter(
    (m) => m !== 'walk' && m !== 'none' && (byMode[m] ?? 0) >= 0.05,
  );
  // 걷는 구간이 없으면(모두 탈것) 걷기는 빼고 수단별만
  const parts = [
    ...(walkKm >= 0.05 || rides.length === 0
      ? [t('dayDistance.walk', { km: formatDistance(walkKm), min: dur })]
      : []),
    ...rides.map((m) =>
      t('dayDistance.part', { mode: t(`legMode.${m}`), km: formatDistance(byMode[m]!) }),
    ),
  ];
  return (
    <p className="tabular flex flex-wrap items-center gap-x-1 pt-1.5 text-caption text-fg-muted">
      <Footprints aria-hidden="true" className="size-3.5 shrink-0" />
      <span>
        {parts.join(' · ')} {t('dayDistance.straight')}
      </span>
      {heavy && <span className="font-semibold text-warning">· {t('dayDistance.heavy')}</span>}
    </p>
  );
}

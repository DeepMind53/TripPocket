import { formatDistance, walkMinutes } from '@trippocket/shared';
import { Footprints } from 'lucide-react';
import { HEAVY_WALK_KM } from '../../domain/dayTools';
import { useTranslation } from '../../i18n';

/**
 * 날짜 아래 하루 이동 거리 한 줄 (실험실 "하루 이동 거리", docs/35 B6):
 * "걷기 6.2km · 약 1시간 25분 · 기차 120km (직선)", 10km 넘으면 주황 "많이 걷는 날"
 */
export function DayDistanceLine({ walkKm, rideKm }: { walkKm: number; rideKm: number }) {
  const { t } = useTranslation();
  const min = walkMinutes(walkKm);
  const dur =
    min >= 60
      ? t('tool.timerHM', { h: Math.floor(min / 60), m: min % 60 })
      : t('tool.timerM', { m: min });
  const heavy = walkKm >= HEAVY_WALK_KM;
  return (
    <p className="tabular flex flex-wrap items-center gap-x-1 pt-1.5 text-caption text-fg-muted">
      <Footprints aria-hidden="true" className="size-3.5 shrink-0" />
      <span>
        {t('dayDistance.walk', { km: formatDistance(walkKm), min: dur })}
        {rideKm >= 0.05 && ` · ${t('dayDistance.train', { km: formatDistance(rideKm) })}`}{' '}
        {t('dayDistance.straight')}
      </span>
      {heavy && <span className="font-semibold text-warning">· {t('dayDistance.heavy')}</span>}
    </p>
  );
}

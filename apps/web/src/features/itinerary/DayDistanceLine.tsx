import { formatDistance, LEG_MODES, walkMinutes } from '@trippocket/shared';
import { Footprints, TrainFrontTunnel } from 'lucide-react';
import { HEAVY_WALK_KM, type LegBucket } from '../../domain/dayTools';
import { useTranslation } from '../../i18n';
import { LEG_MODE_ICON } from './legModes';

/**
 * 날짜 아래 하루 이동 거리 한 줄 (설정 "하루 이동 거리", docs/35 B6), 가운데 정렬:
 * "[걷기] 6.2km (1시간 25분) · [지하철] 8km (20분) · [버스] 3km (직선)" — 수단은 글자 없이 선 아이콘만,
 * 시간은 잰 구간 합이고 모르면 거리만 (사용자 요청 2026-12-11).
 * 걷기 = 도보 + 아직 안 고른 구간, 10km 넘으면 주황 "많이 걷는 날"
 */
export function DayDistanceLine({
  byMode,
  walkKm,
  minutes = {},
}: {
  byMode: Partial<Record<LegBucket, number>>;
  walkKm: number;
  /** 수단별 잰 시간(분), null = 모르는 구간이 있음 (domain/dayTools dayModeMinutes) */
  minutes?: Partial<Record<LegBucket, number | null>>;
}) {
  const { t } = useTranslation();
  const dur = (min: number) =>
    min >= 60
      ? t('tool.timerHM', { h: Math.floor(min / 60), m: min % 60 })
      : t('tool.timerM', { m: min });
  /** "2.0km (25분)" — 시간을 모르면 거리만 */
  const text = (km: number, min: number | null | undefined) =>
    min ? t('dayDistance.withMin', { km: formatDistance(km), min: dur(min) }) : formatDistance(km);
  // 걷기는 잰 시간이 없으면 걷는 시간 어림 (예전과 같음)
  const walkMin =
    minutes.walk !== undefined || minutes.unset !== undefined
      ? (minutes.walk ?? 0) + (minutes.unset ?? 0)
      : walkMinutes(walkKm);
  const heavy = walkKm >= HEAVY_WALK_KM;
  const rides = [...LEG_MODES, 'transit' as const].filter(
    (m) => m !== 'walk' && m !== 'none' && (byMode[m] ?? 0) >= 0.05,
  );
  // 걷는 구간이 없으면(모두 탈것) 걷기는 빼고 수단별만
  const parts = [
    ...(walkKm >= 0.05 || rides.length === 0
      ? [
          {
            key: 'walk',
            Icon: Footprints,
            label: t('legMode.walk'),
            text: text(walkKm, walkMin),
          },
        ]
      : []),
    ...rides.map((m) => ({
      key: m,
      Icon: m === 'transit' ? TrainFrontTunnel : LEG_MODE_ICON[m],
      label: t(`legMode.${m}`),
      text: text(byMode[m]!, minutes[m]),
    })),
  ];
  return (
    <p className="tabular flex flex-wrap items-center justify-center gap-x-1.5 pt-1.5 text-center text-caption text-fg-muted">
      {parts.map(({ key, Icon, label, text }, i) => (
        <span key={key} className="flex items-center gap-1">
          {i > 0 && <span aria-hidden="true">·</span>}
          <Icon role="img" aria-label={label} className="size-3.5 shrink-0" />
          <span>{text}</span>
        </span>
      ))}
      <span>{t('dayDistance.straight')}</span>
      {heavy && <span className="font-semibold text-warning">· {t('dayDistance.heavy')}</span>}
    </p>
  );
}

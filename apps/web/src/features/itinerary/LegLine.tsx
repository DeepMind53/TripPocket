import { distanceKm, formatDistance, walkMinutes } from '@trippocket/shared';
import { Footprints, TrainFront } from 'lucide-react';
import { FAR_LEG_KM, type Leg } from '../../domain/dayTools';
import { useTranslation } from '../../i18n';

/**
 * 장소 사이 걷는 거리 알약 (설정 "일정"). 역·터미널 예약이면 이전 장소 → 출발역, 도착역 → 다음 장소 (2026-12-03).
 * ride = 기차·버스로 가는 구간 (출발역 → 도착역 직선거리만)
 */
export function LegLine({ leg, ride = false }: { leg: Leg; ride?: boolean }) {
  const { t } = useTranslation();
  const km = distanceKm(leg.from, leg.to);
  // 비행기로 건너갈 거리(다른 나라 등)는 걷는 시간을 적지 않는다 (2026-10-27). 같은 곳이면 없음
  if (km < 0.01 || (!ride && km > FAR_LEG_KM)) return null;
  const Icon = ride ? TrainFront : Footprints;
  // 환승 알약 모양 (docs/29 §4.2) — 문구는 그대로 (사용자 결정 2026-11-10)
  return (
    <li className="relative flex items-center py-0.5 pl-12">
      <span className="inline-flex min-w-0 items-center gap-1 rounded-full bg-bg-subtle px-2.5 py-0.5 text-caption text-fg-sub">
        <Icon aria-hidden="true" className="size-3.5 shrink-0" />
        <span className="tabular truncate">
          {ride
            ? t('plan.rideLeg', { distance: formatDistance(km) })
            : t('labs.leg', { distance: formatDistance(km), min: walkMinutes(km) })}
        </span>
      </span>
    </li>
  );
}

import { distanceKm, formatDistance, walkMinutes, type LegMode } from '@trippocket/shared';
import { TrainFront } from 'lucide-react';
import { FAR_LEG_KM, type Leg } from '../../domain/dayTools';
import { useTranslation } from '../../i18n';
import { LEG_MODE_ICON } from './legModes';

/**
 * 일정 사이 한 줄 (사용자 요청 2026-12-06): 이동 수단 칸 — 안 골랐으면 [?], 고르면 그 선 아이콘만. 누르면 고르기.
 * 설정 "다음 장소까지 거리"를 켰으면 옆에 거리 (도보·안 고름이면 걷는 시간도). 역·터미널 예약은 이전 장소 → 출발역,
 * 도착역 → 다음 장소 (2026-12-03). ride = 기차·버스 예약 구간(출발역 → 도착역 직선거리) — 고르기 칸 없음
 */
export function LegLine({
  leg,
  ride = false,
  mode,
  onPick,
  between,
}: {
  leg?: Leg | undefined;
  ride?: boolean;
  mode?: LegMode | undefined;
  /** 고르기 (고칠 수 없으면 없음) */
  onPick?: (() => void) | undefined;
  /** 몇 번 → 몇 번 사이 (화면 읽기용) */
  between?: { from: number; to: number };
}) {
  const { t } = useTranslation();
  const km = leg ? distanceKm(leg.from, leg.to) : null;
  if (ride) {
    if (km === null || km < 0.01) return null;
    return (
      <li className="relative flex items-center py-0.5 pl-12">
        <span className="inline-flex min-w-0 items-center gap-1 rounded-full bg-bg-subtle px-2.5 py-0.5 text-caption text-fg-sub">
          <TrainFront aria-hidden="true" className="size-3.5 shrink-0" />
          <span className="tabular truncate">
            {t('plan.rideLeg', { distance: formatDistance(km) })}
          </span>
        </span>
      </li>
    );
  }
  const walking = !mode || mode === 'walk';
  // 비행기로 건너갈 거리(다른 나라 등)는 걷는 시간을 적지 않는다 (2026-10-27). 같은 곳이면 거리 없음
  const showKm = km !== null && km >= 0.01 && (!walking || km <= FAR_LEG_KM);
  const Icon = mode ? LEG_MODE_ICON[mode] : null;
  const label = t('legMode.pickFor', {
    from: between?.from ?? '',
    to: between?.to ?? '',
    mode: mode ? t(`legMode.${mode}`) : t('legMode.unset'),
  });
  const chip = (
    <span
      className={
        mode
          ? 'relative z-[1] grid size-7 shrink-0 place-items-center rounded-full border border-line bg-surface text-fg-sub'
          : 'relative z-[1] grid size-7 shrink-0 place-items-center rounded-full border border-dashed border-fg-muted bg-surface text-caption font-semibold text-fg-muted'
      }
    >
      {Icon ? <Icon aria-hidden="true" className="size-4" /> : '?'}
    </span>
  );
  // 그날 노선 선 위, 번호 점과 같은 세로줄 (점 중심 = 줄 왼쪽 12px + 점 반지름 12px = 24px, 2026-12-06 사용자 요청).
  // 버튼 36px의 가운데가 24px에 오게 왼쪽 6px. 칸은 불투명 — 선을 덮는다
  return (
    <li className="relative flex items-center gap-1.5 pl-1.5">
      {onPick ? (
        <button
          type="button"
          aria-label={label}
          onClick={onPick}
          className="grid min-h-9 min-w-9 place-items-center"
        >
          {chip}
        </button>
      ) : (
        <span aria-label={label} className="grid min-h-9 min-w-9 place-items-center">
          {chip}
        </span>
      )}
      {showKm && (
        <span className="tabular truncate text-caption text-fg-sub">
          {walking
            ? t('labs.leg', { distance: formatDistance(km), min: walkMinutes(km) })
            : formatDistance(km)}
        </span>
      )}
    </li>
  );
}

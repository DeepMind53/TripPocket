import {
  distanceKm,
  formatDistance,
  legMeasure,
  walkMinutes,
  type LegMode,
} from '@trippocket/shared';
import { RefreshCw, TrainFront } from 'lucide-react';
import { useEffect } from 'react';
import { legKey, measureLeg, useLegEtas } from '../../data/api/legEta';
import { FAR_LEG_KM, type Leg } from '../../domain/dayTools';
import { departEpoch, isDriveLeg, shownLegMin } from '../../domain/driveTraffic';
import { roughLegMin } from '../../domain/legRough';
import { useTranslation } from '../../i18n';
import { cn } from '../../shared/lib/cn';
import { LEG_MODE_ICON } from './legModes';

/**
 * 일정 사이 한 줄 (사용자 요청 2026-12-06): 그날 노선 선 위 이동 수단 칸 — 안 골랐으면 [?], 고르면 선 아이콘(여러 개면 세로로). 누르면 고르기.
 * 고른 수단으로 잰 시간·정류장·역·거리 (2026-12-07): 고른 뒤 한 번만 재고, 맨 뒤 [다시 재기]로 다시. 결과는 이 기기에만.
 * 재지 않는 수단(비행기·기타·없음)이나 재기 전에는 설정 "다음 장소까지 거리"를 켰을 때 직선거리.
 * 잴 수 있는 수단인데 앞뒤 중 위치(좌표)가 없으면 "위치가 없어 못 재요" (2026-12-10).
 * ride = 기차·버스 예약 구간(출발역 → 도착역 직선거리) — 고르기 칸 없음
 */
export function LegLine({
  leg,
  ride = false,
  modes = [],
  itemId,
  depart,
  google = false,
  showKm = false,
  onPick,
  between,
  suggest,
  onFixPlace,
  names,
}: {
  leg?: Leg | undefined;
  ride?: boolean;
  modes?: readonly LegMode[];
  /** 도착하는 일정 id — 잰 결과를 이 기기에 둘 열쇠 */
  itemId?: string;
  /** 출발 예정 (앞 장소 시각) — 차 길 교통 예측·막힘 어림 (2026-12-15) */
  depart?: { date: string | null; time: string | undefined; timeZone: string };
  /** 둘 중 하나라도 Google 좌표 (약관상 Google 길찾기만) */
  google?: boolean;
  /** 설정 "다음 장소까지 거리" */
  showKm?: boolean;
  /** 고르기 (고칠 수 없으면 없음) */
  onPick?: (() => void) | undefined;
  /** 몇 번 → 몇 번 사이 (화면 읽기용) */
  between?: { from: number; to: number };
  /** 실험실 "이동 수단 추천": 안 고른 구간에 흐린 추천 — 누르면 그 수단으로 */
  suggest?: { mode: LegMode; onApply: () => void } | undefined;
  /** 실험실 "위치 없을 때 바로 고치기": "위치가 없어 못 재요"를 누르면 위치 없는 일정 열기 */
  onFixPlace?: (() => void) | undefined;
  /** 앞뒤 일정 이름 — 케이블카 노선 시간 찾기 (2026-12-17) */
  names?: readonly string[] | undefined;
}) {
  const { t } = useTranslation();
  const km = leg ? distanceKm(leg.from, leg.to) : null;
  const measurable = !ride && !!leg && !!itemId && km !== null && km >= 0.05 && !!legMeasure(modes);
  const key = measurable && leg && itemId ? legKey(itemId, modes, leg.from, leg.to) : null;
  const result = useLegEtas((s) => (key ? s.results[key] : undefined));
  const busy = useLegEtas((s) => (key ? !!s.busy[key] : false));
  const departAt =
    depart && isDriveLeg(modes)
      ? departEpoch(depart.date, depart.time, depart.timeZone)
      : undefined;
  const body = () =>
    leg && {
      from: leg.from,
      to: leg.to,
      google,
      modes: [...modes],
      ...(departAt !== undefined ? { depart: departAt } : {}),
    };
  const measure = () => {
    const b = body();
    if (!key || !b) return;
    void measureLeg(key, b);
  };
  // 고른 뒤 한 번만 (잰 결과가 이 기기에 없을 때). 오프라인이면 다음에
  useEffect(() => {
    const b = body();
    if (!key || !b || result || !navigator.onLine) return;
    void measureLeg(key, b);
    // 열쇠(일정·수단·좌표)가 바뀔 때만 — modes·leg는 열쇠에 들어 있다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, !!result]);

  if (ride) {
    if (km === null || km < 0.01) return null;
    return (
      <li className="relative flex items-center py-0.5 pl-12">
        <span className="inline-flex min-w-0 items-center gap-1 rounded-full bg-bg-subtle px-2.5 py-0.5 text-caption text-fg-sub">
          <TrainFront aria-hidden="true" className="size-3.5 shrink-0" />
          <span className="tabular truncate">
            {t('plan.rideLeg', {
              distance: km >= 10 ? `${Math.round(km)}km` : formatDistance(km),
            })}
          </span>
        </span>
      </li>
    );
  }

  const label = t('legMode.pickFor', {
    from: between?.from ?? '',
    to: between?.to ?? '',
    mode: modes.length ? modes.map((m) => t(`legMode.${m}`)).join('+') : t('legMode.unset'),
  });
  // 여러 개면 아이콘을 노선 선을 따라 세로로 — 칸이 옆으로 넓어지지 않아 선 가운데에 그대로
  const chip = (
    <span
      className={cn(
        'relative z-[1] flex w-7 shrink-0 flex-col items-center justify-center gap-0.5 rounded-full bg-surface',
        modes.length
          ? 'min-h-7 border border-line py-1 text-fg-sub'
          : 'h-7 border border-dashed border-fg-muted text-caption font-semibold text-fg-muted',
      )}
    >
      {modes.length
        ? modes.map((m) => {
            const Icon = LEG_MODE_ICON[m];
            return <Icon key={m} aria-hidden="true" className="size-4" />;
          })
        : '?'}
    </span>
  );

  const duration = (min: number) =>
    min >= 60
      ? t('tool.timerHM', { h: Math.floor(min / 60), m: min % 60 })
      : t('tool.timerM', { m: min });
  const eta = result?.eta;
  const rough = leg ? roughLegMin(modes, km, names) : null;
  const legMin = shownLegMin(eta, modes, depart?.date, depart?.time);
  const walkPart = eta?.parts?.find((p) => p.mode === 'walk' && p.min > 0);
  const walking = modes.length === 0 || (modes.length === 1 && modes[0] === 'walk');
  const straight =
    km !== null && km >= 0.01 && (!walking || km <= FAR_LEG_KM)
      ? walking
        ? t('labs.leg', { distance: formatDistance(km), min: walkMinutes(km) })
        : formatDistance(km)
      : null;
  const text = busy
    ? t('legMode.measuring')
    : eta && legMin
      ? [
          duration(legMin.min),
          // 차 길: 실제·예측 교통으로 잼 / 출발 시각별 어림 (2026-12-15)
          eta.traffic ? t('legMode.traffic') : legMin.adjusted ? t('legMode.congestion') : null,
          eta.stops ? t('legMode.stops', { n: eta.stops }) : null,
          eta.stations ? t('legMode.stations', { n: eta.stations }) : null,
          // 대중교통은 역·정류장까지 걷는 시간도 (전체 시간·거리에 들어 있음, 사용자 요청 2026-12-13)
          walkPart ? t('legMode.walkPart', { min: walkPart.min }) : null,
          eta.km !== undefined ? formatDistance(eta.km) : null,
        ]
          .filter(Boolean)
          .join(' · ')
      : rough !== null
        ? // 페리·케이블카: 길찾기 대신 어림 (2026-12-17 사용자 요청)
          [t('legMode.rough', { time: duration(rough) }), km !== null ? formatDistance(km) : null]
            .filter(Boolean)
            .join(' · ')
        : result
          ? // 길이 없었음 (일본 대중교통 등) — 직선거리
            [t('legMode.noRoute'), km !== null ? formatDistance(km) : null]
              .filter(Boolean)
              .join(' · ')
          : showKm
            ? straight
            : null;
  // 잴 수 있는 수단을 골랐는데 앞뒤 일정 중 위치를 모르는 쪽이 있음 (2026-12-10 사용자 요청)
  const noPlace = !leg && !!legMeasure(modes);
  const shown = noPlace ? t('legMode.noPlace') : text;

  // 그날 노선 선 위, 번호 점과 같은 세로줄 (점 중심 = 줄 왼쪽 12px + 점 반지름 12px = 24px, 2026-12-06 사용자 요청).
  // 버튼 가운데가 24px에 오게: 왼쪽 6px - 4px + 폭 44px의 반 22px. 칸은 불투명 — 선을 덮는다.
  // 누르는 칸은 높이 36px(줄 간격 그대로) × 폭 44px — 한쪽이 40px 넘어야 누르기 쉽다 (docs/20 U7, 2026-12-13)
  return (
    // data-leg: 목록(DaySection)이 위아래 줄 간격을 지운다 — 누르는 칸 36px은 그대로 (사용자 요청 2026-12-10)
    <li data-leg="" className="relative flex items-center gap-1.5 pl-1.5">
      {onPick ? (
        <button
          type="button"
          aria-label={label}
          onClick={onPick}
          className="-ml-1 grid min-h-9 min-w-11 place-items-center"
        >
          {chip}
        </button>
      ) : (
        <span aria-label={label} className="-ml-1 grid min-h-9 min-w-11 place-items-center">
          {chip}
        </span>
      )}
      {noPlace && onFixPlace ? (
        <button
          type="button"
          onClick={onFixPlace}
          aria-label={t('idea.fixPlace')}
          className="min-h-9 min-w-0 truncate text-left text-caption text-primary underline underline-offset-2"
        >
          {shown}
        </button>
      ) : (
        shown && <span className="tabular min-w-0 truncate text-caption text-fg-sub">{shown}</span>
      )}
      {suggest && modes.length === 0 && (
        <button
          type="button"
          onClick={suggest.onApply}
          aria-label={t('idea.suggestFor', { mode: t(`legMode.${suggest.mode}`) })}
          className="inline-flex min-h-9 shrink-0 items-center gap-1 rounded-full px-2 text-caption text-fg-muted"
        >
          {(() => {
            const Icon = LEG_MODE_ICON[suggest.mode];
            return <Icon aria-hidden="true" className="size-3.5" />;
          })()}
          {t('idea.suggest', { mode: t(`legMode.${suggest.mode}`) })}
        </button>
      )}
      {measurable && !busy && (
        <button
          type="button"
          aria-label={t('legMode.remeasure')}
          onClick={measure}
          className="grid h-9 w-11 shrink-0 place-items-center text-fg-muted"
        >
          <RefreshCw aria-hidden="true" className="size-3.5" />
        </button>
      )}
    </li>
  );
}

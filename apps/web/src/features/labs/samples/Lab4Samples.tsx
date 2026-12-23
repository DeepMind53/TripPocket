import {
  ChevronLeft,
  ChevronRight,
  PlaneTakeoff,
  Sparkles,
  Square,
  SquareCheck,
  Timer,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { ENTRY_CUSTOMS } from '../../../data/customs.data';
import type { LabId } from '../../../data/labsStore';
import type { MonthClimate } from '../../../domain/bestMonths';
import { useTranslation } from '../../../i18n';
import { CustomsCard } from '../../home/CustomsCard';
import { AltitudeLine } from '../../itinerary/AltitudeNote';
import { LayoverText } from '../../bookings/LayoverText';
import { MonthBars } from '../../trips/BestMonths';
import { DAY_LINE_HEX } from '../../../shared/ui/routeColor';

/** 오사카 지난 기록을 닮은 샘플 12달 (실제 받은 값 아님) */
const SAMPLE_MONTHS: MonthClimate[] = [
  [10, 13],
  [11, 17],
  [14, 28],
  [20, 30],
  [25, 33],
  [28, 47],
  [32, 45],
  [34, 30],
  [30, 40],
  [24, 27],
  [18, 20],
  [12, 17],
].map(([max, rainPct], i) => ({ month: i + 1, max: max!, rainPct: rainPct! }));

const box = (children: ReactNode) => (
  <div className="flex flex-col gap-2 rounded-card border border-line bg-surface p-3 text-body-2">
    {children}
  </div>
);

/**
 * 실험실 4차 (2026-12-22) [샘플] — 실제 부품에 샘플 값.
 * 해당 없는 id면 null (FeaturePreview가 부른다)
 */
export function Lab4Sample({ id }: { id: LabId }) {
  const { t } = useTranslation();
  const check = (label: string, on: boolean) => (
    <span className="flex items-center gap-2">
      {on ? (
        <SquareCheck aria-hidden="true" className="size-5 text-primary" />
      ) : (
        <Square aria-hidden="true" className="size-5 text-fg-muted" />
      )}
      <span className={on ? 'text-fg-muted line-through' : ''}>{label}</span>
    </span>
  );
  switch (id) {
    case 'checkSaveNow':
      return box(
        <>
          {check(t('lab4Sample.passport'), true)}
          {check(t('lab4Sample.charger'), false)}
          <p className="rounded-btn bg-bg-subtle px-3 py-2 text-caption text-fg-sub">
            {t('labs.item.checkSaveNow.desc')}
          </p>
        </>,
      );
    case 'detailStep':
      return box(
        <>
          {/* 시트 맨 위 줄 — 버튼 옆 괄호에 앞뒤 일정 이름 (2026-12-23) */}
          <span className="flex items-center justify-between gap-2 text-caption">
            <span className="flex min-w-0 items-center gap-1 text-fg-sub">
              <ChevronLeft aria-hidden="true" className="size-4 shrink-0" />
              <span className="shrink-0">{t('detailStep.prev')}</span>
              <span className="truncate text-micro text-fg-muted">({t('sample.sensoji')})</span>
            </span>
            <span className="flex min-w-0 items-center gap-1 text-fg-sub">
              <span className="shrink-0">{t('detailStep.next')}</span>
              <span className="truncate text-micro text-fg-muted">({t('sample.ichiran')})</span>
              <ChevronRight aria-hidden="true" className="size-4 shrink-0" />
            </span>
          </span>
          <span className="font-semibold">{t('sample.skytree')}</span>
        </>,
      );
    case 'customsCheck':
      return <CustomsCard region={ENTRY_CUSTOMS.JP!} entry />;
    case 'flightStats':
      return (
        <ul className="grid grid-cols-2 gap-2">
          <li className="flex flex-col gap-0.5 rounded-card border border-line bg-surface p-3">
            <PlaneTakeoff aria-hidden="true" className="mb-1 size-5 text-fg-muted" />
            <span className="tabular text-title-2">{t('travelReview.km', { n: '12,480' })}</span>
            <span className="text-caption font-medium text-fg-sub">{t('flightStats.km')}</span>
            <span className="text-micro text-fg-muted">
              {t('flightStats.longest', { from: 'ICN', to: 'CDG' })}
            </span>
          </li>
          <li className="flex flex-col gap-0.5 rounded-card border border-line bg-surface p-3">
            <Timer aria-hidden="true" className="mb-1 size-5 text-fg-muted" />
            <span className="tabular text-title-2">{t('flightStats.hours', { n: 21 })}</span>
            <span className="text-caption font-medium text-fg-sub">{t('flightStats.air')}</span>
            <span className="text-micro text-fg-muted">{t('flightStats.airports', { n: 6 })}</span>
          </li>
        </ul>
      );
    case 'layoverCheck':
      return box(
        <LayoverText
          layover={{ nextId: 's', airport: 'HND', minutes: 55, min: 90, short: true }}
        />,
      );
    case 'altitudeNote':
      return <AltitudeLine m={3399} />;
    case 'moreUndo':
      return (
        <p className="flex items-center justify-between rounded-btn bg-fg px-4 py-3 text-body-2 text-bg">
          {t('move.moved')}
          <span className="font-semibold">{t('common.undo')}</span>
        </p>
      );
    case 'swapDays':
      return box(
        <>
          <span className="font-semibold">{t('swapDays.title')}</span>
          <span className="text-caption text-fg-sub">{t('swapDays.doneKept')}</span>
        </>,
      );
    case 'pastTripPacking':
      return box(
        <>
          <span className="text-caption font-medium text-fg-muted">{t('pastPacking.title')}</span>
          <span className="flex justify-between">
            {t('lab4Sample.osaka')}{' '}
            <span className="text-caption text-fg-muted">
              {t('checklist.templateCount', { n: 24 })}
            </span>
          </span>
          <span className="flex justify-between">
            {t('lab4Sample.jeju')}{' '}
            <span className="text-caption text-fg-muted">
              {t('checklist.templateCount', { n: 15 })}
            </span>
          </span>
        </>,
      );
    case 'multiPick':
      return box(
        <>
          {check(t('sample.sensoji'), true)}
          {check(t('sample.skytree'), true)}
          <span className="rounded-btn bg-primary px-3 py-2 text-center text-caption font-medium text-on-primary">
            {t('multiPick.move', { n: 2 })}
          </span>
        </>,
      );
    case 'sunSideSeat':
      return box(
        <p className="text-caption whitespace-pre-line text-fg-sub">
          {`${t('sunSide.left')}\n${t('sunSide.sunset')}\n`}
          <span className="text-fg-muted">{t('sunSide.note')}</span>
        </p>,
      );
    case 'starNight':
      return box(
        <p className="flex items-center gap-1.5 text-caption text-fg-sub">
          <Sparkles aria-hidden="true" className="size-3.5 text-primary" />
          {t('starNight.line', { moon: 8 })}
        </p>,
      );
    case 'bestMonths':
      return box(<MonthBars months={SAMPLE_MONTHS} />);
    case 'routeReplay':
      // 연한 지도 위 일차 색 동선 + 움직이는 점 + 도착 카드 (2026-12-23 지도 재생)
      return box(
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
        </div>,
      );
    default:
      return null;
  }
}

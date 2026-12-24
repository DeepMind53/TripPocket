import {
  Footprints,
  Luggage,
  Map as MapIcon,
  Moon,
  MoonStar,
  Navigation,
  PenLine,
  Route,
  Sun,
  Sunset,
  BellRing,
  Users,
  type LucideIcon,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { AirportNowLines } from '../bookings/AirportNowLines';
import { DayDistanceLine } from '../itinerary/DayDistanceLine';
import { useTranslation } from '../../i18n';
import { cn } from '../../shared/lib/cn';
import type { WeatherCaution } from '../../domain/weather';
import { CautionIcons } from './CautionIcons';
import type { PreviewId } from './previewIds';
import { NextStopCard, TripMark } from '../../shared/ui';
import { routeColor } from '../../shared/ui/routeColor';
import { JetLagPlanSample } from '../labs/samples/JetLagPlanSample';

import { TourNearSample, WikiNearSample } from '../labs/samples/NearSamples';
import { ConceptPackingSample } from '../labs/samples/PrepSamples';
import { Lab4Sample } from '../labs/samples/Lab4Samples';
import { Lab5Sample } from '../labs/samples/Lab5Samples';

/**
 * 켜면 어떻게 보이는지 [샘플] 미리보기 (사용자 요청 2026-10-27 — 실험실·설정 "일정").
 * 실제 일정 화면 모양을 본뜬 그림 — 샘플 이름·날짜도 문구 키(sample.*)로
 */
export function FeaturePreview({ id }: { id: PreviewId }) {
  const { t } = useTranslation();
  const day = (children: ReactNode, opts: { gap?: string; dim?: boolean } = {}) => (
    <div
      className={cn(
        'flex flex-col overflow-hidden rounded-2xl border border-line bg-surface',
        opts.dim && 'opacity-60',
      )}
    >
      {/* 일정 화면 2단계 모양 (docs/29 §13.2): 노선 진한 색 일차 알약 + 아래 선 */}
      <div className="flex min-h-10 items-center gap-2 border-b border-line pl-4">
        <span className="rounded-full bg-day-2-ink px-2.5 py-0.5 text-caption font-semibold text-on-primary">
          {t('plan.dayN', { n: 2 })}
        </span>
        <span className="text-body-2 font-semibold">{t('sample.date')}</span>
      </div>
      <div className={cn('flex flex-col p-3', opts.gap ?? 'gap-1.5')}>{children}</div>
    </div>
  );
  const row = (
    n: number,
    time: string,
    title: string,
    opts: {
      now?: boolean;
      done?: boolean;
      tight?: boolean;
      /** 날씨 주의 그림 (시간 아래) */
      caution?: readonly WeatherCaution[];
    } = {},
  ) => (
    <div
      className={cn(
        'flex items-center gap-2 rounded-btn px-2 text-body-2',
        opts.tight ? 'py-1' : 'py-2',
        opts.now &&
          'bg-[color-mix(in_srgb,var(--tp-day-2)_8%,var(--tp-surface))] font-semibold shadow-[inset_0_0_0_2px_var(--tp-day-2-ink)]',
      )}
    >
      {/* 노선 역 점: 흰 바탕 + 노선 색 테두리, 진행 중이면 채움 */}
      <span
        className={cn(
          'grid size-6 place-items-center rounded-full border-[3px] font-mono text-micro leading-none',
          opts.now
            ? 'border-day-2-ink bg-day-2-ink text-on-primary'
            : 'border-day-2 bg-surface text-day-2-ink',
        )}
      >
        {opts.done ? '✓' : n}
      </span>
      <span className="tabular w-11 text-caption text-fg-sub">
        {time}
        <CautionIcons cautions={opts.caution} />
      </span>
      <span className="flex flex-1 flex-col">{title}</span>
    </div>
  );
  const hint = (icon: LucideIcon, text: string, tone: 'sub' | 'primary' | 'warn' = 'sub') => {
    const Icon = icon;
    return (
      <p
        className={cn(
          'rounded-btn px-3 py-2 text-caption whitespace-pre-line',
          tone === 'primary'
            ? 'bg-primary-weak text-primary'
            : tone === 'warn'
              ? 'bg-warning/10 text-fg-sub'
              : 'bg-bg-subtle text-fg-sub',
        )}
      >
        <Icon
          aria-hidden="true"
          className={cn('mr-1 inline size-3.5 align-[-2px]', tone === 'warn' && 'text-warning')}
        />
        {text}
      </p>
    );
  };
  const note = (text: string, tone = 'bg-bg-subtle text-fg-sub') => (
    <p className={cn('rounded-btn px-3 py-2 text-caption', tone)}>{text}</p>
  );
  const info = (label: string, text: string) => (
    <p className="flex flex-col rounded-card bg-bg-subtle px-3 py-2.5 text-caption whitespace-pre-line text-fg-sub">
      <span className="font-semibold text-fg">{label}</span>
      {text}
    </p>
  );
  switch (id) {
    case 'planMapOpen':
      return (
        <div className="flex flex-col gap-2">
          <div className="grid h-24 place-items-center rounded-2xl bg-[#E8F0E6] text-caption text-fg-sub dark:bg-[#1f2a22]">
            <span className="flex items-center gap-1">
              <MapIcon aria-hidden="true" className="size-4" />1 · 2 · 3
            </span>
          </div>
          {day(<>{row(1, '10:00', t('sample.sensoji'))}</>)}
        </div>
      );
    case 'nearbyWish':
      return day(
        <>
          <p className="rounded-btn bg-primary-weak px-3 py-2 text-caption text-primary">
            {t('labs.nearbyWish', { names: t('sample.nearby'), more: '' })}
          </p>
          {row(1, '10:00', t('sample.sensoji'))}
          {row(2, '13:00', t('sample.skytree'))}
          {/* 일정 상세: 관광공사(국내)·위키백과(해외) 근처 추천 (2026-12-15 합침) */}
          <TourNearSample />
          <WikiNearSample />
        </>,
      );
    case 'lateNight':
      return day(
        <>
          {row(1, '20:00', t('sample.ichiran'))}
          {row(2, '22:30', t('sample.shinjukuWalk'))}
          <p className="flex items-start gap-2 rounded-btn bg-primary-weak px-3 py-2 text-caption whitespace-pre-line text-primary">
            <MoonStar aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
            {t('plan.lateNight', { time: '22:30' })}
          </p>
        </>,
      );
    // ── 실험실 2026-11-03 ── (실제 부품에 샘플 값)
    case 'planB':
      return day(
        <>
          <p className="flex items-center gap-2 text-caption">
            <span className="rounded-full bg-warning/15 px-2 py-0.5 text-micro">
              {t('planB.badgeAuto', { name: 'Plan B' })}
            </span>
            {t('planB.autoNow', { name: 'Plan B' })}
          </p>
          {row(1, '10:00', t('sample.museum'))}
          {row(2, '13:00', t('sample.mall'))}
        </>,
      );
    case 'flightDelay':
      return note(
        t('flightDelay.delayed', { min: 35 }),
        'bg-warning/10 text-warning font-semibold',
      );
    case 'tripMode':
      return info(t('travel.title'), t('sample.travelMode'));
    case 'nextStopDayColor':
      return (
        <NextStopCard
          tone={routeColor(1).ink}
          label={t('home.nextItem')}
          kicker={t('home.nextItem')}
          title={t('sample.skytree')}
          countdown={t('home.inMinutes', { n: 25 })}
          countdownSuffix="13:00"
          actions={
            <span className="flex h-11 flex-1 items-center justify-center gap-1.5 rounded-btn bg-on-primary px-3 text-body-2 font-medium text-primary">
              <Navigation aria-hidden="true" className="size-4" />
              {t('home.directions')}
            </span>
          }
        />
      );
    case 'sunsetDark':
      return (
        <div className="grid grid-cols-2 gap-2">
          <div className="flex flex-col gap-1 rounded-card border border-line bg-[#ffffff] p-3 text-[#1f2328]">
            <Sun aria-hidden="true" className="size-5 text-warning" />
            <span className="tabular text-body-2 font-medium">06:21</span>
            <span className="text-caption">{t('plan.sunrise')}</span>
          </div>
          <div className="flex flex-col gap-1 rounded-card border border-[#2a2f36] bg-[#16191d] p-3 text-[#e6e8eb]">
            <Moon aria-hidden="true" className="size-5 text-[#9db4ff]" />
            <span className="tabular text-body-2 font-medium">16:38</span>
            <span className="text-caption">{t('plan.sunset')}</span>
          </div>
          <p className="col-span-2 text-caption whitespace-pre-line text-fg-sub">
            {t('sample.sunsetDark')}
          </p>
        </div>
      );
    // 여행 기록 (2026-12-15 합침): 하루 끝 숫자 + 한 줄 기록, 귀국 뒤 회고 카드
    case 'dayNote':
      return (
        <div className="flex flex-col gap-3">
          {day(
            <>
              {row(1, '10:00', t('sample.sensoji'), { done: true })}
              {row(2, '18:30', t('sample.ichiran'), { done: true })}
              <div className="flex flex-col gap-1 rounded-btn bg-bg-subtle px-3 py-2">
                <span className="text-caption text-fg-sub">
                  {t('labs.recap', { n: 2, km: 6.4 })}
                </span>
                <span className="flex h-9 items-center gap-2 text-body-2">
                  <PenLine aria-hidden="true" className="size-4 shrink-0 text-fg-muted" />
                  {t('sample.dayNote')}
                </span>
              </div>
            </>,
          )}
          {info(
            t('tripRecap.title', { title: t('sample.trip'), nights: 4, days: 5 }),
            `${t('tripRecap.stats', { places: 18, km: '42km', photos: 63 })}
${t('tripRecap.noteRow', { n: 1, text: t('sample.dayNote') })}
[${t('tripRecap.card')}] [${t('tripRecap.review')}]`,
          )}
        </div>
      );
    case 'bestWalkTime':
      return hint(Footprints, t('hint.walk', { from: 14, to: 17 }));
    case 'daylightLeft':
      return hint(Sunset, t('hint.daylightHM', { h: 1, m: 20, at: '16:42' }));
    case 'shorterOrder':
      return day(
        <>
          {row(1, '10:00', t('sample.sensoji'))}
          {row(2, '13:00', t('sample.ameyoko'))}
          {row(3, '16:00', t('sample.skytree'))}
          {hint(Route, t('hint.shorter', { km: 2.4, order: t('sample.hintOrder') }), 'primary')}
        </>,
      );
    // 2026-11-13 실험 3차 (실제 기능) — 누르면 나오는 시트·줄 모양
    case 'leavePush':
      return (
        <div className="flex items-start gap-3 rounded-card border border-line bg-surface p-3 shadow-card">
          <BellRing aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-primary" />
          <span className="flex min-w-0 flex-col">
            <span className="text-body-2 font-semibold">{t('sample.leaveTitle')}</span>
            <span className="text-caption text-fg-muted">{t('sample.leaveBody')}</span>
          </span>
        </div>
      );
    case 'meetup':
      return (
        <div className="flex items-center gap-3 rounded-card border-2 border-primary bg-primary-weak px-4 py-3">
          <Users aria-hidden="true" className="size-6 shrink-0 text-primary" />
          <span className="flex min-w-0 flex-col">
            <span className="text-caption font-medium text-primary">{t('travel.meetup')}</span>
            <span className="truncate text-title-2 font-semibold">
              <span className="tabular mr-2">18:00</span>
              {t('sample.meetupPlace')}
            </span>
          </span>
        </div>
      );
    case 'tripMark':
      // 여행 표시: 선 아이콘·글자 도장 (2026-12-03)
      return (
        <div className="flex flex-col gap-3">
          <div className="flex gap-3">
            {[
              { mark: 'icon:plane', color: '#2F6BFF' },
              { mark: 'stamp:도쿄', color: '#FF6B4A' },
              { mark: 'stamp:NRT', color: '#12B5A5' },
              { mark: 'icon:mountain', color: '#9B5CFF' },
            ].map((c) => (
              <span
                key={c.mark}
                aria-hidden="true"
                className="grid size-14 place-items-center rounded-btn text-[28px]"
                style={{ background: `${c.color}22`, color: c.color }}
              >
                <TripMark cover={c} />
              </span>
            ))}
          </div>
          <p className="text-caption whitespace-pre-line text-fg-sub">{t('sample.tripMark')}</p>
        </div>
      );
    case 'dayDistance':
      return day(
        <>
          <div className="px-4">
            <DayDistanceLine
              byMode={{ unset: 11.2, subway: 8.4, train: 120 }}
              walkKm={11.2}
              minutes={{ subway: 25, train: 75 }}
            />
          </div>
          {row(1, '09:00', t('sample.sensoji'))}
          {row(2, '12:00', t('sample.tsukiji'))}
        </>,
      );
    case 'luggageHold':
      return day(
        <>
          <p className="flex items-center gap-2 rounded-btn bg-warning/10 px-3 py-2 text-caption text-fg-sub">
            <Luggage aria-hidden="true" className="size-4 shrink-0 text-primary" />
            {t('labs.checkoutAt', { time: '11:00', name: t('sample.shinjukuHotel') })}
          </p>
          <p className="flex items-center gap-1.5 px-3 py-2 text-caption font-medium text-primary">
            <Luggage aria-hidden="true" className="size-3.5" />
            {t('luggage.chip', { h: 8 })}
          </p>
        </>,
      );
    case 'stationToStay':
      return day(
        <>
          {row(1, '16:30', t('sample.luggageStation'))}
          <p className="flex flex-wrap items-center gap-x-2 px-4 pb-2 pl-9 text-caption text-fg-sub">
            {t('stationStay.walk', { distance: '650m', min: 9 })}
            <span className="font-semibold text-primary">{t('stationStay.route')}</span>
          </p>
        </>,
      );
    case 'rainHours':
      return day(
        <>
          {row(1, '14:00', t('sample.sensoji'))}
          <p className="flex flex-wrap items-center gap-x-2 px-4 pb-2 text-caption">
            <span className="tabular font-medium text-primary">
              {t('rainHours.chip', { h: 14, p: 70 })}
            </span>
            <span className="font-semibold text-primary">{t('rainHours.indoor')}</span>
          </p>
        </>,
      );
    // docs/35 5단계 실험실 (2026-12-04)
    case 'groupChanges':
      return day(
        <>
          {row(1, '10:00', `${t('sample.sensoji')} · ${t('idea.changed')}`)}
          {row(2, '12:30', t('sample.ichiran'))}
        </>,
      );
    case 'dayLegMode':
      return info(
        t('idea.dayLegTitle'),
        [t('legMode.walk'), t('legMode.subway'), t('legMode.bus'), t('legMode.taxi')]
          .map((m) => `[${m}]`)
          .join(' '),
      );
    case 'legSuggest':
      return day(
        <>
          {row(1, '10:00', t('sample.sensoji'))}
          {hint(Footprints, t('idea.suggest', { mode: t('legMode.walk') }))}
          {row(2, '11:30', t('sample.skytree'))}
        </>,
      );
    case 'airportNow':
      return (
        <div className="flex flex-col rounded-card bg-bg-subtle px-3 py-2.5">
          <span className="text-caption font-semibold text-fg">{t('airportNow.sample')}</span>
          <AirportNowLines
            now={{
              airport: 'ICN',
              desk: { terminal: 'T1', counter: 'F08-F18', gate: '40' },
              terminals: [
                {
                  terminal: 'T1',
                  at: '08:40',
                  gates: [
                    { gate: '2', side: 'E', waitMin: 12, waitPeople: 60 },
                    { gate: '3', side: 'E', waitMin: 25, waitPeople: 124 },
                    { gate: '3', side: 'W', waitMin: 29, waitPeople: 131 },
                  ],
                },
              ],
            }}
          />
        </div>
      );
    case 'embassyContacts':
      return info(
        t('idea.missionSample'),
        `${t('emergency.missionTel')} +81-6-4256-2345
${t('emergency.missionUrgent')} +81-90-3050-0746`,
      );
    case 'airportBus':
      return info(
        t('airportBus.open', { name: t('idea.busSampleAirport') }),
        `${t('idea.busSampleNo')}
${t('airportBus.times', { first: '05:50', last: '22:40' })}
${t('airportBus.fare', { fare: '18,000' })}`,
      );
    case 'packAssignee':
      return info(t('labx.assignButton'), t('labx.assignSample'));
    case 'conceptPacking':
      return <ConceptPackingSample />;
    case 'jetLagPlan':
      return <JetLagPlanSample />;
    // 실험실 4차 (2026-12-22) → 2026-12-24 설정 "일정"
    case 'customsCheck':
    case 'starNight':
      return <Lab4Sample id={id} />;
    // 실험실 5차 (2026-12-24)
    case 'timeInsert':
    case 'addAnother':
    case 'stayChips':
    case 'editUndo':
    case 'longUndo':
    case 'checkedSink':
    case 'nightQty':
    case 'checkoutList':
    case 'outfitTip':
    case 'forecastShift':
    case 'tempBar':
    case 'pastStamp':
    case 'photoTime':
    case 'searchOpen':
      return <Lab5Sample id={id} />;
  }
}

import {
  ClipboardPaste,
  Footprints,
  Link2,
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
  Send,
  Users,
  Volume2,
  type LucideIcon,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { AirportNowLines } from '../bookings/AirportNowLines';
import { DayDistanceLine } from '../itinerary/DayDistanceLine';
import { RESERVE_LOGO } from '../../domain/reserveLinks';
import { useTranslation } from '../../i18n';
import { cn } from '../../shared/lib/cn';
import type { WeatherCaution } from '../../domain/weather';
import { ArrivalRoute } from './ArrivalRoute';
import { CautionIcons } from './CautionIcons';
import { NearbyFind } from './NearbyFind';
import { TransitGuide } from './TransitGuide';
import type { PreviewId } from './previewIds';
import { NextStopCard, TripMark } from '../../shared/ui';
import { routeColor, routeStyle } from '../../shared/ui/routeColor';
import { DayMiniMap } from '../itinerary/DayMiniMap';
import { TripRouteView } from '../itinerary/TripRouteView';
import { CITY_PICS, COUNTRY_PICS } from '../../shared/art/pics';

/** 샘플 하루 동선 (도쿄 아사쿠사 → 스카이트리 → 우에노 → 신주쿠, 좌표는 미리보기 그림용) */
const SAMPLE_STOPS = [
  { kind: 'place', place: { coords: { lat: 35.7148, lng: 139.7967 } } },
  { kind: 'place', place: { coords: { lat: 35.7101, lng: 139.8107 } } },
  { kind: 'place', place: { coords: { lat: 35.7101, lng: 139.7745 } } },
  { kind: 'food', place: { coords: { lat: 35.6938, lng: 139.7034 } } },
];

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
  const sunLine = (kind: 'rise' | 'set', time: string) => {
    const icon =
      kind === 'rise' ? (
        <Sun aria-hidden="true" className="size-3.5 text-warning" />
      ) : (
        <Moon aria-hidden="true" className="size-3.5 text-primary" />
      );
    return (
      <div className="tabular flex items-center gap-1.5 text-micro text-fg-muted">
        <span aria-hidden="true" className="flex-1 overflow-hidden whitespace-nowrap text-right">
          {'-'.repeat(60)}
        </span>
        {icon}
        {t(kind === 'rise' ? 'plan.sunrise' : 'plan.sunset')} {time}
        {icon}
        <span aria-hidden="true" className="flex-1 overflow-hidden whitespace-nowrap">
          {'-'.repeat(60)}
        </span>
      </div>
    );
  };

  switch (id) {
    case 'dimPastItems':
      return (
        <div className="flex flex-col gap-2">
          {day(<>{row(1, '10:00', t('sample.sensoji'), { done: true })}</>, { dim: true })}
          <p className="text-center text-caption text-fg-muted">{t('preview.dimPast')}</p>
        </div>
      );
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
    case 'sunTimes':
      return day(
        <>
          {sunLine('rise', '06:12')}
          {row(1, '10:00', t('sample.sensoji'))}
          {row(2, '13:00', t('sample.skytree'))}
          {sunLine('set', '17:40')}
          {row(3, '18:30', t('sample.ichiran'))}
        </>,
      );
    case 'legDistance':
      return day(
        <>
          {row(1, '10:00', t('sample.sensoji'))}
          <p className="flex items-center gap-1.5 pl-9 text-micro text-fg-muted">
            <Footprints aria-hidden="true" className="size-3" />
            {t('labs.leg', { distance: '1.3km', min: 17 })}
          </p>
          {row(2, '13:00', t('sample.skytree'))}
        </>,
      );
    case 'compactList':
      return day(
        <>
          {row(1, '10:00', t('sample.sensoji'), { tight: true })}
          {row(2, '13:00', t('sample.skytree'), { tight: true })}
          {row(3, '15:00', t('sample.ameyoko'), { tight: true })}
          {row(4, '18:30', t('sample.ichiran'), { tight: true })}
        </>,
        { gap: 'gap-0.5' },
      );
    case 'nearbyWish':
      return day(
        <>
          <p className="rounded-btn bg-primary-weak px-3 py-2 text-caption text-primary">
            {t('labs.nearbyWish', { names: t('sample.nearby'), more: '' })}
          </p>
          {row(1, '10:00', t('sample.sensoji'))}
          {row(2, '13:00', t('sample.skytree'))}
        </>,
      );
    case 'checkoutNotice':
      return day(
        <>
          <p className="flex items-center gap-2 rounded-btn bg-warning/10 px-3 py-2 text-caption text-fg-sub">
            <Luggage aria-hidden="true" className="size-4 shrink-0 text-warning" />
            {t('labs.checkoutAt', { time: '11:00', name: t('sample.shinjukuHotel') })}
          </p>
          {row(1, '09:00', t('sample.breakfast'))}
          {row(2, '12:00', t('sample.tsukiji'))}
        </>,
      );
    case 'dayRecap':
      return day(
        <>
          {row(1, '10:00', t('sample.sensoji'), { done: true })}
          {row(2, '13:00', t('sample.skytree'), { done: true })}
          {row(3, '18:00', t('sample.ichiran'), { done: true })}
          <p className="rounded-btn bg-bg-subtle px-3 py-2 text-caption text-fg-sub">
            {t('labs.recap', { n: 3, km: 6.4 })}
          </p>
        </>,
      );
    case 'nowScroll':
      return day(
        <>
          {row(1, '10:00', t('sample.sensoji'), { done: true })}
          {row(2, '13:00', t('sample.skytree'), { now: true })}
          {row(3, '18:00', t('sample.ichiran'))}
          <p className="text-center text-caption text-fg-muted">{t('labs.previewNow')}</p>
        </>,
      );
    // ── 2026-10-28 정식: 날씨 주의·시차 안내 ──
    case 'weatherMark':
      return day(
        <>
          {row(1, '10:00', t('sample.sensoji'), { caution: ['rain', 'cold'] })}
          {row(2, '12:00', t('sample.ichiran'), { caution: ['rain', 'cold'] })}
        </>,
      );
    case 'jetLag':
      return note(t('labs.jetLagBehind', { h: 2 }));
    // ── 2026-10-28 정식: 현지 공휴일·늦은 귀가 ──
    case 'localHoliday':
      return day(
        <>
          <p className="flex items-center gap-1.5 text-caption text-danger">
            <span className="size-1.5 rounded-full bg-danger" />
            {t('plan.localHoliday', { name: t('sample.holiday') })}
          </p>
          {row(1, '10:00', t('sample.sensoji'))}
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
    case 'transitGuide':
      return <TransitGuide country="JP" label={t('sample.japan')} />;
    case 'nearbyFind':
      return <NearbyFind domestic={false} />;
    case 'arrivalRoute':
      return (
        <ArrivalRoute
          route={{ from: t('sample.airport'), to: t('sample.shinjukuHotel'), date: '2026-11-12' }}
        />
      );
    case 'missingStay':
      return note(
        t('missingStay.text', { dates: '11.13, 11.14' }),
        'bg-warning/10 text-fg-sub whitespace-pre-line',
      );
    case 'offlineReady':
      return (
        <div className="flex flex-col gap-1">
          {note(
            t('offlineReady.vouchers', { n: 2 }),
            'bg-bg-subtle text-fg-sub whitespace-pre-line',
          )}
          {note(t('offlineReady.maps'), 'bg-bg-subtle text-fg-sub whitespace-pre-line')}
        </div>
      );
    case 'airQuality':
      return day(
        <>
          {note(t('air.pm25Bad', { v: 48 }), 'bg-warning/10 text-fg-sub whitespace-pre-line')}
          {note(t('air.uvVeryHigh', { v: 9 }), 'bg-warning/10 text-fg-sub whitespace-pre-line')}
          {row(1, '10:00', t('sample.sensoji'))}
        </>,
      );
    case 'cityIntro':
      return (
        <div className="flex flex-col gap-1 rounded-btn bg-bg-subtle px-3 py-2 text-caption text-fg-sub">
          <span className="font-semibold text-fg">
            {t('cityIntro.title', { name: t('sample.tokyo') })}
          </span>
          {t('sample.tokyoIntro')}
          <span className="text-micro text-fg-muted">{t('cityIntro.source')}</span>
        </div>
      );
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
    case 'safetyNotice':
      return info(t('safetyNotice.title'), t('sample.safetyNotice'));
    case 'festivals':
      return info(t('festivals.title'), t('sample.festival'));
    case 'flightDelay':
      return note(
        t('flightDelay.delayed', { min: 35 }),
        'bg-warning/10 text-warning font-semibold',
      );
    case 'travelMode':
    case 'tripMode':
      return info(t('travel.title'), t('sample.travelMode'));
    case 'lodgingPrice':
      return info(t('lodgingPrice.title'), t('sample.lodgingPrice'));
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
    case 'dayNote':
      return day(
        <>
          {row(1, '10:00', t('sample.sensoji'), { done: true })}
          {row(2, '18:30', t('sample.ichiran'), { done: true })}
          <span className="flex h-11 items-center gap-2 rounded-btn bg-bg-subtle px-3 text-body-2">
            <PenLine aria-hidden="true" className="size-4 shrink-0 text-fg-muted" />
            {t('sample.dayNote')}
          </span>
        </>,
      );
    case 'routeMap':
      // 일차 머리 미니맵 → 누르면 여행 전체 노선도 (2026-11-10)
      return (
        <div className="flex flex-col gap-2">
          <div className="flex min-h-12 items-center gap-2 rounded-2xl border border-line bg-surface px-4">
            <span
              className="rounded-full px-2.5 py-0.5 text-caption font-semibold text-on-primary"
              style={{ background: routeColor(1).ink }}
            >
              {t('plan.dayN', { n: 2 })}
            </span>
            <span className="flex-1 text-body-2 font-semibold">{t('sample.date')}</span>
            <span style={routeStyle(1)} className="flex">
              <DayMiniMap items={SAMPLE_STOPS} />
            </span>
          </div>
          <div className="rounded-2xl border border-line bg-surface p-3">
            <TripRouteView
              days={[
                {
                  index: 0,
                  date: t('sample.date'),
                  stops: [t('sample.airport'), t('sample.shinjukuHotel'), t('sample.ichiran')],
                },
                {
                  index: 1,
                  date: t('sample.date2'),
                  stops: [
                    t('sample.sensoji'),
                    t('sample.skytree'),
                    t('sample.ameyoko'),
                    t('sample.shinjukuWalk'),
                  ],
                },
              ]}
            />
          </div>
        </div>
      );
    // 2026-11-13 실험실에서 정식 (설정 "일정") — 실제 화면과 같은 줄 모양
    case 'phraseOfDay':
      return (
        <div className="flex items-center gap-3 rounded-2xl border border-line bg-surface p-4">
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="text-caption text-fg-muted">
              {t('hint.phraseTitle')} · {t('sample.hintPhraseKo')}
            </span>
            <span lang="ja" className="text-body-1 font-semibold">
              {t('sample.hintPhraseJa')}
            </span>
          </span>
          <span className="flex h-10 items-center gap-1.5 rounded-full bg-primary-weak px-4 text-caption font-semibold text-primary">
            <Volume2 aria-hidden="true" className="size-4" />
            {t('phrases.speak')}
          </span>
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
    case 'bulkAdd':
      return (
        <div className="flex flex-col gap-2 rounded-2xl border border-line bg-surface p-3">
          <pre className="rounded-btn bg-bg-subtle p-2 font-sans text-caption whitespace-pre-wrap text-fg-sub">
            {t('tool.bulkPlaceholder')}
          </pre>
          <span className="flex h-10 items-center justify-center gap-1.5 rounded-btn bg-primary text-body-2 font-semibold text-on-primary">
            <ClipboardPaste aria-hidden="true" className="size-4" />
            {t('tool.bulkAdd', { n: 3 })}
          </span>
        </div>
      );
    case 'mapLink':
      return (
        <div className="flex flex-col gap-1.5 rounded-2xl border border-line bg-surface p-3">
          <span className="flex items-center gap-1 text-caption font-semibold text-fg-sub">
            <Link2 aria-hidden="true" className="size-3.5" />
            {t('tool.mapLink')}
          </span>
          <span className="truncate rounded-btn border border-line bg-bg-subtle px-3 py-2 text-body-2">
            https://maps.google.com/?q=35.7148,139.7967
          </span>
          <span className="text-caption text-primary">
            {t('tool.mapLinkFound', { lat: '35.7148', lng: '139.7967' })}
          </span>
        </div>
      );
    case 'splitBill':
      return (
        <div className="flex flex-col gap-2 rounded-2xl border border-line bg-surface p-3">
          <span className="flex items-center gap-2 text-caption font-semibold text-fg-sub">
            <Users aria-hidden="true" className="size-4" />
            {t('tool.splitLabel')} · {t('tool.splitPeople', { n: 3 })}
          </span>
          <span className="tabular text-body-1 font-semibold">
            {t('tool.splitEach', { foreign: '¥1,327', krw: '12,040' })}
          </span>
        </div>
      );
    // 2026-11-25 여행 모드 실험 3개 (docs/27 §6.2)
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
    case 'todayShare':
      return (
        <div className="flex flex-col gap-1.5 rounded-card border border-line bg-surface p-3">
          <span className="flex items-center gap-1.5 text-caption font-medium text-fg-sub">
            <Send aria-hidden="true" className="size-4 text-primary" />
            {t('travel.todayShare')}
          </span>
          <span className="text-body-2 whitespace-pre-line">{t('sample.todayShareText')}</span>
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
    case 'restaurantReserve':
      // 음식점 예약 앱 (2026-12-04): 로고 버튼 셋, 링크를 붙여 둔 앱은 테두리 강조
      return (
        <div className="flex flex-col gap-2">
          <div className="grid grid-cols-3 gap-2">
            {(['naver', 'catchtable', 'tabling'] as const).map((app, i) => (
              <div
                key={app}
                className={`flex flex-col items-center gap-1.5 rounded-card border px-1 py-3 ${i === 0 ? 'border-primary ring-1 ring-primary' : 'border-line bg-surface'}`}
              >
                <img
                  src={RESERVE_LOGO[app]}
                  alt=""
                  width={40}
                  height={40}
                  className="size-10 rounded-[10px]"
                />
                <span className="text-caption font-medium">{t(`reserve.app.${app}`)}</span>
              </div>
            ))}
          </div>
          <p className="text-caption whitespace-pre-line text-fg-sub">
            {t('sample.restaurantReserve')}
          </p>
        </div>
      );
    // docs/35 3단계 실험실 (2026-12-04)
    case 'bookingDrift':
      return day(
        <>
          {row(1, '10:00', t('sample.sensoji'))}
          <p className="flex flex-wrap items-center gap-x-2 px-4 pb-2 text-caption">
            <span className="font-medium text-warning">{t('drift.time', { time: '14:00' })}</span>
            <span className="font-semibold text-primary">{t('drift.fix')}</span>
            <span className="text-fg-muted">{t('drift.keep')}</span>
          </p>
        </>,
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
    case 'offlinePrep':
      return info(
        t('offlinePrep.title'),
        `${t('offlinePrep.desc')}
${t('offlinePrep.docs', { n: 3 })} · ${t('offlinePrep.audio')} · ${t('offlinePrep.weather')} · ${t('offlinePrep.fx')}
[${t('offlinePrep.run')}]`,
      );
    case 'passportWarn':
      return note(
        t('passportWarn.short', { date: '2027.07.10' }),
        'bg-warning/10 text-fg whitespace-pre-line',
      );
    case 'syncLine':
      return note(`${t('syncLine.pending', { n: 3 })} · ${t('syncLine.push')}`);
    case 'tripRecap':
      return info(
        t('tripRecap.title', { title: t('sample.trip'), nights: 4, days: 5 }),
        `${t('tripRecap.stats', { places: 18, km: '42km', photos: 63 })}
[${t('tripRecap.card')}] [${t('tripRecap.review')}] [${t('tripRecap.keep')}]`,
      );
    case 'savedToPlan':
      return info(
        t('savedToPlan.title'),
        `[${t('savedToPlan.today', { n: 3 })}] [${t('savedToPlan.wish')}]`,
      );
    case 'packCheck':
      return info(
        t('packCheck.left', { n: 5 }),
        `${t('sample.packItem')}
[${t('packCheck.skip')}] [${t('packCheck.packed')}]`,
      );
    case 'taxiPick':
      return info(
        t('taxiPick.title'),
        `${t('sample.sensoji')}
${t('taxiPick.stay')} · ${t('sample.shinjukuHotel')}`,
      );
    // docs/35 7단계 실험실 (2026-12-05)
    case 'cloneTrip':
      return info(
        t('cloneTrip.title'),
        `${t('cloneTrip.items')} · ${t('cloneTrip.checklist')} · ${t('cloneTrip.bookings')}
[${t('cloneTrip.run')}]`,
      );
    case 'undatedTrip':
      return info(
        t('undated.group'),
        `${t('sample.trip')} · ${t('undated.label')}
[${t('undated.setDates')}]`,
      );
    // 2026-12-11 실험실 (domain/labIdeas.ts)
    case 'shareToSaved':
      return info(
        t('idea.shareTitle'),
        `${t('sample.ichiran')}
${t('idea.shareFound')}
[${t('idea.shareSave')}]`,
      );
    case 'appShortcuts':
      return info(t('labs.item.appShortcuts.name'), t('idea.sampleShortcut'));
    case 'pasteBooking':
      return info(
        t('idea.pasteTitle'),
        `${t('idea.samplePaste')}
[${t('idea.pasteApply')}]`,
      );
    case 'groupChanges':
      return day(
        <>
          {row(1, '10:00', `${t('sample.sensoji')} · ${t('idea.changed')}`)}
          {row(2, '12:30', t('sample.ichiran'))}
        </>,
      );
    case 'suggestStart':
      return info(
        t('form.start'),
        `12:15
${t('idea.paddedStart', { min: 15 })}`,
      );
    case 'dayTravelTime':
      return info(
        t('labs.item.dayTravelTime.name'),
        t('idea.dayTravel', { time: t('tool.timerHM', { h: 1, m: 25 }), n: 4 }),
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
    case 'noPlaceFix':
      return day(
        <>
          {row(1, '10:00', t('sample.sensoji'))}
          {hint(MapIcon, `${t('legMode.noPlace')} → ${t('idea.fixPlace')}`, 'primary')}
          {row(2, '12:30', t('sample.ichiran'))}
        </>,
      );
    case 'helpSearch':
      return info(t('idea.helpSearch'), t('help.tips.profile'));
    case 'firstTripGuide':
      return info(
        t('idea.guideTitle'),
        `✓ 1. ${t('idea.guideFlight')}
2. ${t('idea.guideLodging')}
3. ${t('idea.guidePlan')}`,
      );
    case 'recentPlaces':
      return info(
        t('idea.recentTitle'),
        `[${t('sample.ichiran')}] [${t('sample.sensoji')}] [${t('sample.ameyoko')}]`,
      );
    case 'quarantineRegion':
      return info(t('quarantine.title'), t('quarantine.sample'));
    case 'beachSea':
      return info(t('idea.seaSample'), t('sea.waveUv', { m: '1.8', uv: 11 }));
    case 'trainRun':
      return info(
        t('transitStatus.sampleTrain'),
        `${t('transitStatus.trainActual')} · ${t('transitStatus.dep', { station: t('transitStatus.sampleFrom'), time: '08:15' })} · ${t('transitStatus.arr', { station: t('transitStatus.sampleTo'), time: '11:25' })} ${t('transitStatus.planned', { time: '11:16' })}\n${t('transitStatus.trainSource')}`,
      );
    case 'ferryStatus':
      return info(
        t('transitStatus.sampleFerry'),
        `${t('transitStatus.ferryLine', { status: t('transitStatus.sampleStatus'), time: '08:30', from: t('transitStatus.samplePortA'), to: t('transitStatus.samplePortB') })}\n${t('transitStatus.ferrySource')}`,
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
    case 'cityEvents':
      return info(t('cityEvents.title'), t('idea.cityEventSample'));
    case 'tripArt':
      // 여행 그림 (2026-12-14): 실제 사진을 밑그림으로 만든 그림 — 제주 그림의 실물·스케치 + 나라 그림
      return (
        <div className="flex flex-col gap-3">
          <div className="flex gap-3">
            {[
              ...(CITY_PICS.jeju ?? []).slice(0, 1).flatMap((c) => [`${c}-p`, `${c}-s`]),
              ...(COUNTRY_PICS.KR ?? []).slice(0, 2).map((c) => `${c}-p`),
            ].map((id) => (
              <span
                key={id}
                aria-hidden="true"
                className="grid size-14 place-items-center rounded-btn bg-bg-subtle text-[36px]"
              >
                <TripMark cover={{ mark: `art:${id}`, emoji: '🧳' }} />
              </span>
            ))}
          </div>
          <p className="text-caption whitespace-pre-line text-fg-sub">{t('idea.tripArtSample')}</p>
        </div>
      );
    case 'weatherBackdrop':
      return info(t('labs.item.weatherBackdrop.name'), t('idea.weatherBackdropSample'));
    case 'crowdForecast':
      return info(t('idea.crowdSample'), `${t('crowd.rate', { rate: 98 })} ${t('crowd.by')}`);
    case 'osmHours':
      return info(
        t('idea.osmShow'),
        `${t('idea.osmSample')}
${t('placeSearch.outsideHours', { time: '18:30' })}
${t('idea.osmFrom', { name: t('sample.sensoji') })}`,
      );
    case 'placeTips':
      return day(
        <>
          {note(t('placeTips.dress'), 'bg-bg-subtle text-fg-sub whitespace-pre-line')}
          {row(1, '10:00', t('sample.sensoji'))}
        </>,
      );
  }
}

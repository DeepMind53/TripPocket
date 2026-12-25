import { InlineIcon } from '../../shared/ui/InlineIcon';
import {
  COUNTRY_CURRENCY,
  daysUntil,
  HUNDRED_UNIT,
  todayIn,
  topAlertLevel,
  type Booking,
  type FxSnapshot,
  type Trip,
} from '@trippocket/shared';
import {
  ChevronDown,
  CloudSun,
  IdCard,
  Luggage,
  Sparkles,
  Ticket,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { useChecklist, useTripBookings } from '../../data/hooks';
import { cachedFx } from '../../data/services/fxService';
import { HomeFxLines } from './HomeFxLines';
import {
  countWeatherKinds,
  formatForecastDate,
  formatTemps,
  weatherLook,
} from '../../domain/weather';
import { useTripWeather } from '../common/useTripWeather';
import { useEssentials } from '../essentials/useEssentials';
import { useTripAlerts } from '../weather/useTripAlerts';
import { HomeLabs } from './HomeLabs';
import { useTranslation } from '../../i18n';
import { WeatherIcon } from '../../shared/ui';

/** 준비 현황 펼침 상태 (이 기기) */
const OPEN_KEY = 'tp-prep-open';
/** 출발 7일 전 자동 펼침을 사용자가 접은 여행 id들 (docs/31 E1) */
const CLOSED_KEY = 'tp-prep-closed';
function closedTrips(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(CLOSED_KEY) ?? '[]') as unknown;
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

/**
 * 여행 전 홈 "준비 현황" (docs/16 B1, 사용자 결정 2026-10-24: 4장 + AI 추천 버튼).
 * 출발 30일 전부터. 모두 기기에 있는 값(준비물·예약·저장해 둔 환율)과 날씨 예보(3시간 저장)만 — 새 외부 호출은 날씨뿐.
 * 할 일 표시(주황 글자, 첫 이유 하나): 숙소 예약 없음 / 준비물 없음 / 출발 3일 전인데 준비물이 남음 / 필수 서류
 */
/** 홈 예약 개수 순서 */
const BOOKING_ORDER = [
  'flight',
  'lodging',
  'car',
  'train',
  'transfer',
  'restaurant',
  'tour',
  'ticket',
  'other',
] as const satisfies readonly Booking['kind'][];

export function PrepCards({
  trip,
  collapsed = false,
}: {
  trip: Trip;
  /** 여행 중: 늘 접힌 채로 시작하고 펼친 것을 기억하지 않는다 (사용자 요청 2026-11-06) */
  collapsed?: boolean;
}) {
  const { t } = useTranslation();
  const bookings = useTripBookings(trip.id) ?? [];
  const packing = useChecklist(trip.id, 'packing');
  // 달력과 같은 예보(2주 안), 그보다 먼 날은 작년 같은 날 기록
  const tripWeather = useTripWeather(trip);
  const weather = tripWeather[trip.startDate];
  // 예보가 나온 날만 모아 "맑음 3일 · 비 1일" (사용자 요청 2026-10-26)
  const forecastKinds = countWeatherKinds(Object.values(tripWeather).filter((w) => !w.year));
  const essentials = useEssentials(trip);
  const [fx, setFx] = useState<FxSnapshot | null>(null);
  const daysLeft = daysUntil(trip.startDate, todayIn(trip.timezone));
  // 출발 7일 전부터 여행지 특보(빨강·주황) 점 (docs/24 §2-2)
  const alerts = useTripAlerts(trip, daysLeft <= 7);
  const alertLevel = topAlertLevel(alerts);
  const currency = trip.destinations
    .map((d) => (d.countryCode ? COUNTRY_CURRENCY[d.countryCode] : undefined))
    .find((c) => c && c !== 'KRW');

  useEffect(() => {
    let alive = true;
    void cachedFx()
      .then((v) => alive && setFx(v))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);

  const live = bookings.filter((b) => !b.deletedAt);
  const lodgings = live.filter((b) => b.kind === 'lodging').length;
  // 예약 종류마다 개수 — 항공·숙소는 늘, 나머지는 있을 때만 (2026-12-17 사용자 요청)
  const bookingText = BOOKING_ORDER.map((kind) => ({
    kind,
    n: live.filter((b) => b.kind === kind).length,
  }))
    .filter(({ kind, n }) => n > 0 || kind === 'flight' || kind === 'lodging')
    .map(({ kind, n }) => `${t(`bookingKind.${kind}`)} ${n}`)
    .join(' · ');
  const packed = (packing ?? []).filter((p) => p.checked).length;
  const total = packing?.length ?? 0;
  const base = `/trips/${trip.id}`;
  // 국내 여행은 미국 달러 (2026-12-17 사용자 요청)
  const fxCode = currency ?? 'USD';
  const rate = fx?.rates[fxCode];
  const unit = HUNDRED_UNIT.has(fxCode) ? 100 : 1;
  // 이번에 직접 펼치거나 접은 값 (없으면 아래 규칙)
  const [choice, setChoice] = useState<boolean | null>(null);
  const [remembered] = useState(() => {
    if (collapsed) return false;
    try {
      return localStorage.getItem(OPEN_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [closedHere] = useState(() => closedTrips().includes(trip.id));
  // 확인할 것 — 점 대신 첫 번째 이유를 글자로 (사용자 결정 2026-11-23: 점만으로는 뜻을 알 수 없었다)
  const attention =
    lodgings === 0
      ? 'prep.attnLodging'
      : packing !== undefined && total === 0
        ? 'prep.attnPacking'
        : packing !== undefined && daysLeft <= 3 && packed < total
          ? 'prep.attnPackLeft'
          : essentials?.alert
            ? 'prep.attnDocs'
            : null;
  // 출발 7일 전부터 할 일이 남았으면 처음부터 펼친다 (docs/31 E1) — 그 여행에서 접으면 접힌 채 기억
  const autoOpen = !collapsed && daysLeft >= 0 && daysLeft <= 7 && attention !== null;
  const open = choice ?? ((autoOpen && !closedHere) || remembered);
  const toggleOpen = (v: boolean) => {
    setChoice(v);
    if (collapsed) return;
    try {
      localStorage.setItem(OPEN_KEY, v ? '1' : '0');
      if (autoOpen) {
        const rest = closedTrips().filter((id) => id !== trip.id);
        localStorage.setItem(CLOSED_KEY, JSON.stringify(v ? rest : [...rest, trip.id].slice(-20)));
      }
    } catch {
      // 기억 못 해도 이번에는 적용
    }
  };

  return (
    <section aria-label={t('prep.title')} className="flex flex-col gap-2">
      {/* 출발 전 시차·오프라인 준비·여행지 소개 (HomeLabs) */}
      {/* 여행 중에는 아래 오늘 일정 묶음에 같은 줄이 있어 뺀다 */}
      {!collapsed && <HomeLabs trip={trip} bookings={bookings} ongoing={false} />}
      {/* 기본은 한 줄 요약, 누르면 펼침 (docs/20 U3) — 펼침 상태는 이 기기에 기억 */}
      <button
        type="button"
        aria-expanded={open}
        onClick={() => toggleOpen(!open)}
        className="tabular flex items-center gap-2 rounded-card border border-line bg-surface px-3 py-2.5 text-left"
      >
        <span className="shrink-0 text-caption font-medium text-fg-muted">{t('prep.title')}</span>
        <span className="min-w-0 flex-1 truncate text-caption text-fg-sub">
          {/* 짐 목록이 비어 있으면(0/0) 요약에서 뺀다 — 펼치면 [짐 목록 만들기] 그대로 (2026-11-14 다듬기) */}
          {total > 0 && (
            <>
              <InlineIcon icon={Luggage} />
              {packed}/{total} ·{' '}
            </>
          )}
          <InlineIcon icon={Ticket} />
          {bookingText}
          {essentials && essentials.total > 0 && (
            <>
              {' · '}
              <InlineIcon icon={IdCard} />
              {essentials.done}/{essentials.total}
            </>
          )}
        </span>
        {attention && (
          <span className="shrink-0 text-caption font-semibold text-warning">{t(attention)}</span>
        )}
        <ChevronDown
          aria-hidden="true"
          className={`size-4 shrink-0 text-fg-muted transition-transform ${open ? 'rotate-180' : ''}`}
        />
      </button>
      {open && (
        <>
          <div className="grid grid-cols-2 gap-2">
            {/* 할 일 순서와 같게: 숙소(예약) → 짐 (docs/31 E1) */}
            <Card
              to={`${base}/bookings`}
              icon={Ticket}
              label={t('prep.bookings')}
              alert={lodgings === 0}
            >
              <span className="text-body-2">{bookingText}</span>
              {lodgings === 0 && (
                <span className="text-caption text-warning">{t('prep.noLodging')}</span>
              )}
            </Card>
            <Card
              to={`${base}/checklist`}
              icon={Luggage}
              label={t('prep.packing')}
              alert={packing !== undefined && (total === 0 || (daysLeft <= 3 && packed < total))}
            >
              {total === 0 ? (
                <span className="text-caption text-fg-muted">{t('prep.packingEmpty')}</span>
              ) : (
                <>
                  <span className="tabular text-body-1 font-semibold">
                    {packed}/{total}
                  </span>
                  <span className="h-1.5 overflow-hidden rounded-full bg-bg-subtle">
                    <span
                      className="block h-full rounded-full bg-primary"
                      style={{ width: `${Math.round((packed / total) * 100)}%` }}
                    />
                  </span>
                </>
              )}
            </Card>
            <Card
              to={`${base}/weather`}
              icon={CloudSun}
              label={t('prep.weather')}
              // 예보 날짜는 제목 오른쪽, 환율 카드와 같게 (2026-12-17 사용자 요청)
              note={
                weather && !weather.year ? `(${formatForecastDate(trip.startDate)})` : undefined
              }
              alert={alertLevel ?? false}
              alertLabel={alertLevel ? t('alerts.homeDot', { n: alerts.length }) : undefined}
            >
              {weather ? (
                <>
                  <span className="flex flex-wrap items-center gap-x-1.5">
                    <WeatherIcon kind={weatherLook(weather.code).kind} className="size-6" />
                    <span className="text-caption text-fg-sub">
                      {weatherLook(weather.code).label}
                    </span>
                    <span className="tabular text-body-2">{formatTemps(weather)}</span>
                  </span>
                  {weather.year ? (
                    <span className="text-micro text-fg-muted">
                      {t('prep.weatherPast', { yy: String(weather.year).slice(2) })}
                    </span>
                  ) : (
                    <>
                      <span className="tabular text-micro text-fg-muted">
                        {t('prep.weatherForecast')}
                      </span>
                      <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        {forecastKinds.map(({ kind, label, days }) => (
                          <span
                            key={kind}
                            role="img"
                            aria-label={t('prep.weatherDaysLabel', {
                              look: label,
                              n: days,
                            })}
                            className="tabular flex items-center gap-0.5 text-caption text-fg-sub"
                          >
                            <WeatherIcon kind={kind} className="size-4" />
                            {t('prep.weatherDays', { n: days })}
                          </span>
                        ))}
                      </span>
                    </>
                  )}
                </>
              ) : (
                <span className="text-caption text-fg-muted">
                  {daysLeft >= 14 ? t('prep.weatherLater') : t('prep.weatherNone')}
                </span>
              )}
            </Card>
            <Card
              to={`/fx?trip=${trip.id}`}
              icon={Wallet}
              label={t('prep.fx')}
              // 기준 날짜 "(26.12.10)" — 제목 오른쪽 (2026-12-17 사용자 요청)
              note={rate && fx?.date ? `(${fx.date.slice(2, 10).replace(/-/g, '.')})` : undefined}
            >
              {rate ? (
                <>
                  <span className="tabular text-body-2">
                    <span className="whitespace-nowrap">
                      {t('prep.fxValue', {
                        unit,
                        code: fxCode,
                        won: (rate * unit).toLocaleString('ko-KR', { maximumFractionDigits: 2 }),
                      })}
                    </span>
                  </span>
                  <HomeFxLines currency={fxCode} />
                </>
              ) : (
                <span className="text-caption text-fg-muted">{t('prep.fxOpen')}</span>
              )}
            </Card>
          </div>
          {/* 나라별 필수 항목 (docs/19) — 가로 전체 칸 */}
          {essentials && essentials.total > 0 && (
            <Link
              to={`/trips/${trip.id}/essentials`}
              className="relative flex flex-col gap-1 rounded-card border border-line bg-surface p-3"
            >
              <span className="flex items-center gap-1.5 text-caption font-medium text-fg-sub">
                <IdCard aria-hidden="true" className="size-4 text-primary" />
                {t('essentials.title')}
                <span className="tabular ml-auto pr-4 text-body-2 font-semibold text-fg">
                  {essentials.done}/{essentials.total}
                </span>
              </span>
              <span className="h-1.5 overflow-hidden rounded-full bg-bg-subtle">
                <span
                  className="block h-full rounded-full bg-primary"
                  style={{ width: `${Math.round((essentials.done / essentials.total) * 100)}%` }}
                />
              </span>
              <span className="truncate text-caption text-fg-muted">
                {essentials.next
                  ? t('essentials.next', { title: essentials.next.item.title })
                  : t('essentials.allDone')}
              </span>
              {essentials.alert && (
                <span
                  role="img"
                  aria-label={t('prep.needsAttention')}
                  className="absolute top-3 right-3 size-2 rounded-full bg-warning"
                />
              )}
            </Link>
          )}
          <Link
            to={`/ai?trip=${trip.id}`}
            className="flex h-12 items-center justify-center gap-2 rounded-card bg-primary-weak text-body-2 font-semibold text-primary"
          >
            <Sparkles aria-hidden="true" className="size-4" />
            {t('prep.ai', { place: trip.destinations[0]?.name ?? trip.title })}
          </Link>
        </>
      )}
    </section>
  );
}

function Card({
  to,
  icon: Icon,
  label,
  alert = false,
  alertLabel,
  note,
  children,
}: {
  to: string;
  icon: LucideIcon;
  label: string;
  /** 제목 오른쪽 작은 글자 (환율 기준 날짜) */
  note?: string | undefined;
  /** true = 할 일(주황 점), 'red'·'orange' = 여행지 특보 등급 점 */
  alert?: boolean | 'red' | 'orange';
  alertLabel?: string | undefined;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <Link
      to={to}
      className="relative flex min-h-24 flex-col gap-1.5 rounded-card border border-line bg-surface p-3"
    >
      {/* 좁은 화면은 날짜 표시를 다음 줄로 — 제목·날짜가 낱말 중간에서 끊기지 않게 (2026-12-25 화면 잘림 점검) */}
      <span className="flex flex-wrap items-center gap-x-1.5 text-caption font-medium text-fg-sub">
        <span className="flex items-center gap-1.5 whitespace-nowrap">
          <Icon aria-hidden="true" className="size-4 text-primary" />
          {label}
        </span>
        {note && (
          <span className="tabular font-normal whitespace-nowrap text-fg-muted">{note}</span>
        )}
      </span>
      {children}
      {alert && (
        <span
          role="img"
          aria-label={alertLabel ?? t('prep.needsAttention')}
          className={
            alert === 'red'
              ? 'absolute top-3 right-3 size-2.5 rounded-full bg-danger ring-2 ring-danger/20'
              : 'absolute top-3 right-3 size-2 rounded-full bg-warning'
          }
        />
      )}
    </Link>
  );
}

import { HeadingDot } from '../../shared/ui/HeadingDot';
import {
  addDays,
  alertQuery,
  findAirport,
  getTripDays,
  todayIn,
  type Booking,
  type DestinationAlert,
  type LocalDate,
} from '@trippocket/shared';
import { SafetyNotices } from './SafetyNotices';
import { QuarantineNotice } from './QuarantineNotice';
import { CalendarDays, CircleHelp, Plane } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { fetchAlerts } from '../../data/api/alerts';
import { dayFlags, typhoonDates, type WeatherFlag } from '../../domain/weatherFlags';
import { WeatherFlagChip } from '../common/WeatherFlagChip';
import { useParams } from 'react-router';
import { useTrip, useTripBookings } from '../../data/hooks';
import { formatTemps, weatherLook } from '../../domain/weather';
import { useTranslation } from '../../i18n';
import { formatMonthDay } from '../../shared/lib/dateFormat';
import { BottomSheet, IconButton, RollingSlot, TopBar, WeatherIcon, toast } from '../../shared/ui';
import { useRouteSheet } from '../../shared/hooks/useRouteSheet';
import { WeatherKindBadge } from './WeatherKindBadge';
import { KIND_ICON, weatherKind, type WeatherKind } from './weatherKind';

import { useWeatherDays, type TripDayWeather } from '../common/useTripWeather';
import { ClimateOddsLine } from './ClimateOddsLine';
import { DestinationAlerts } from './DestinationAlerts';
import { DayHoursSheet } from '../common/DayHoursSheet';
import { useLab } from '../../data/labsStore';
import { tempRange } from '../../domain/tempBar';
import { TempRangeBar } from './TempRangeBar';

/**
 * 날씨 정보 (사용자 요청 2026-10-26): 홈 "날씨 정보" 카드를 누르면.
 * 여행 날짜와 앞뒤 하루씩 목적지 날씨 + 항공편마다 출발 공항의 그날 날씨.
 * 2주 안은 예보, 그보다 먼 날은 작년 같은 날 기록 (Open-Meteo, 좌표·날짜만 보냄)
 */
export function WeatherPage() {
  const { t } = useTranslation();
  const { tripId } = useParams();
  const trip = useTrip(tripId);
  const bookings = useTripBookings(tripId) ?? [];
  const dest = trip?.destinations.find((d) => d.coords);
  const dates = trip
    ? [
        addDays(trip.startDate, -1),
        ...getTripDays(trip.startDate, trip.endDate),
        addDays(trip.endDate, 1),
      ]
    : [];
  // 미세먼지·자외선도 받아 날씨 옆 특이사항으로 (2026-12-23 사용자 요청)
  const weather = useWeatherDays(dest?.coords, trip?.timezone ?? 'Asia/Seoul', dates, true);
  // 목록에 실제로 있는 자료 종류 (예보·지난 날씨·작년 기록) — 종류 표시 칸 폭 맞춤용
  const range = tempRange(dates.flatMap((d) => (weather[d] ? [weather[d]] : [])));
  const kinds = (Object.keys(KIND_ICON) as WeatherKind[]).filter((k) =>
    dates.some((d) => weather[d] && weatherKind(weather[d]) === k),
  );
  const flights = bookings.filter((b) => b.kind === 'flight' && b.start.place);
  const { countries, points } = alertQuery(trip ?? { destinations: [] });
  const alerts = useAlertList(countries, points);
  const tz = trip?.timezone ?? 'Asia/Seoul';
  const dateKey = dates.join(',');
  // 태풍 영향이 있는 날 (특보의 시작~끝) — 일별·시간대별 특이사항에 "태풍 영향"
  const stormDays = useMemo(
    () => typhoonDates(alerts, tz, todayIn(tz), dateKey ? (dateKey.split(',') as LocalDate[]) : []),
    [alerts, tz, dateKey],
  );
  const [help, setHelp] = useState(false);
  // 날짜를 누르면 그날 시간대별 날씨 (사용자 요청 2026-11-04)
  const [hourDate, setHourDate] = useState<LocalDate | null>(null);
  // 공항 줄을 눌렀을 때는 그 공항의 시간별 날씨 (2026-12-17 사용자 요청 — 일별 줄과 같은 동작)
  const [airHours, setAirHours] = useState<TripDayWeather['hours'] | undefined>(undefined);
  const [hourOpen, setHourOpen] = useRouteSheet('weather-hours');
  if (!trip) return null;

  const label = (i: number) =>
    i === 0
      ? t('weatherPage.dayBefore')
      : i === dates.length - 1
        ? t('weatherPage.dayAfter')
        : t('weatherPage.dayN', { n: i });

  return (
    <div className="mx-auto min-h-dvh max-w-[560px] pb-10">
      {/* 날씨 종류 설명은 제목 옆 ? 버튼으로 (사용자 요청 2026-11-02) */}
      <TopBar
        title={t('weatherPage.title')}
        // 들어온 화면으로 (뒤로 갈 곳이 없으면 그 여행 일정, docs/35 A13)
        backTo={tripId ? `/trips/${tripId}/plan` : '/'}
        actions={
          <IconButton
            label={t('weatherPage.help')}
            icon={<CircleHelp />}
            onClick={() => setHelp(true)}
          />
        }
      />
      <div className="flex flex-col gap-5 px-5 pt-2 max-[380px]:px-4">
        <DestinationAlerts countries={countries} points={points} />
        <SafetyNotices countries={countries} />
        <QuarantineNotice countries={countries} />
        <section
          aria-label={t('weatherPage.dest', { place: dest?.name ?? trip.title })}
          className="flex flex-col gap-2"
        >
          <h2 className="text-caption font-medium text-fg-muted">
            <HeadingDot />
            {t('weatherPage.dest', { place: dest?.name ?? trip.title })}
          </h2>
          {/* 실험실 "먼 날 비 확률": 예보보다 먼 여행 날의 지난 10년 기록 (2026-12-15) */}
          <ClimateOddsLine
            coords={trip.undated ? undefined : dest?.coords}
            tz={trip.timezone}
            dates={getTripDays(trip.startDate, trip.endDate)}
          />
          <ul className="flex flex-col divide-y divide-line rounded-card border border-line">
            {dates.map((d, i) => (
              <DayRow
                key={d}
                title={label(i)}
                date={d}
                weather={weather[d]}
                range={range}
                flags={weather[d] ? dayFlags(weather[d], stormDays.has(d)) : []}
                kinds={kinds}
                outside={i === 0 || i === dates.length - 1}
                onOpen={() => {
                  if (!weather[d]?.hours) return toast(t('weatherPage.noHours'));
                  setAirHours(undefined);
                  setHourDate(d);
                  setHourOpen(true);
                }}
              />
            ))}
          </ul>
        </section>

        {flights.length > 0 && (
          <section aria-label={t('weatherPage.airports')} className="flex flex-col gap-2">
            <h2 className="text-caption font-medium text-fg-muted">
              <HeadingDot />
              {t('weatherPage.airports')}
            </h2>
            <ul className="flex flex-col divide-y divide-line rounded-card border border-line">
              {flights.map((b) => (
                <FlightWeather
                  key={b.id}
                  flight={b}
                  onOpen={(d, hours) => {
                    if (!hours) return toast(t('weatherPage.noHours'));
                    setAirHours(hours);
                    setHourDate(d);
                    setHourOpen(true);
                  }}
                />
              ))}
            </ul>
          </section>
        )}
      </div>
      <DayHoursSheet
        date={hourDate}
        hours={airHours ?? (hourDate ? weather[hourDate]?.hours : undefined)}
        // 공항 줄은 그 공항 값이 없어 특이사항을 붙이지 않는다
        air={!airHours && hourDate ? weather[hourDate]?.air : undefined}
        typhoon={!airHours && !!hourDate && stormDays.has(hourDate)}
        open={hourOpen}
        onOpenChange={setHourOpen}
      />
      <BottomSheet
        open={help}
        onOpenChange={setHelp}
        title={t('weatherPage.help')}
        autoFocusInput={false}
      >
        <ul className="flex flex-col gap-3 pb-2">
          {(['observed', 'forecast', 'lastYear'] as WeatherKind[]).map((k) => {
            const { Icon, color } = KIND_ICON[k];
            return (
              <li key={k} className="flex items-start gap-3">
                <Icon aria-hidden="true" className={`mt-0.5 size-5 shrink-0 ${color}`} />
                <span className="flex flex-col">
                  <span className="text-body-2 font-semibold">{t(`weatherPage.kind.${k}`)}</span>
                  <span className="text-caption whitespace-pre-line text-fg-sub">
                    {t(`weatherPage.kindDesc.${k}`)}
                  </span>
                </span>
              </li>
            );
          })}
        </ul>
        <p className="text-micro text-fg-muted">{t('weatherPage.source')}</p>
      </BottomSheet>
    </div>
  );
}

function DayRow({
  title,
  date,
  weather,
  flags,
  kinds,
  outside = false,
  range,
  onOpen,
}: {
  title: string;
  date: LocalDate;
  weather: TripDayWeather | undefined;
  /** 목록 전체 최저·최고 — 실험실 "기온 범위 막대" (없으면 막대 없음) */
  range: { lo: number; hi: number } | null;
  /** 그날 특이사항 — 하나면 고정, 둘 이상이면 한 줄씩 넘기는 전광판 (2026-12-23 사용자 선택 B) */
  flags: readonly WeatherFlag[];
  /** 이 목록에 있는 자료 종류 — 종류 표시 칸 폭을 이것들 중 가장 긴 것에 맞춘다 */
  kinds: readonly WeatherKind[];
  outside?: boolean;
  onOpen: () => void;
}) {
  const { t } = useTranslation();
  const look = weather ? weatherLook(weather.code) : null;
  const bar = useLab('tempBar') && weather && range;
  return (
    <li className={outside ? 'bg-bg-subtle/60' : undefined}>
      <button
        type="button"
        onClick={onOpen}
        aria-label={t('weatherPage.openHours', { date: formatMonthDay(date) })}
        className="flex w-full flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5 text-left max-[380px]:gap-x-2 max-[380px]:px-3 tight:gap-x-2"
      >
        {/* 좁은 화면(380px 이하)은 예보·지난 날씨 표시를 날짜 아래로 옮겨 한 칸을 아낀다 (2026-12-24 사용자 요청) */}
        <span className="flex w-20 shrink-0 flex-col max-[380px]:w-[72px]">
          <span className="text-caption font-medium text-fg-sub">{title}</span>
          <span className="tabular text-body-2">{formatMonthDay(date)}</span>
          {weather && (
            <span className="hidden max-[380px]:block">
              <WeatherKindBadge kind={weatherKind(weather)} />
            </span>
          )}
        </span>
        {weather && look ? (
          // 좁은 화면은 특이사항(미세먼지 매우 나쁨 등)을 기온 아래 줄로 — 오른쪽이 잘리지 않게 (2026-12-24)
          <span className="flex min-w-0 flex-1 items-center gap-3 tight:gap-2 max-[380px]:flex-col max-[380px]:items-start max-[380px]:gap-1">
            {/* 예보·지난 날씨·작년 기록은 날짜와 날씨 그림 사이에 (사용자 요청 2026-11-03) */}
            {/* 종류 표시는 이 목록에 있는 것 중 가장 긴 폭으로 — 줄마다 그림·전광판이 같은 세로줄에, 없는 종류 자리는 비우지 않게 (사용자 요청 2026-11-23) */}
            <span className="inline-grid shrink-0 whitespace-nowrap max-[380px]:hidden">
              {/* 폭만 잡는 복사본 — 글자는 CSS로만 그려 화면 읽기·검색에 두 번 잡히지 않게 */}
              {kinds.map((k) => (
                <span
                  key={k}
                  aria-hidden="true"
                  data-label={t(`weatherPage.kind.${k}`)}
                  className="invisible col-start-1 row-start-1 inline-flex items-center gap-0.5 text-micro before:order-last before:content-[attr(data-label)]"
                >
                  <CalendarDays className="size-3.5" />
                </span>
              ))}
              <span className="col-start-1 row-start-1">
                <WeatherKindBadge kind={weatherKind(weather)} />
              </span>
            </span>
            {/* 날씨 그림 바로 옆에 흐림 ↔ 12°/20° 전광판 (사용자 요청 2026-11-23: 그림과 글자 사이를 붙이고, 좁은 화면은 글자 한 단계 작게).
                칸 폭은 둘 중 넓은 것에 고정하고 왼쪽 정렬 — 바뀔 때 글자가 좌우로 움직이지 않게 */}
            <span className="flex min-w-0 items-center gap-1">
              <WeatherIcon kind={look.kind} className="size-7 shrink-0 tight:size-6" />
              <RollingSlot
                reserve
                align="start"
                className="min-w-0 whitespace-nowrap"
                items={[
                  <span key="look" className="text-body-2 tight:text-caption">
                    {look.label}
                  </span>,
                  <span key="temps" className="tabular text-body-1 font-semibold tight:text-body-2">
                    {formatTemps(weather)}
                  </span>,
                ]}
              />
            </span>
            {flags.length > 0 && (
              <RollingSlot
                className="min-w-0 shrink!"
                items={flags.map((f) => (
                  <WeatherFlagChip key={f.key} flag={f} />
                ))}
              />
            )}
          </span>
        ) : (
          <span className="flex-1 text-caption text-fg-muted">{t('prep.weatherNone')}</span>
        )}
        {/* 실험실 "기온 범위 막대" (5차): 날씨 칸 아래 한 줄, 날짜 칸 폭만큼 들여서 */}
        {bar && (
          <span className="basis-full pl-23 tight:pl-22 max-[380px]:pl-20 max-[380px]:tight:pl-20">
            <TempRangeBar min={weather.min} max={weather.max} range={range} />
          </span>
        )}
      </button>
    </li>
  );
}

/**
 * 항공편마다 출발 공항(출발일)·도착 공항(도착일) 날씨 (2026-10-27 사용자 요청: 편명·공항 코드가 잘리지 않게, 두 공항 모두).
 * 공항 목록에 좌표가 있는 공항만 날씨를 받는다
 */
type OpenHours = (date: LocalDate, hours: TripDayWeather['hours'] | undefined) => void;

function FlightWeather({ flight, onOpen }: { flight: Booking; onOpen: OpenHours }) {
  const { t } = useTranslation();
  const from = flight.start.place ? findAirport(flight.start.place) : undefined;
  const to = flight.end?.place ? findAirport(flight.end.place) : undefined;
  return (
    <li className="flex flex-col gap-1 px-4 py-2.5">
      <span className="flex flex-wrap items-center gap-x-1.5 text-body-2 font-semibold break-words">
        <Plane aria-hidden="true" className="size-4 shrink-0 text-primary" />
        {flight.title}
        {/* 제목에 이미 공항 코드가 있으면(예: "IT603 ICN→TPE") 경로를 다시 쓰지 않는다 (2026-10-27) */}
        {(from || flight.start.place) &&
          !flight.title
            .toUpperCase()
            .includes((from?.iata ?? flight.start.place ?? '').toUpperCase()) && (
            <span className="tabular font-normal text-fg-sub">
              {from?.iata ?? flight.start.place}
              {flight.end?.place ? ` → ${to?.iata ?? flight.end.place}` : ''}
            </span>
          )}
      </span>
      <AirportDay
        role={t('weatherPage.depart')}
        place={flight.start.place}
        date={flight.start.date}
        time={flight.start.time}
        tz={flight.start.timezone}
        onOpen={onOpen}
      />
      {flight.end?.place && flight.end.date && (
        <AirportDay
          role={t('weatherPage.arrive')}
          place={flight.end.place}
          date={flight.end.date}
          time={flight.end.time}
          tz={flight.end.timezone}
          onOpen={onOpen}
        />
      )}
    </li>
  );
}

/** 공항 하루 날씨 — 글씨 크기·전광판·누르면 시간별 날씨는 일별 줄과 같게 (2026-12-17 사용자 요청) */
function AirportDay({
  role,
  place,
  date,
  time,
  tz,
  onOpen,
}: {
  role: string;
  place: string | undefined;
  date: LocalDate;
  time?: string | undefined;
  tz?: string | undefined;
  onOpen: OpenHours;
}) {
  const { t } = useTranslation();
  const airport = place ? findAirport(place) : undefined;
  const weather = useWeatherDays(airport?.coords, tz ?? 'Asia/Seoul', [date])[date];
  const look = weather ? weatherLook(weather.code) : null;
  const name = airport ? `${airport.name} (${airport.iata})` : place;
  return (
    <button
      type="button"
      onClick={() => onOpen(date, weather?.hours)}
      aria-label={t('weatherPage.openAirportHours', {
        place: name ?? '',
        date: formatMonthDay(date),
      })}
      className="flex w-full items-center gap-3 py-1 pl-5.5 text-left tight:gap-2"
    >
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-caption break-words text-fg-sub">
          <span className="font-medium">{role}</span> {name}
        </span>
        {/* 예보인지, 지난 기록인지, 작년 같은 날 기록인지 — 날짜·시각 오른쪽에 (2026-11-03) */}
        <span className="flex flex-wrap items-center gap-x-1.5">
          <span className="tabular text-body-2">
            {formatMonthDay(date)}
            {time ? ` ${time}` : ''}
          </span>
          {weather && (
            <span className="whitespace-nowrap">
              <WeatherKindBadge kind={weatherKind(weather)} />
            </span>
          )}
        </span>
      </span>
      {weather && look ? (
        <span className="flex shrink-0 items-center gap-1">
          <WeatherIcon kind={look.kind} className="size-7 shrink-0 tight:size-6" />
          <RollingSlot
            reserve
            align="start"
            className="min-w-0 whitespace-nowrap"
            items={[
              <span key="look" className="text-body-2 tight:text-caption">
                {look.label}
              </span>,
              <span key="temps" className="tabular text-body-1 font-semibold tight:text-body-2">
                {formatTemps(weather)}
              </span>,
            ]}
          />
        </span>
      ) : (
        <span className="shrink-0 text-caption text-fg-muted">{t('prep.weatherNone')}</span>
      )}
    </button>
  );
}

/** 여행지 특보 목록 (특보 칸과 같은 요청 — 1시간 기기 보관이라 한 번만 받는다) */
function useAlertList(countries: readonly string[], points: readonly string[]): DestinationAlert[] {
  const key = [...new Set(countries)].sort().join(',');
  const pointKey = [...new Set(points)].sort().join(',');
  const [got, setGot] = useState<{ key: string; list: DestinationAlert[] } | null>(null);
  useEffect(() => {
    if (!key) return;
    let alive = true;
    void fetchAlerts(key.split(','), pointKey ? pointKey.split(',') : []).then((r) => {
      if (alive) setGot({ key: `${key}|${pointKey}`, list: r?.data.alerts ?? [] });
    });
    return () => {
      alive = false;
    };
  }, [key, pointKey]);
  return got && got.key === `${key}|${pointKey}` ? got.list : NO_ALERTS;
}
const NO_ALERTS: DestinationAlert[] = [];

import { isNearLodging, lodgingsOfDay } from '../../domain/lodging';
import { airportColorIndex } from '../../domain/airportColors';
import { routeColor } from '../../shared/ui/routeColor';
import { useSettings } from '../../data/settingsStore';
import { InlineIcon } from '../../shared/ui/InlineIcon';
import {
  addDays,
  todayIn,
  type Booking,
  type Coords,
  type ItineraryItem,
  type LocalDate,
  type Trip,
} from '@trippocket/shared';
import {
  BedDouble,
  Sparkles,
  ChevronDown,
  GitFork,
  ChevronRight,
  EggFried,
  Ellipsis,
  Haze,
  Luggage,
  MoonStar,
  Plus,
  Route,
  SunMedium,
} from 'lucide-react';
import {
  currentItemId,
  dayDistance,
  dayModeMinutes,
  dayLegs,
  routePoints,
  stationEnds,
  pastItemIds,
  visitableItemIds,
  FAR_LEG_KM,
  isAirItem,
} from '../../domain/dayTools';
import { DayMiniMap } from './DayMiniMap';
import { type Visit } from '../../domain/visit';
import { flightSignature, flightsToReconfirm } from '../../domain/flightCheck';
import { confirmFlight, useFlightChecks } from '../../data/flightCheckStore';
import { timeIn, useMinuteClock } from '../../shared/hooks/useMinuteClock';
import { memo, useEffect, useMemo, useState, Fragment, useRef } from 'react';
import { bookingDrift } from '../../domain/bookingDrift';
import { DriftNote } from './DriftNote';
import { DayDistanceLine } from './DayDistanceLine';
import { LuggageHint } from './LuggageHint';
import { RainNote } from './RainNote';
import { SeaNote } from './SeaNote';
import { TransportStatusLine } from '../bookings/TransportStatusLine';
import { itemTransport } from '../../domain/transportStatus';
import { useSeaWaves } from './useSeaWaves';
import { useKrBeaches } from './useKrBeaches';
import { useKrCrowdDays } from './useKrCrowd';
import { CrowdNote } from './CrowdNote';
import { seaKey, seaSpotCoords } from '../../domain/beachSpot';
import { rainAt } from '../../domain/rainHours';
import type { LuggageGap } from '../../domain/luggage';
import type { MapApp } from '../../shared/lib/directions';
import { useTranslation } from '../../i18n';
import { type BookingRow, type LodgingNight } from '../../domain/lodging';
import { cn } from '../../shared/lib/cn';
import { formatMonthDay } from '../../shared/lib/dateFormat';
import { IconButton, routeStyle, ROUTE_LINE_CLASS, useRouteLine } from '../../shared/ui';
import { sunSlot } from '../../domain/sun';
import { dayRecap, nearbyWishes } from '../../domain/dayExtras';
import { lateNightAt } from '../../domain/travelExtras';
import { airWarnings } from '../../domain/air';
import { weatherCautionsAt } from '../../domain/weather';
import { DayNoteField } from './DayNoteField';
import { useClosedDays } from './useClosedDays';
import { useTripDayNotes } from '../../data/hooks';
import { ShorterOrderHint } from './ShorterOrderHint';
import { type DayPlanInfo } from './usePlanView';
import { distanceKm, formatDistance, legMeasure, walkMinutes } from '@trippocket/shared';
import { DayWeatherBadge } from '../common/DayWeatherBadge';
import { useLab } from '../../data/labsStore';
import { CheckoutChecks } from './CheckoutChecks';
import { DayWeatherLines } from './DayWeatherLines';
import { DayRoll } from './DayRoll';
import { type TripDayWeather } from '../common/useTripWeather';
import { RollingSlot } from '../../shared/ui';
import { useStuck } from '../../shared/hooks/useStuck';
import { starNightOf } from '../../domain/starNight';
import { AttachedBooking } from './AttachedBooking';
import { BookingLine } from './BookingLine';
import { LegLine } from './LegLine';
import { LegModeSheet } from './LegModeSheet';
import { legModesOf, legModesPatch, withTransferTaxi } from '../../domain/legModes';
import { roughLegMin } from '../../domain/legRough';
import { legKey, useLegEtas } from '../../data/api/legEta';
import { suggestLegMode } from '../../domain/labIdeas';
import { shownLegMin } from '../../domain/driveTraffic';
import { itemRepo } from '../../data/repositories/itemRepo';
import { useChangedItems, clearChanged } from '../../data/changedItems';
import { fillPlaceCoords, fillStationCoords } from '../../data/placeCoordsFill';
import { ItemRow } from './ItemRow';
import { SunLine } from './SunLine';

/** 장소 맞춤 팁 앞 아이콘 (2026-11-04 이모지 → 선 아이콘) */

/**
 * 하루 칸. 넘겨받는 값이 같으면 다시 그리지 않는다 (docs/35 A3) — 일정 화면은 날짜별 값을 미리 묶고 함수는 고정해서 넘긴다.
 * 오늘이면 칸 안에서 1분 시계를 따로 구독한다
 */
/** 도착역에서 숙소까지 이만큼이면 걸어서 (docs/35 B8) */
const WALKABLE_KM = 1.5;

/** 역 사이 직선거리: 10km 넘으면 정수 km ("212km", 사용자 요청 2026-12-10) */
const rideKm = (km: number) => (km >= 10 ? `${Math.round(km)}km` : formatDistance(km));

export const DaySection = memo(function DaySection({
  date,
  index,
  items: dayItems,
  isToday,
  isPast,
  canEdit,
  onAdd,
  onOpen,
  onMenu,
  lodging,
  onLodging,
  bookingRows,
  bookingById,
  bookingSpots,
  onBooking,
  hideWhenEmpty,
  weather,
  onWeather,
  breakfast,
  timezone,
  onVisitItem,
  historyOf,
  luggage,
  mapCtx,
  sun,
  lodgingCoords,
  wishes,
  checkouts,
  holiday,
  plan,
  onPlans,
  noteTrip,
  tripRange,
  onRouteMap,
  onUnfold,
}: {
  /** 설정 "노선도": 미니맵을 누르면 여행 전체 노선도 */
  onRouteMap: () => void;
  /** 위 날짜·지도 줄을 접었으면: 날짜 머리 오른쪽 끝의 펴기 버튼 */
  onUnfold?: (() => void) | undefined;
  /** 실험실 "하루 한 줄 기록": 오늘·지난 날이면 그 여행 (아니면 칸 없음) */
  noteTrip?: Trip | undefined;
  /** 실험실 "더 한산한 날": 여행 기간 (켰을 때만 넘긴다) */
  tripRange?: { from: string; to: string } | undefined;
  /** Plan B (실험실): 그날 플랜 정보 · 날짜 머리글을 누르면 플랜 시트 */
  plan?: DayPlanInfo | undefined;
  onPlans?: ((date: LocalDate) => void) | undefined;
  /** 지난 일정 방문·미방문 (미방문이면 저장 탭에도 담는다) */
  onVisitItem: (item: ItineraryItem, visit: Visit | null) => void;
  /** 지도 앱·나라 (실내 찾기 등 지도 검색, docs/35 B18) */
  mapCtx?:
    { mapApp: MapApp; countryCode: string | undefined; dest?: string | undefined } | undefined;
  /** 체크아웃 뒤 출발까지 긴 날 (실험실 "짐 맡기기 안내", docs/35 B7) */
  luggage?: { gap: LuggageGap; mapApp: MapApp; countryCode: string | undefined } | null;
  /** 이 일정 장소를 예전에 방문한 날 */
  historyOf: (item: ItineraryItem) => { date: string; trip: string }[];
  weather?: TripDayWeather | undefined;
  /** 날씨를 누르면 그날 시간대별 날씨 (사용자 요청 2026-12-03) */
  onWeather?: ((date: LocalDate) => void) | undefined;
  /** 실험실 "근처 가고 싶은 곳": 날짜 없는 가고 싶은 곳 */
  wishes?: ItineraryItem[] | undefined;
  /** 현지 공휴일 이름 (설정 "일정") */
  holiday?: string | undefined;
  /** 실험실 "오늘 체크아웃": 그날 체크아웃하는 숙소 */
  checkouts?: { title: string; time?: string | undefined }[] | undefined;
  /** 그날 밤 숙소 좌표 (마지막 장소 → 숙소 거리) */
  lodgingCoords?: { lat: number; lng: number } | undefined;
  /** 일출·일몰 (현지 시각) — 일정 사이 시간 순서 자리에 한 줄씩 */
  sun?: { rise: string; set: string } | null;
  /** 여행지 시간대 — 당일 진행 중인 일정 계산 */
  timezone: string;
  /** 그날 아침 조식이 있는 숙소 */
  breakfast?: Booking | null;
  date: LocalDate | null;
  index: number;
  items: ItineraryItem[];
  isToday: boolean;
  /** 지난 날 (설정에서 켜면 흐리게) */
  isPast: boolean;
  canEdit: boolean;
  /** 날짜를 받는 함수 — 일정 화면이 날짜마다 새 함수를 만들지 않게 (메모, docs/35 A3) */
  onAdd: (date: LocalDate | null) => void;
  onOpen: (item: ItineraryItem) => void;
  onMenu: (date: LocalDate | null) => void;
  lodging: LodgingNight | null;
  onLodging: (booking: Booking) => void;
  bookingRows: BookingRow[];
  /** 예약에서 넘어온 일정의 원래 예약 (점선 테두리·탑승권 모양) */
  bookingById: ReadonlyMap<string, Booking>;
  /** 예약에서 들어간 일정의 좌표 (예약 id → 좌표) — 좌표 없는 숙소 예약의 "(숙소 근처)"용 */
  bookingSpots?: ReadonlyMap<string, { lat: number; lng: number }>;
  onBooking: () => void;
  hideWhenEmpty: boolean;
}) {
  const { t } = useTranslation();
  // 픽업·드랍 다음 구간은 고른 수단이 없으면 택시, 거리는 타는 곳부터 (2026-12-17 사용자 요청)
  const items = useMemo(
    () =>
      withTransferTaxi(dayItems, (i) => {
        const b = i.bookingId ? bookingById.get(i.bookingId) : undefined;
        return i.kind === 'transport' && b?.kind === 'transfer';
      }),
    [dayItems, bookingById],
  );
  const myNotes = useTripDayNotes(noteTrip && date ? noteTrip.id : undefined);
  const savedNote = myNotes?.find((n) => n.date === date)?.text ?? '';
  // 사이에 낀 예약·이동은 건너뛰고 앞 장소 기준으로 (2026-11-26)
  // 역·터미널 예약은 이전 장소 → 출발역, 도착역 → 다음 장소 (2026-12-03)
  const rideOf = (i: ItineraryItem) => (i.bookingId ? bookingById.get(i.bookingId) : undefined);
  const endsOf = (i: ItineraryItem) => {
    const b = i.bookingId ? bookingById.get(i.bookingId) : undefined;
    const e = stationEnds(i, b);
    // 픽업·드랍은 다음 구간이 그 차를 탄 길 → 타는 곳(숙소·공항)부터 잰다 (2026-12-17).
    // 타는 곳 좌표가 없으면 앞 장소(숙소 일정 등)부터 — 내리는 곳(공항)부터 재면 공항 → 공항 0km라 칸이 비었다 (2026-12-22 사용자 신고)
    return e && b?.kind === 'transfer' ? { enter: e.enter, exit: e.enter, keepPrev: true } : e;
  };
  // 일정 사이 구간은 늘 (이동 수단으로 재기, 2026-12-07). 다음 장소까지 거리도 늘 켜짐 (2026-12-14 사용자 요청)
  const allLegs = dayLegs(items, endsOf);
  const legTo = allLegs;
  // 잴 수 있는 수단을 골랐는데 구간이 없으면 앞뒤 일정 중 좌표가 빈 쪽을 한 번 찾는다 (2026-12-10):
  // 주소만 있는 장소는 주소로, 기차·버스 예약은 앞 일정이면 도착역·이 일정이면 출발역 이름으로
  const stationBooking = (it: ItineraryItem) => {
    const b = it.kind === 'transport' && it.bookingId ? bookingById.get(it.bookingId) : undefined;
    return b && (b.kind === 'train' || b.kind === 'transfer') ? b : undefined;
  };
  type Fill = { b: Booking; side: 'start' | 'end' } | { item: ItineraryItem };
  const fills: Fill[] = canEdit
    ? items.flatMap((it, i): Fill[] => {
        if (i === 0 || allLegs.has(it.id) || !legMeasure(legModesOf(it))) return [];
        const prev = items[i - 1]!;
        return [
          { it: prev, side: 'end' as const },
          { it, side: 'start' as const },
        ].flatMap(({ it: x, side }): Fill[] => {
          const b = stationBooking(x);
          if (b) return (side === 'end' ? b.end : b.start)?.coords ? [] : [{ b, side }];
          return x.place && !x.place.coords ? [{ item: x }] : [];
        });
      })
    : [];
  const fillsKey = fills.map((f) => ('b' in f ? `${f.b.id}|${f.side}` : f.item.id)).join(',');
  useEffect(() => {
    for (const f of fills)
      void ('b' in f ? fillStationCoords(f.b, f.side) : fillPlaceCoords(f.item));
    // 대상이 바뀔 때만
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fillsKey]);
  /** 구간 양 끝 중 Google 좌표가 있으면 Google 길찾기만 (약관) */
  /** i 이하에서 메모가 아닌 마지막 일정 (메모 건너뛴 구간의 출발) */
  const prevStop = (i: number) => {
    let j = i;
    while (j > 0 && items[j]!.kind === 'note') j--;
    return j;
  };
  const googleLeg = (i: number) =>
    items[i + 1]?.place?.coordsSource === 'google' ||
    items
      .slice(0, i + 1)
      .reverse()
      .find((x) => x.place?.coords)?.place?.coordsSource === 'google';
  // 2026-10-27 정식: 하루 일정 글로 복사·하루 동선 지도
  const stationStayOn = useSettings((st) => st.stationToStay);
  const luggageOn = useSettings((st) => st.luggageHold);
  const rainOn = useSettings((st) => st.rainHours);
  const distanceOn = useSettings((st) => st.dayDistance) && !!date;
  // 수단마다 잰 시간 (2026-12-11): 구간 줄에서 잰 시간을 같은 칸으로 더한다
  const etaResults = useLegEtas((s) => (distanceOn ? s.results : null));
  const etaOf = (it: ItineraryItem, leg: { from: Coords; to: Coords }) =>
    etaResults?.[legKey(it.id, legModesOf(it), leg.from, leg.to)]?.eta;
  // 버스+지하철처럼 조합으로 잰 구간은 실제로 탄 수단마다 나눠 더한다 (사용자 요청 2026-12-12)
  const partsOf = (it: ItineraryItem, leg: { from: Coords; to: Coords }) => etaOf(it, leg)?.parts;
  const distance = distanceOn
    ? dayDistance(items, endsOf, partsOf, (it, leg) => etaOf(it, leg)?.km)
    : null;
  // 차 구간 출발 시각 = 앞 장소의 끝(없으면 시작) 시각 — 교통 예측·막힘 어림에 (2026-12-15)
  const departOf = (it: ItineraryItem) => {
    const k = items.indexOf(it);
    const prev = k > 0 ? items[prevStop(k - 1)] : undefined;
    return prev?.endTime ?? prev?.startTime;
  };
  const modeMin = etaResults
    ? dayModeMinutes(
        items,
        endsOf,
        (it, leg) =>
          shownLegMin(etaOf(it, leg), legModesOf(it), date, departOf(it))?.min ??
          // 페리·케이블카 어림 (2026-12-17)
          roughLegMin(legModesOf(it), distanceKm(leg.from, leg.to), [
            it.title,
            it.place?.name ?? '',
          ]) ??
          undefined,
        partsOf,
      )
    : {};
  // 설정 "일정" (2026-10-27 실험실에서 정식)
  const nearbyOn = useSettings((st) => st.nearbyWish);
  // 여행 기록 (2026-12-15): 하루 돌아보기는 한 줄 기록과 같은 칸 (설정 dayNote 하나로)
  const recapOn = useSettings((st) => st.dayNote);
  // 체크아웃 시각·날씨 주의는 늘 켜짐 (2026-12-14)
  // 늦은 귀가 안내 (설정 "일정" — 2026-10-28 실험실에서 정식)
  const lateOn = useSettings((st) => st.lateNight);
  // 여행 당일: 현지 시각으로 지금 진행 중인 일정 (1분마다 다시 계산)
  const now = useMinuteClock(isToday);
  const nowTime = isToday ? timeIn(timezone, now) : null;
  const nowId = nowTime ? currentItemId(items, nowTime) : null;
  // 실험실 "방문 기록": 지난 일정에 [방문][미방문] (보기 전용이면 없음)
  const visitOn = canEdit;
  // 출발 전날~출발 날 항공편은 [확인]을 누를 때까지 빨갛게 (이 기기 기록)
  const flightChecks = useFlightChecks();
  const allBookings = [...bookingById.values()];
  const airportColors = airportColorIndex(allBookings);
  const dayLodgings = date ? lodgingsOfDay(allBookings, date) : [];
  /** 항공 예약에서 온 "○○ 도착" 일정이면 그 도착 공항 색 */
  const arrivalColorOf = (item: ItineraryItem) => {
    const b = item.bookingId ? bookingById.get(item.bookingId) : undefined;
    if (b?.kind !== 'flight' || item.transport || !b.end?.place) return undefined;
    const i = airportColors.get(b.end.place.trim().toUpperCase());
    return i === undefined ? undefined : routeColor(i).line;
  };
  const today = todayIn(timezone);
  const recheck = new Set(flightsToReconfirm(allBookings, today, flightChecks).map((b) => b.id));
  const nowAt = timeIn(timezone, now) ?? '00:00';
  // 지난 일정 (방문 표시·오늘 접기가 같이 쓴다 — 한 번만 계산)
  const pastIds = visitOn || isToday ? pastItemIds(items, today, nowAt) : null;
  const past = visitOn ? pastIds : null;
  // 방문·미방문 버튼: 지난 일정 + 지금 진행 중인 일정과 그 앞 일정 (사용자 요청 2026-11-17)
  const visitable = visitOn ? visitableItemIds(items, today, nowAt) : null;
  // 여행 중 오늘: 지난 일정은 여행 모드처럼 접어 둔다 — [지난 일정 N]으로 펼침 (사용자 요청 2026-11-10)
  const [pastOpen, setPastOpen] = useState(false);
  const [legFor, setLegFor] = useState<ItineraryItem | null>(null);
  // 이동 수단 추천·새로 바뀐 일정 (설정)
  const suggestOn = useSettings((st) => st.legSuggest) && canEdit;
  // 2026-12-14 정식(늘 켜짐): 바다 일정 장소마다 그날 최대 파고 (docs/34 §4.3)
  const waves = useSeaWaves(items, date, timezone, true);
  // 국내 공식 해수욕장이면 기상청 파고·수온·물때 (15102239)
  const krBeach = useKrBeaches(items, date, true);
  // 관광지 방문 집중률 (한국관광공사 15128555): 국내 여행만, 늘 켜짐 (2026-12-14 사용자 요청)
  const { rates: crowd, quiet: quietDays } = useKrCrowdDays(
    items,
    date,
    mapCtx?.countryCode === 'KR' ? (mapCtx.dest ?? '') : null,
    true,
    tripRange,
  );
  const changed = useChangedItems(useSettings((st) => st.groupChanges));
  const todayPast = isToday ? pastIds : null;
  const folded = todayPast && !pastOpen ? todayPast : null;
  // 그날 노선 선 위치를 실제 번호 원 가운데로 맞춘다 (2026-11-10)
  const routeRef = useRef<HTMLOListElement | null>(null);
  useRouteLine(routeRef);
  // 쉬는 날 확인 (2026-12-15 정식, 늘 켜짐): 오늘 이후 날, 그날 칸이 보일 때만 OSM 영업시간을 묻는다
  const sectionRef = useRef<HTMLElement | null>(null);
  const headRef = useRef<HTMLDivElement>(null);
  useStuck(headRef);
  // 실험실 "별 보기 좋은 밤" (2026-12-22): 예보가 있는 날 밤 맑고 달이 어두우면 한 줄
  const starOn = useSettings((st) => st.starNight);
  // 실험실 5차 (2026-12-24): 숙소 떠나기 전 확인 · 오늘 옷차림 · 예보 바뀐 날
  const checkoutListOn = useLab('checkoutList');
  const outfitOn = useLab('outfitTip');
  const shiftOn = useLab('forecastShift');
  const weatherLinesOn = outfitOn || shiftOn;
  const closedDays = useClosedDays(
    items,
    date && date >= today ? date : null,
    !!holiday,
    true,
    sectionRef,
  );
  // 전체 보기에서 빈 "가고 싶은 곳"은 머리와 [추가] 버튼만 (사용자 요청 2026-12-13) — 고칠 수 없으면 숨긴다
  if (hideWhenEmpty && items.length === 0 && !canEdit) return null;
  // 오늘 진행률 (2026-10-27 정식): 메모는 빼고, 방문(파랑)·미방문(빨강)을 칸에 채운다
  const tracked = items.filter((i) => i.kind !== 'note');
  const nearby = nearbyOn && wishes ? nearbyWishes(items, wishes) : [];
  const outs = checkouts ?? [];
  const recap = recapOn && date && date <= today ? dayRecap(items) : null;
  // 날씨 주의: 예보(작년 기록 아님)가 있는 날만, 일정 시각마다 시간별 예보로 (2026-10-28)
  const forecast = date && weather && !weather.year ? weather : null;
  const star =
    starOn && date && forecast && !forecast.past
      ? starNightOf(date, timezone, forecast.hours?.code)
      : null;
  const lateAt = lateOn && date ? lateNightAt(items) : null;
  // 그날 마지막 장소 → 숙소 (직선거리)
  // 기차로 끝나면 도착역에서 (2026-12-03)
  const lastCoords = routePoints(tracked, endsOf).at(-1);
  const toLodgingKm =
    lodging && lodgingCoords && lastCoords ? distanceKm(lastCoords, lodgingCoords) : null;
  // 실험실 "도착역에서 숙소까지" (docs/35 B8): 그날 마지막이 도착역이 있는 기차·버스 예약이면
  const lastTracked = tracked.at(-1);
  const stationStay = stationStayOn && !!lastTracked && !!endsOf(lastTracked)?.exit && !!lodging;
  // 일출·일몰이 들어갈 자리 (일정 번호 앞, items.length면 맨 끝)
  const riseAt = sun ? sunSlot(items, sun.rise) : -1;
  const setAt = sun ? sunSlot(items, sun.set) : -1;
  // 날씨·오늘·Plan B 번갈아 보이는 칸 (날씨를 누를 수 있으면 버튼 안에)
  const rolling = (
    <RollingSlot
      reserve={!plan?.plan}
      items={[
        weather?.year && <DayWeatherBadge key="wp" weather={weather} part="past" />,
        weather && <DayWeatherBadge key="w" weather={weather} part="info" />,
        isToday && (
          <span
            key="today"
            className="rounded-full bg-primary-weak px-2 py-0.5 text-micro whitespace-nowrap text-primary"
          >
            {t('date.today')}
          </span>
        ),
        plan?.plan && (
          <span
            key="plan"
            className="max-w-36 truncate rounded-full bg-warning/15 px-2 py-0.5 text-micro whitespace-nowrap text-fg"
          >
            {t(plan.by === 'auto' ? 'planB.badgeAuto' : 'planB.badgePick', {
              name: plan.plan.name,
            })}
          </span>
        ),
      ].filter(Boolean)}
    />
  );
  const visited = tracked.filter((i) => i.visit === 'visited' || i.done).length;
  const skipped = tracked.filter((i) => i.visit === 'skipped').length;
  const dayRoll = date ? <DayRoll date={date} index={index} /> : null;
  const title = date
    ? t('plan.dayHeader', { n: index + 1, date: formatMonthDay(date) })
    : t('plan.wishlist');

  // 일차 구분선 (2026-12-15 사용자 요청): 머리 아래 점선 · 그날 끝 실선, 그날 색 50% · 2px. 가고 싶은 곳은 회색 1px 그대로
  const dayLine = date ? `color-mix(in srgb, ${routeColor(index).line} 50%, transparent)` : null;

  return (
    <section
      ref={sectionRef}
      aria-label={title}
      data-day={date ?? 'wish'}
      className={cn('flex flex-col', isPast && 'opacity-60')}
    >
      {/* 날짜 머리글: "1일차" 알약(일정 번호 색과 같음) + 날짜, 아래 선 (unslop 2026-11-09 카드 상자 → 평평한 목록).
          그날 일정이 보이는 동안 화면 위(고정 영역 아래)에 붙어 있고, 다음 날로 넘어가면 다음 날 머리로 바뀐다 (2026-10-27) */}
      {/* 평소엔 투명, 위에 붙었을 때만 반투명 유리 (2026-12-23 사용자 요청 "흰 띠가 어색") — 앞의 빈 표지로 붙었는지 본다 */}
      <div aria-hidden="true" className="h-0" />
      <div ref={headRef} className="tp-stick sticky top-[var(--day-top,0px)] z-[5] -mx-5 px-5">
        <div
          className={cn(
            'flex min-h-12 items-center gap-1',
            dayLine ? 'border-b-2 border-dashed' : 'border-b border-line',
          )}
          style={dayLine ? { borderColor: dayLine } : undefined}
        >
          <h2 aria-label={title} className="tabular flex min-w-0 flex-wrap items-center gap-1 py-2">
            {date && onPlans ? (
              // Plan B (실험실): 날짜를 누르면 플랜 고르기·만들기
              <button
                type="button"
                onClick={() => onPlans(date)}
                aria-label={t('planB.open', { day: title })}
                className="flex min-h-9 items-center gap-1"
              >
                {dayRoll}
                {/* 갈래 아이콘 = 다른 플랜 고르기 (아래 화살표 대신, 사용자 요청 2026-11-18) */}
                <span className="grid size-6 place-items-center rounded-full bg-bg-subtle text-fg-sub">
                  <GitFork aria-hidden="true" className="size-3.5" />
                </span>
              </button>
            ) : date ? (
              dayRoll
            ) : (
              <span className="text-body-1 font-semibold">{title}</span>
            )}
          </h2>
          {/* 노선도 (2026-11-10, 2026-12-12부터 늘 켜짐): 그날 동선 미니맵 — 누르면 여행 전체 노선도. 좌표가 모자라면 노선 아이콘 */}
          {date && (
            <button
              type="button"
              onClick={onRouteMap}
              aria-label={t('routeMap.openAll')}
              style={routeStyle(index)}
              className="grid min-h-11 min-w-11 place-items-center"
            >
              <DayMiniMap
                items={items.map((i) => ({ ...i, exit: endsOf(i)?.exit }))}
                fallback={<Route aria-hidden="true" className="size-5 text-[var(--route-ink)]" />}
              />
            </button>
          )}
          {/* 노선도 버튼은 날짜 바로 옆, 나머지는 오른쪽 끝으로 (사용자 요청 2026-11-10) */}
          <span aria-hidden="true" className="flex-1" />
          {/* 날씨·오늘·Plan B를 한 칸에서 3초마다 번갈아 (날짜 아래 줄에 쌓이지 않게, 사용자 요청 2026-11-10).
              작년 기록이면 "과거 날씨"·그림·기온을 이 목록에 펼쳐 넣는다 — 날씨 칸이 따로 굴면 박자가 겹쳐 기온이 숨는다 (docs/31 §11 R2).
              Plan B가 없으면 칸 폭을 가장 넓은 것에 고정, 있으면 Plan B 알약(최대 9rem)에 맞추지 않게 칸 폭이 따라 바뀐다 (오른쪽 끝은 고정) */}
          {weather && onWeather && date ? (
            <button
              type="button"
              onClick={() => onWeather(date)}
              aria-label={t('weatherPage.openHours', { date: formatMonthDay(date) })}
              className="flex min-h-11 shrink-0 items-center"
            >
              {rolling}
            </button>
          ) : (
            rolling
          )}
          {((canEdit && items.length > 1) ||
            items.length > 0 ||
            // 여러 일정 붙여 넣기: 빈 날에도 메뉴
            (canEdit && !!date) ||
            // [숙소 일정 추가]: 그날 숙소가 있으면 빈 날에도 메뉴 (2026-11-25)
            (canEdit && dayLodgings.length > 0)) && (
            <IconButton
              label={t('plan.dayMenu', { day: title })}
              icon={<Ellipsis />}
              onClick={() => onMenu(date)}
            />
          )}
          {onUnfold && (
            <IconButton
              label={t('plan.toolsUnfold')}
              icon={<ChevronDown />}
              aria-expanded={false}
              className="-mr-2"
              onClick={onUnfold}
            />
          )}
        </div>
      </div>
      {/* 여행 중 오늘 일정 진행률: 방문 파랑 · 미방문 빨강 */}
      {isToday && tracked.length > 0 && (
        <div
          className="mx-4 mt-2 flex items-center gap-2"
          aria-label={t('plan.progress', { total: tracked.length, visited, skipped })}
        >
          <span
            aria-hidden="true"
            className="flex h-2 flex-1 overflow-hidden rounded-full bg-bg-subtle"
          >
            <span
              className="h-full bg-primary transition-[width]"
              style={{ width: `${(visited / tracked.length) * 100}%` }}
            />
            <span
              className="h-full bg-danger transition-[width]"
              style={{ width: `${(skipped / tracked.length) * 100}%` }}
            />
          </span>
          <span className="tabular text-micro text-fg-muted" aria-hidden="true">
            <span className="text-primary">{visited}</span>
            {skipped > 0 && <span className="text-danger"> · {skipped}</span>}/{tracked.length}
          </span>
        </div>
      )}
      {/* 실험실: 미세먼지·자외선 (예보 5일 안, 나쁠 때만) */}
      {!weather?.past &&
        airWarnings(weather?.air).map((w) => (
          <p
            key={w.key}
            className="mt-2 rounded-btn bg-warning/10 px-3 py-2 text-caption whitespace-pre-line text-fg-sub"
          >
            <InlineIcon icon={w.key.startsWith('uv') ? SunMedium : Haze} className="text-warning" />
            {t(`air.${w.key}`, { v: w.v })}
          </p>
        ))}
      {/* 실험실 "하루 이동 거리" (docs/35 B6): 걷는 거리·시간과 기차 거리 (직선) */}
      {distance && Object.values(distance.byMode).some((km) => km >= 0.05) && (
        <DayDistanceLine byMode={distance.byMode} walkKm={distance.walkKm} minutes={modeMin} />
      )}
      {/* 현지 공휴일: 날짜 아래 작은 한 줄 (간단하게, 사용자 요청 2026-10-28) */}
      {holiday && (
        <p className="mx-4 mt-2 flex items-center gap-1.5 text-caption text-danger">
          <span aria-hidden="true" className="size-1.5 shrink-0 rounded-full bg-danger" />
          <span className="truncate">{t('plan.localHoliday', { name: holiday })}</span>
        </p>
      )}
      {star && (
        <p className="mx-4 mt-2 flex items-center gap-1.5 text-caption text-fg-sub">
          <Sparkles aria-hidden="true" className="size-3.5 shrink-0 text-primary" />
          <span className="truncate">{t('starNight.line', { moon: star.moon })}</span>
        </p>
      )}
      {weatherLinesOn && date && forecast && !forecast.past && (
        <DayWeatherLines
          date={date}
          weather={forecast}
          timezone={timezone}
          near={date === today || date === addDays(today, 1)}
        />
      )}
      {/* 실험실: 오늘 체크아웃 */}
      {outs.map((o, i) => (
        <div key={`out-${i}-${o.title}`}>
          <p className="mt-2 flex items-center gap-2 rounded-btn bg-warning/10 px-3 py-2 text-caption text-fg-sub">
            <Luggage aria-hidden="true" className="size-4 shrink-0 text-primary" />
            {o.time
              ? t('labs.checkoutAt', { time: o.time, name: o.title })
              : t('labs.checkout', { name: o.title })}
          </p>
          {/* 실험실 "숙소 떠나기 전 확인" (2026-12-24 5차) */}
          {checkoutListOn && date && <CheckoutChecks date={date} name={o.title} />}
        </div>
      ))}
      {/* 실험실 "짐 맡기기 안내" (docs/35 B7): 체크아웃 뒤 출발까지 3시간 이상 비면 */}
      {luggageOn && luggage && (
        <LuggageHint gap={luggage.gap} mapApp={luggage.mapApp} countryCode={luggage.countryCode} />
      )}
      {/* 실험실: 그날 장소 1km 안의 가고 싶은 곳 */}
      {nearby.length > 0 && (
        <p className="mt-2 line-clamp-2 rounded-btn bg-primary-weak px-3 py-2 text-caption text-primary">
          {t('labs.nearbyWish', {
            names: nearby
              .slice(0, 3)
              .map((w) => w.title)
              .join(', '),
            more: nearby.length > 3 ? ` +${nearby.length - 3}` : '',
          })}
        </p>
      )}
      {/* 그날 아침 숙소 조식 (사용자 요청 2026-10-26) */}
      {breakfast && (
        <p className="mt-2 flex items-center gap-2 rounded-btn bg-bg-subtle px-3 py-2 text-caption text-fg-sub">
          <EggFried aria-hidden="true" className="size-4 shrink-0 text-primary" />
          {t('plan.breakfast', { name: breakfast.title })}
        </p>
      )}
      {bookingRows.length > 0 && (
        <ul aria-label={t('plan.bookingsLabel')} className="flex flex-col gap-1 pt-2">
          {bookingRows.map((row) => (
            <BookingLine key={`${row.booking.id}-${row.part}`} row={row} onOpen={onBooking} />
          ))}
        </ul>
      )}
      {items.length === 0 && !hideWhenEmpty && (
        <p className="px-1 py-3 text-body-2 text-fg-muted">
          {date ? t('plan.emptyDay') : t('plan.wishEmpty')}
        </p>
      )}
      {/* 노선 (docs/29 §4.1, 사용자 요청 2026-11-10): 첫 번호~마지막 번호 가운데를 잇는 선 하나, 번호 원이 그 위를 덮는다.
          가고 싶은 곳은 노선 없음 */}
      <ol
        ref={routeRef}
        style={routeStyle(date ? index : null)}
        className={cn(
          // 화면 밖 날짜의 일정 목록은 그리기를 건너뛴다 (docs/35 A3) — 날짜 머리(옆으로 넓은 고정 막대)는 빼고 목록에만
          'flex flex-col py-2 [contain-intrinsic-size:auto_240px] [content-visibility:auto]',
          // 이동 수단 줄은 위아래 줄 간격을 지운다 (여백이 너무 크다, 사용자 요청 2026-12-10)
          // 촘촘히 보기 늘 켜짐 (사용자 요청 2026-12-12)
          'gap-0.5 [&_[data-item-row]]:py-1.5 [&>[data-leg]]:-my-0.5',
          date && ROUTE_LINE_CLASS,
        )}
      >
        {todayPast && todayPast.size > 0 && (
          <li>
            <button
              type="button"
              aria-expanded={pastOpen}
              onClick={() => setPastOpen(!pastOpen)}
              className="flex h-9 items-center gap-1 pl-1 text-caption font-medium text-fg-sub"
            >
              {t('travel.pastN', { n: todayPast.size })}
              <ChevronDown
                aria-hidden="true"
                className={cn('size-4 transition-transform', pastOpen && 'rotate-180')}
              />
            </button>
          </li>
        )}
        {items.map((item, i) => (
          <Fragment key={item.id}>
            {folded?.has(item.id) ? null : (
              <>
                {sun && riseAt === i && (
                  <SunLine kind="rise" label={t('plan.sunrise')} time={sun.rise} />
                )}
                {sun && setAt === i && (
                  <SunLine kind="set" label={t('plan.sunset')} time={sun.set} />
                )}
                <ItemRow
                  item={item}
                  // 메모·예약에서 넘어온 일정(항공·숙소·교통)에는 날씨 주의를 넣지 않는다 (사용자 요청 2026-11-10)
                  cautions={
                    item.kind === 'note' || item.bookingId || !forecast
                      ? undefined
                      : weatherCautionsAt(forecast, item.startTime, item.endTime)
                  }
                  n={i + 1}
                  dayIndex={date ? index : null}
                  past={!!past?.has(item.id) || !!item.done}
                  now={item.id === nowId}
                  booking={item.bookingId ? bookingById.get(item.bookingId) : undefined}
                  // 공항 도착 일정: 탑승권 공항 코드와 같은 색 점선 (2026-11-25 사용자 요청)
                  arrivalColor={arrivalColorOf(item)}
                  // 숙소와 1km 안이면 이름 옆 "(숙소 근처)" (2026-11-25 사용자 요청)
                  nearLodging={isNearLodging(item, dayLodgings, bookingSpots)}
                  // 기차·버스 출발역 → 도착역 직선거리는 표 점선 위에 (설정 "다음 장소까지 거리", 2026-12-10)
                  rideDistance={(() => {
                    const ends = legTo && rideOf(item)?.kind === 'train' ? endsOf(item) : null;
                    const km = ends?.enter && ends.exit ? distanceKm(ends.enter, ends.exit) : 0;
                    return km >= 0.01 ? t('plan.rideLeg', { distance: rideKm(km) }) : undefined;
                  })()}
                  changed={changed.has(item.id)}
                  onClearChanged={() => clearChanged(item.id)}
                  closed={closedDays.has(item.id)}
                  onOpen={() => {
                    if (changed.has(item.id)) clearChanged(item.id);
                    onOpen(item);
                  }}
                  // 고른 뒤에도 버튼은 남고 고른 것만 칠해진다 (사용자 요청 2026-11-06)
                  onVisit={visitable?.has(item.id) ? (v) => onVisitItem(item, v) : undefined}
                  history={historyOf(item)}
                  // 이 장소에 연결한 투어·티켓 예약은 카드 바로 밑에 (2026-12-01 사용자 요청)
                  below={(() => {
                    const b = item.bookingId ? bookingById.get(item.bookingId) : undefined;
                    // 실험실 "예약 시각 맞추기" (docs/35 B5): 연결한 예약과 날짜·시각이 다르면
                    const drift = bookingDrift(item, b);
                    // 실험실 "비 오는 시간 일정" (docs/35 B18)
                    const rain = rainOn && mapCtx ? rainAt(weather, item) : null;
                    // 실험실 "해변 파도·자외선": 바다 예보 값이 있는 바다 일정만 (내륙이면 값 없음)
                    const seaAt = seaSpotCoords(item);
                    const wave = seaAt ? waves.get(seaKey(seaAt)) : undefined;
                    // 실험실 "열차 운행 정보"·"여객선 운항 상태" (2026-12-12) — 켠 사람만
                    const ride = itemTransport(item, b, timezone);
                    const kr = krBeach.get(item.id);
                    const sea = wave !== undefined || kr !== undefined;
                    const crowdRate = crowd.get(item.id);
                    const attached =
                      b?.attachedItemId === item.id ? (
                        <AttachedBooking booking={b} stopTitle={item.title} onOpen={onBooking} />
                      ) : null;
                    return attached || drift || rain || sea || crowdRate !== undefined || ride ? (
                      <>
                        {attached}
                        {ride && (
                          <TransportStatusLine
                            target={ride}
                            className="border-t-0 py-0 pr-0 pl-12 text-fg-muted"
                          />
                        )}
                        {drift && <DriftNote item={item} drift={drift} canEdit={canEdit} />}
                        {sea && <SeaNote wave={wave} uv={weather?.uvMax} kr={kr} />}
                        {crowdRate !== undefined && (
                          <CrowdNote rate={crowdRate} quiet={quietDays.get(item.id)} />
                        )}
                        {rain && mapCtx && (
                          <RainNote
                            rain={rain}
                            onPlanB={
                              date && onPlans && plan && plan.plans.length > 0
                                ? () => onPlans(date)
                                : undefined
                            }
                            near={{
                              name: item.place?.name ?? item.title,
                              coords: item.place?.coords,
                            }}
                            mapApp={mapCtx.mapApp}
                            countryCode={mapCtx.countryCode}
                          />
                        )}
                      </>
                    ) : undefined;
                  })()}
                  onConfirmFlight={(() => {
                    const b = item.bookingId ? bookingById.get(item.bookingId) : undefined;
                    return b && item.transport && recheck.has(b.id)
                      ? () => confirmFlight(b.id, flightSignature(b))
                      : undefined;
                  })()}
                />
                {/* 픽업·드랍 차를 탄 길은 다음 구간 줄에 (타는 곳 → 다음 장소, 2026-12-17) */}
                {/* 일정 사이 이동 수단 [?] — 고른 값은 다음 일정에 (사용자 요청 2026-12-06), 거리는 설정 "다음 장소까지 거리" */}
                {/* 메모는 위치가 없어 앞뒤에 이동 수단 줄을 두지 않는다 (사용자 요청 2026-12-11).
                    장소 → 메모 → 장소면 그 사이 구간 한 줄만 다음 장소 바로 위에 */}
                {/* 비행·공항 도착끼리는 이동 수단이 필요 없다 (일행이 다른 비행기, 사용자 요청 2026-12-13) */}
                {/* 공항 도착 → 공항 픽업, 숙소 → 공항 드랍 사이도 없음 (2026-12-17) */}
                {/* 가고 싶은 곳(날짜 없음)은 장소만 모아 두는 곳 — 이동 수단 줄 없음 (사용자 요청 2026-12-16) */}
                {date &&
                  items[i + 1] &&
                  items[i + 1]!.kind !== 'note' &&
                  items.slice(0, i + 1).some((x) => x.kind !== 'note') &&
                  !(isAirItem(items[prevStop(i)]!) && isAirItem(items[i + 1]!)) &&
                  // 픽업·드랍 예약 바로 앞은 차를 기다리는 자리 — 이동 수단 줄 없음 (사용자 요청 2026-12-17)
                  rideOf(items[i + 1]!)?.kind !== 'transfer' && (
                    <LegLine
                      leg={allLegs.get(items[i + 1]!.id)}
                      modes={legModesOf(items[i + 1]!)}
                      itemId={items[i + 1]!.id}
                      depart={{ date, time: departOf(items[i + 1]!), timeZone: timezone }}
                      google={googleLeg(i)}
                      showKm
                      between={{ from: prevStop(i) + 1, to: i + 2 }}
                      onPick={canEdit ? () => setLegFor(items[i + 1]!) : undefined}
                      names={[items[prevStop(i)]!, items[i + 1]!].flatMap((x) => [
                        x.title,
                        x.place?.name ?? '',
                      ])}
                      suggest={(() => {
                        const next = items[i + 1]!;
                        const leg = allLegs.get(next.id);
                        if (!suggestOn || !leg || legModesOf(next).length) return undefined;
                        const km = distanceKm(leg.from, leg.to);
                        if (km < 0.05) return undefined;
                        const mode = suggestLegMode(km);
                        return {
                          mode,
                          onApply: () => void itemRepo.update(next.id, legModesPatch([mode])),
                        };
                      })()}
                      onFixPlace={() => {
                        const next = items[i + 1]!;
                        onOpen(next.place?.coords ? items[prevStop(i)]! : next);
                      }}
                    />
                  )}
              </>
            )}
          </Fragment>
        ))}
        {sun && items.length > 0 && riseAt === items.length && (
          <SunLine kind="rise" label={t('plan.sunrise')} time={sun.rise} />
        )}
        {sun && items.length > 0 && setAt === items.length && (
          <SunLine kind="set" label={t('plan.sunset')} time={sun.set} />
        )}
        {/* 늦은 귀가 안내 (설정 "일정") */}
        {lateAt && (
          <li className="mt-1 flex items-start gap-2 rounded-btn bg-primary-weak px-3 py-2 text-caption whitespace-pre-line text-primary">
            <MoonStar aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
            {t('plan.lateNight', { time: lateAt })}
          </li>
        )}
        {/* 마지막 장소에서 숙소까지 */}
        {/* 실험실 "도착역에서 숙소까지" (docs/35 B8): 기차·버스로 하루가 끝나면 도착역 → 숙소 거리와 [길찾기] */}
        {stationStay && lodging && toLodgingKm !== null && toLodgingKm > 0.05 && (
          <li className="flex flex-wrap items-center gap-x-2 py-1 pl-9 text-caption text-fg-sub">
            <BedDouble aria-hidden="true" className="size-3.5 shrink-0" />
            <span>
              {toLodgingKm <= WALKABLE_KM
                ? t('stationStay.walk', {
                    distance: formatDistance(toLodgingKm),
                    min: walkMinutes(toLodgingKm),
                  })
                : t('stationStay.far', { distance: formatDistance(toLodgingKm) })}
            </span>
            <button
              type="button"
              onClick={() => onLodging(lodging.booking)}
              className="min-h-8 font-semibold text-primary"
            >
              {t('stationStay.route')}
            </button>
          </li>
        )}
        {!stationStay &&
          toLodgingKm !== null &&
          toLodgingKm > 0.05 &&
          toLodgingKm <= FAR_LEG_KM && (
            <li className="flex items-center gap-1.5 py-1 pl-9 text-micro text-fg-muted">
              <BedDouble aria-hidden="true" className="size-3" />
              {t('labs.toLodging', {
                distance: formatDistance(toLodgingKm),
                min: walkMinutes(toLodgingKm),
              })}
            </li>
          )}
      </ol>
      {legFor && <LegModeSheet item={legFor} onClose={() => setLegFor(null)} />}
      {/* 더 짧은 순서 (설정 "일정", 2026-11-13 실험실에서 정식) */}
      {date && items.length > 2 && <ShorterOrderHint items={items} />}
      {/* 여행 기록: 하루 끝 숫자(방문한 곳이 있을 때) + 한 줄 기록을 한 칸에 */}
      {((recap && recap.visited > 0) || (noteTrip && date && myNotes)) && (
        <div className="mb-2 flex flex-col rounded-btn bg-bg-subtle">
          {recap && recap.visited > 0 && (
            <p className="px-3 pt-2 text-caption text-fg-sub">
              {t('labs.recap', { n: recap.visited, km: recap.km })}
            </p>
          )}
          {noteTrip && date && myNotes && (
            <DayNoteField key={savedNote} tripId={noteTrip.id} date={date} saved={savedNote} />
          )}
        </div>
      )}
      {canEdit && (
        <button
          type="button"
          onClick={() => onAdd(date)}
          className="mb-2 flex h-11 items-center justify-center gap-1 rounded-btn border border-dashed border-line text-body-2 font-medium text-fg-sub"
        >
          <Plus aria-hidden="true" className="size-4" />
          {t('plan.addItem')}
        </button>
      )}
      {lodging && (
        <button
          type="button"
          onClick={() => onLodging(lodging.booking)}
          aria-label={t('plan.lodgingLabel', {
            title: lodging.booking.title,
            night: lodging.night,
          })}
          // 배경 그림 위에서 따로 놀지 않게 반투명 유리 (2026-12-23 사용자 선택 6-A)
          className="mb-2 -mt-1 flex items-center gap-2 rounded-btn bg-surface/60 px-3 py-2.5 text-left backdrop-blur-md"
        >
          <BedDouble aria-hidden="true" className="size-4 shrink-0 text-day-4" />
          <span className="text-caption font-medium text-fg-sub">{t('plan.lodging')}</span>
          <span className="min-w-0 flex-1 truncate text-body-2 font-medium">
            {lodging.booking.title}
          </span>
          <span className="tabular shrink-0 text-caption text-fg-muted">
            {lodging.night}/{lodging.nights}
          </span>
          <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-fg-muted" />
        </button>
      )}
      {dayLine && (
        <div aria-hidden="true" className="mt-1 border-b-2" style={{ borderColor: dayLine }} />
      )}
    </section>
  );
});

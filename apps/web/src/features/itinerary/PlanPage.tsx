import { LodgingStopsSheet } from './LodgingStopsSheet';
import { useStuck } from '../../shared/hooks/useStuck';
import { usePlanGestures } from './usePlanGestures';
import { DayMenuSheet } from './DayMenuSheet';
import { swapMoves } from '../../domain/swapDays';
import { PassportBanner } from '../common/PassportBanner';
import { OfflinePrepCard } from '../common/OfflinePrepCard';
import { luggageGap } from '../../domain/luggage';
import { useSettings } from '../../data/settingsStore';
import { TravelModeGate } from '../travel/TravelModeGate';
import { useCanEdit } from '../../data/tripRoles';
import {
  dayNumberOf,
  getTripDays,
  getTripStatus,
  isFlightArrival,
  todayIn,
  type Booking,
  type ItineraryItem,
  type LocalDate,
  type Trip,
  SAVED_PLACES_MAX,
} from '@trippocket/shared';
import { ChevronDown, ChevronUp, Map as MapIcon, Search, Sparkles } from 'lucide-react';
import { nextStop, stationEnds, visitableItemIds } from '../../domain/dayTools';
import { NextStopBar } from './NextStopBar';
import { earlierVisits, type Visit } from '../../domain/visit';
import { applyVisit } from '../../data/skippedToSaved';
import { timeIn, useMinuteClock } from '../../shared/hooks/useMinuteClock';
import { BulkAddSheet } from './BulkAddSheet';
import { WishSavedSheet } from './WishSavedSheet';
import { WishSpreadSheet } from './WishSpreadSheet';
import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useState,
  useRef,
  type CSSProperties,
} from 'react';
import { placeBookingsInPlan } from '../../data/bookingPlanner';
import { bookingsToPlan, legacyCarItems } from '../../domain/bookingPlan';
import { FirstTripGuide } from './FirstTripGuide';
import { useTranslation } from '../../i18n';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import {
  useTrip,
  useTripBookings,
  useTripItems,
  useTrips,
  useVisitedItems,
} from '../../data/hooks';
import {
  bookingRowsForDay,
  type BookingRow,
  lodgingForNight,
  lodgingsOfDay,
  breakfastOn,
  bookingForItem,
  lodgingDestination,
} from '../../domain/lodging';
import {
  routeLink,
  type Destination,
  type MapApp,
  type MapLink,
} from '../../shared/lib/directions';
import { itemRepo } from '../../data/repositories/itemRepo';
import { useRouteSheet, useSheetArg } from '../../shared/hooks/useRouteSheet';
import { attachmentRepo } from '../../data/repositories/attachmentRepo';
import { DayHoursSheet } from '../common/DayHoursSheet';
import { useStoredFlag } from '../../shared/hooks/useStoredFlag';
import { cn } from '../../shared/lib/cn';
import { formatMonthDay } from '../../shared/lib/dateFormat';
import { shortestOrder, sortByTimeKeepingUntimed } from '../../domain/schedule';
import { mapViewOf, resizeMap, toggleMapBase, type MapBase } from '../../domain/mapView';
import {
  Button,
  Chip,
  IconButton,
  snackbar,
  toast,
  Skeleton,
  ScrollRow,
  RollingSlot,
  routeStyle,
} from '../../shared/ui';
import { DirectionsSheet } from '../common/DirectionsSheet';
import { openDirectionsDirect } from '../common/openDirections';
import { DuplicateDaySheet } from './DuplicateDaySheet';
import { ItemDetailSheet } from './ItemDetailSheet';
import { ItemFormSheet } from './ItemFormSheet';
import { slotOf } from '../../domain/schedule';
import { dayColor } from './itemKinds';
import { MoveDaySheet } from './MoveDaySheet';
import { isDomesticTrip } from '../../domain/tripPlace';
import { dayRouteStops, dayRouteUrl } from '../../domain/dayRoute';
import { sunTimes } from '../../domain/sun';
import { checkoutsOn } from '../../domain/dayExtras';
import { useTripHolidays } from './useTripHolidays';
import { DayPlanSheet } from './DayPlanSheet';
import { usePlanView } from './usePlanView';
import { distanceKm, formatDistance, inKorea, isReviewKind } from '@trippocket/shared';
import { prefetchItemReviews } from '../reviews/useItemReviews';
import { useRemotePhotos } from '../photos/useRemotePhotos';
import { useTripWeather } from '../common/useTripWeather';
import { confirmDelete } from '../../shared/ui';
import { DaySection } from './DaySection';
import { MapPager } from './MapPager';
import { groupEmptyDays } from './planSections';
import { EmptyDayRow } from './EmptyDayRow';
import { EmptyRun } from './EmptyRun';

// 드래그 편집은 편집 모드에 들어갈 때만 불러온다 (dnd-kit 포함)
const EditModeList = lazy(() => import('./EditModeList'));
// 지도도 열 때만
const TripMap = lazy(async () => ({ default: (await import('./TripMap')).TripMap }));
// 실험실 "여행 전체 노선도" — 누를 때만
const TripRouteSheet = lazy(async () => ({
  default: (await import('./TripRouteSheet')).TripRouteSheet,
}));

/** 화면에 보여줄 날: 'all' | 'wish' | 일차 번호(1부터) */
type DayFilter = 'all' | 'wish' | number;

/** 보는 날 → 날짜 칸 목록 (전체 보기면 모든 날 + 가고 싶은 곳) */
function sectionsOf(
  filter: DayFilter,
  days: readonly LocalDate[],
): Array<{ date: LocalDate | null; index: number }> {
  if (filter === 'all')
    return [...days.map((d, i) => ({ date: d, index: i })), { date: null, index: -1 }];
  if (filter === 'wish') return [{ date: null, index: -1 }];
  return [{ date: days[filter - 1] as LocalDate, index: filter - 1 }];
}

/** 일정 상세에서 보던 일정 id (이 탭에만, sessionStorage) */
const SELECTED_KEY = 'tp-plan-selected';
/** 일정·예약이 없는 날에 넘기는 빈 목록 (늘 같은 값 — 날짜 칸 메모, docs/35 A3) */
const NO_ITEMS: ItineraryItem[] = [];
const NO_ROWS: BookingRow[] = [];

/** 시간(0~23)별 그 시각에 걸친 일정 이름 — 시간대별 날씨 시트 (docs/35 B18) */
function hourTitles(items: readonly ItineraryItem[]): Map<number, string[]> {
  const m = new Map<number, string[]>();
  for (const i of items) {
    if (!i.startTime || i.kind === 'note') continue;
    const start = Number(i.startTime.slice(0, 2));
    const end = i.endTime ? Math.max(start, Number(i.endTime.slice(0, 2))) : start;
    for (let h = start; h <= Math.min(end, 23); h++) m.set(h, [...(m.get(h) ?? []), i.title]);
  }
  return m;
}

/**
 * S-10 일정: 위에 날짜 칩·지도(누를 때만)·편집, 아래 날마다 일정 목록.
 * Day 칩은 주소(?day=)에 반영하되 히스토리는 쌓지 않는다.
 */
export function PlanPage() {
  const { tripId = '' } = useParams();
  const trip = useTrip(tripId);
  const items = useTripItems(tripId);
  const bookings = useTripBookings(tripId);
  if (!trip || !items || !bookings) return <Skeleton />;
  return <PlanView trip={trip} items={items} bookings={bookings} />;
}

function PlanView({
  trip,
  items: allItems,
  bookings,
}: {
  trip: Trip;
  items: ItineraryItem[];
  bookings: Booking[];
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  // 날짜 목록은 여행 기간이 바뀔 때만 새로 — 아래 메모(usePlanView·지도)가 매 렌더 깨지지 않게
  const days = useMemo(
    () => getTripDays(trip.startDate, trip.endDate),
    [trip.startDate, trip.endDate],
  );
  // 현지 공휴일 (2026-12-14 늘 켜짐) · Plan B "현지 공휴일" 조건에도
  const holidays = useTripHolidays(trip, true);
  const weather = useTripWeather(trip);
  // 일차 머리 날씨를 누르면 그날 시간대별 날씨 (사용자 요청 2026-12-03, 날씨 정보 화면과 같은 시트)
  const [hoursOpen, setHoursOpen] = useRouteSheet('day-hours');
  const hoursDate = useSheetArg<LocalDate>(['day-hours']);
  const openHours = (date: LocalDate) => {
    if (!weather[date]?.hours) return toast(t('weatherPage.noHours'));
    setHoursOpen(true, date);
  };
  // Plan B (실험실, 2026-11-03): 날짜마다 보일 플랜의 일정만 — 아래 화면은 모두 이 목록을 쓴다
  const plansView = usePlanView(trip, allItems, days, weather, holidays);
  const items = plansView.visible;
  /** 그날 보이는 대안 플랜 — 옮기거나 복제한 일정을 거기 넣어 바로 보이게 (2026-12-28) */
  const planOn = (date: LocalDate | null) => (date ? plansView.info[date]?.plan?.id : undefined);
  const planDate = useSheetArg<LocalDate | null>(['day-plan']) ?? null;
  const [planOpen, setPlanOpen] = useRouteSheet('day-plan');
  // 보기 전용으로 공유받은 여행이면 추가·편집·삭제를 숨긴다 (data/tripRoles.ts)
  const canEdit = useCanEdit(trip.id);
  // 예약을 일정표에 처음 한 번 시각에 맞춰 넣는다 — 이후에는 다른 일정처럼 옮기거나 지울 수 있다 (사용자 요청 2026-10-26)
  // 예전 렌터카 일정(이동 하나)도 수령·반납 두 일정으로 바꾼다 (2026-12-16)
  const unplanned = canEdit
    ? bookingsToPlan(bookings, allItems).length + legacyCarItems(bookings, allItems).length
    : 0;
  useEffect(() => {
    if (unplanned > 0)
      // 실패하면(화면을 벗어나 DB가 닫힘 등) 다음에 일정을 열 때 다시
      placeBookingsInPlan(
        trip.id,
        (airport) => t('plan.arriveAt', { airport }),
        (airport) => t('plan.checkinAt', { airport }),
        (step) => t(`plan.car.${step}`),
      ).catch(() => {});
  }, [unplanned, trip.id, t]);
  // 일정 메모에 붙인 사진·문서도 서버와 맞춘다 (2026-12-03, 예약 화면과 같은 방식)
  useEffect(() => {
    if (navigator.onLine) attachmentRepo.syncTrip(trip).catch(() => {});
  }, [trip.id]); // eslint-disable-line react-hooks/exhaustive-deps
  // 일정으로 들어간 예약은 위쪽 예약 줄에서 뺀다 (일정을 지우면 다시 줄로 보인다)
  // 날짜 칸에 넘기는 값은 바뀔 때만 새로 — 날짜 칸이 메모라 다시 그리지 않게 (docs/35 A3)
  const rowBookings = useMemo(() => {
    const linked = new Set(allItems.map((i) => i.bookingId).filter(Boolean));
    return bookings.filter((b) => !linked.has(b.id));
  }, [allItems, bookings]);
  const bookingById = useMemo(() => new Map(bookings.map((b) => [b.id, b])), [bookings]);
  // 예약에서 들어간 일정의 좌표 (예약 id → 좌표) — 좌표 없는 해외 숙소 예약의 "(숙소 근처)" 판단용 (2026-12-16)
  const bookingSpots = useMemo(() => {
    const m = new Map<string, { lat: number; lng: number }>();
    for (const i of allItems)
      if (i.bookingId && i.place?.coords && !i.deletedAt && !m.has(i.bookingId))
        m.set(i.bookingId, i.place.coords);
    return m;
  }, [allItems]);
  // 기차·버스 예약 일정의 도착역 (지도 순서선·하루 동선, 2026-12-03)
  const exitOf = (i: ItineraryItem) => {
    const b = i.bookingId ? bookingById.get(i.bookingId) : undefined;
    const exit = stationEnds(i, b)?.exit;
    return exit ? { name: b?.end?.place, coords: exit } : undefined;
  };
  const today = todayIn(trip.timezone);
  // 실험실 "하루 한 줄 기록" (2026-11-10)
  const dayNoteOn = useSettings((st) => st.dayNote);
  // 설정 "노선도" (2026-11-10): 일차 머리 미니맵을 누르면 여행 전체 노선도
  const [routeOpen, setRouteOpen] = useState(false);
  // 실험실 "더 한산한 날": 일차마다 같은 객체 (DaySection 메모가 깨지지 않게)
  const tripRange = useMemo(
    () => ({ from: trip.startDate, to: trip.endDate }),
    [trip.startDate, trip.endDate],
  );
  // 하루 마지막 일정 → 숙소까지 거리 (일정표에 들어간 숙소 좌표, 2026-10-27 정식)
  const coordsOfBooking = (id: string | undefined) =>
    id ? items.find((i) => i.bookingId === id && i.place?.coords)?.place?.coords : undefined;
  // 날짜 없는 가고 싶은 곳 (실험실 "근처 가고 싶은 곳")
  const wishItems = useMemo(() => items.filter((i) => i.date === null), [items]);
  // 날짜별 일정·예약·숙소 (날짜 칸에 넘기는 값, docs/35 A3)
  const itemsByDate = useMemo(() => {
    const m = new Map<LocalDate | null, ItineraryItem[]>();
    for (const i of items) {
      const slot = slotOf(i.date, days);
      const list = m.get(slot);
      if (list) list.push(i);
      else m.set(slot, [i]);
    }
    return m;
  }, [items, days]);
  const perDay = useMemo(
    () =>
      new Map(
        days.map((d) => [
          d,
          {
            lodging: lodgingForNight(bookings, d),
            checkouts: checkoutsOn(bookings, d),
            breakfast: breakfastOn(bookings, d),
            bookingRows: bookingRowsForDay(rowBookings, d),
            luggage: luggageGap(bookings, d),
          },
        ]),
      ),
    [days, bookings, rowBookings],
  );
  // 짐 맡기기 안내 (docs/35 B7) — 날짜마다 같은 객체를 넘기게 묶어 둔다
  const isDomesticHere = isDomesticTrip(trip);
  const foreignCountry = trip.destinations.find(
    (d) => d.countryCode && d.countryCode !== 'KR',
  )?.countryCode;
  const luggageByDay = useMemo(
    () =>
      new Map(
        [...perDay].flatMap(([d, v]) =>
          v.luggage
            ? [
                [
                  d,
                  {
                    gap: v.luggage,
                    mapApp: (isDomesticHere ? 'naver' : 'google') as MapApp,
                    countryCode: foreignCountry ?? (isDomesticHere ? 'KR' : undefined),
                  },
                ] as const,
              ]
            : [],
        ),
      ),
    [perDay, isDomesticHere, foreignCountry],
  );
  const luggageOf = (d: LocalDate) => luggageByDay.get(d) ?? null;
  const rainOn = useSettings((st) => st.rainHours);
  // dest: 여행지 이름 (실험실 "관광지 방문 집중률" — 장소 주소가 없을 때 시군구 찾기)
  const firstDest = trip.destinations[0]?.name;
  const mapCtx = useMemo(
    () => ({
      mapApp: (isDomesticHere ? 'naver' : 'google') as MapApp,
      countryCode: foreignCountry ?? (isDomesticHere ? 'KR' : undefined),
      dest: firstDest,
    }),
    [isDomesticHere, foreignCountry, firstDest],
  );
  const sunByDay = useMemo(() => {
    const at = trip.destinations.find((d) => d.coords)?.coords;
    // 일정 사이 일출·일몰(목적지 좌표로 계산): 늘 켜짐 (2026-12-14 사용자 요청)
    return at ? new Map(days.map((d) => [d, sunTimes(d, at, trip.timezone)])) : null;
  }, [days, trip.destinations, trip.timezone]);
  // 지도는 누를 때만 (지도 불러오기도 무료 사용량에 포함)
  // 설정 "일정 화면 지도 기본 펼침"
  // 지도를 누르면 크게(아래 일정은 하나씩), 꾹 누르면 지도만 전체 화면(뒤로 가기·X로 닫음) — 상태 규칙은 domain/mapView
  const [mapBase, setMapBase] = useState<MapBase>(() =>
    useSettings.getState().planMapOpen ? 'small' : 'closed',
  );
  const [mapFull, setMapFull] = useRouteSheet('map-full');
  const [pagerId, setPagerId] = useState<string | null>(null);
  // 펼친 "빈 날 묶음" (전체 보기에서 3일 이상 이어진 빈 날)
  const [openRuns, setOpenRuns] = useState<ReadonlySet<string>>(new Set());
  const dayIndexOf = useCallback((d: LocalDate) => days.indexOf(d), [days]);
  const ongoing = getTripStatus(trip.startDate, trip.endDate, today) === 'ongoing';
  // 지금 일정으로 이동 (2026-12-14 늘 켜짐): 여행 중 일정 화면을 열면 진행 중 일정(없으면 오늘 칸)으로 한 번 스크롤
  useEffect(() => {
    if (!ongoing) return;
    const id = window.setTimeout(() => {
      const el =
        document.querySelector<HTMLElement>('main [aria-current="time"]') ??
        document.querySelector<HTMLElement>(`main [data-day="${today}"]`);
      el?.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
    }, 300);
    return () => window.clearTimeout(id);
  }, [ongoing]); // eslint-disable-line react-hooks/exhaustive-deps -- 화면을 열 때 한 번
  // 여행 당일 지금 시각 (1분마다) — "다음 일정" 줄
  const clock = useMinuteClock(ongoing);
  const nowTime = ongoing ? timeIn(trip.timezone, clock) : null;
  const nextStopItem = nowTime
    ? nextStop(
        items.filter((i) => i.date === today && !isFlightArrival(i, items)),
        nowTime,
      )
    : null;
  const isDomestic = isDomesticTrip(trip);

  // 기본: 여행 중이면 오늘, 아니면 전체
  const dayParam = params.get('day');
  const filter: DayFilter =
    // 날짜 미정 여행은 가고 싶은 곳만 (docs/35 B19②)
    trip.undated || dayParam === 'wish'
      ? 'wish'
      : dayParam && Number(dayParam) >= 1 && Number(dayParam) <= days.length
        ? Number(dayParam)
        : dayParam === 'all' || !ongoing
          ? 'all'
          : (dayNumberOf(trip.startDate, trip.endDate, today) ?? 'all');

  const [formOpen, setFormOpen] = useRouteSheet('item-form');
  const [detailOpen, setDetailOpen] = useRouteSheet('item-detail');
  const [dirOpen, setDirOpen] = useRouteSheet('directions');
  const [moveOpen, setMoveOpen] = useRouteSheet('move-day');
  const [editing, setEditing] = useRouteSheet('edit-mode');
  const mapView = mapViewOf(mapBase, mapFull, editing);
  const [dayMenuOpen, setDayMenuOpen, switchDayMenuTo] = useRouteSheet('day-menu');
  // 방문 기록: 예전에 같은 장소를 방문한 날(다른 여행 포함), 미방문은 저장 탭으로 (사용자 요청 2026-10-27)
  // 날짜 칸에 그대로 넘긴다 — 방문 기록·여행 이름이 바뀔 때만 새 함수 (날짜 칸 메모, docs/35 A3)
  const visitedAll = useVisitedItems() ?? NO_ITEMS;
  const allTrips = useTrips();
  const historyOf = useCallback(
    (item: ItineraryItem) => {
      const titles = new Map((allTrips ?? []).map((tr) => [tr.id, tr.title]));
      return earlierVisits(item, visitedAll).map((v) => ({
        date: v.date!,
        trip: titles.get(v.tripId) ?? '',
      }));
    },
    [visitedAll, allTrips],
  );
  async function markVisit(item: ItineraryItem, visit: Visit | null) {
    const prev = item.visit ?? null;
    const r = await applyVisit(item, visit, trip);
    if (r === 'saved') toast(t('visit.savedToSaved'));
    else if (r === 'limit') toast(t('saved.limit', { max: SAVED_PLACES_MAX }));
    else if (prev !== visit)
      snackbar(t('moreUndo.visit'), {
        label: t('common.undo'),
        onAction: () => void itemRepo.setVisit(item.id, prev),
      });
  }
  const [dupOpen, setDupOpen] = useRouteSheet('dup-day');
  // 날짜 메뉴와 거기서 넘어가는 시트(복제·붙여 넣기·시간 밀기)는 같은 날을 대상으로
  const menuDate =
    useSheetArg<LocalDate | null>(['day-menu', 'dup-day', 'bulk-add', 'swap-day']) ?? null;
  // 다른 날과 바꾸기·실행 취소 넓히기·상세 이전·다음 (2026-12-22 실험실 → 2026-12-24 늘 켜짐)
  const [swapOpen, setSwapOpen] = useRouteSheet('swap-day');
  // 멤버 공유 사진 목록을 미리 받아 둔다 — 일정 상세의 사진 칸이 늦게 생기지 않게 (2026-12-23)
  useRemotePhotos([trip.id]);
  const [bulkOpen, setBulkOpen] = useRouteSheet('bulk-add');
  // 가고 싶은 곳 메뉴 (2026-12-17)
  const [wishSpreadOpen, setWishSpreadOpen] = useRouteSheet('wish-spread');
  const [wishSavedOpen, setWishSavedOpen] = useRouteSheet('wish-saved');
  // [숙소 일정 추가] (2026-11-25): 그날 숙소 출발·도착을 일정 두 줄로
  const [lodgingStopsOpen, setLodgingStopsOpen] = useRouteSheet('lodging-stops');
  const dirDest = useSheetArg<Destination>(['directions']) ?? null;
  // 고른 일정은 이 탭에 기억한다 — 상세 시트는 새로고침(앱 다시 열기)해도 다시 열리는데,
  // 무엇을 보던 중인지 모르면 빈 시트가 일정을 가렸다 (2026-10-28, 아이폰 오프라인 확인 중 발견)
  const [selectedId, setSelectedIdState] = useState<string | null>(() => {
    try {
      return sessionStorage.getItem(SELECTED_KEY);
    } catch {
      return null;
    }
  });
  const setSelectedId = (id: string | null) => {
    setSelectedIdState(id);
    try {
      if (id) sessionStorage.setItem(SELECTED_KEY, id);
      else sessionStorage.removeItem(SELECTED_KEY);
    } catch {
      // 기억 못 해도 이번 화면에서는 그대로
    }
  };
  // 일정 입력 시트 대상: 어느 날에 추가 / 어떤 일정을 고침 (시트와 함께 브라우저 기록에)
  const formTarget = useSheetArg<{ date: LocalDate | null; itemId?: string; focus?: 'address' }>([
    'item-form',
  ]) ?? {
    date: null,
  };

  const selected = items.find((i) => i.id === selectedId);
  // 다시 열었는데 보던 일정이 없으면(지워짐·다른 여행) 빈 상세 시트를 닫는다
  useEffect(() => {
    if (detailOpen && !selected) setDetailOpen(false);
  }, [detailOpen, selected]); // eslint-disable-line react-hooks/exhaustive-deps -- 열림·고른 일정이 바뀔 때만
  const sameDay = selected ? (itemsByDate.get(slotOf(selected.date, days)) ?? NO_ITEMS) : NO_ITEMS;
  // 상세에서 방문 기록을 고칠 수 있는 일정 — 일정표와 같은 규칙 (여행지 지금 시각 기준)
  const selectedPast =
    !!selected &&
    visitableItemIds(sameDay, today, timeIn(trip.timezone, new Date()) ?? '00:00').has(selected.id);
  const position = selected ? sameDay.findIndex((i) => i.id === selected.id) + 1 : 0;
  // 상세를 열면 같은 날 앞뒤 일정 후기를 미리 받아 둔다 — 이전·다음으로 넘길 때 칸이 늦게 생기지 않게 (2026-12-23)
  const prevItem = detailOpen ? sameDay[position - 2] : undefined;
  const nextItem = detailOpen ? sameDay[position] : undefined;
  useEffect(() => {
    for (const it of [prevItem, nextItem])
      if (it && isReviewKind(it.kind)) prefetchItemReviews(trip.id, it);
  }, [prevItem?.id, nextItem?.id]); // eslint-disable-line react-hooks/exhaustive-deps -- 앞뒤 일정이 바뀔 때만
  const selectedDayIndex = selected?.date ? days.indexOf(selected.date) : -1;
  const selectedDayLabel =
    selected?.date && selectedDayIndex >= 0
      ? t('plan.dayHeader', { n: selectedDayIndex + 1, date: formatMonthDay(selected.date) })
      : t('plan.wishlist');

  const sections = sectionsOf(filter, days);

  // 지도에 넘기는 일정(날짜 순) · 크게 보기 카드 목록 (날짜 있는 일정만, 그날 안 번호와 색)
  const mapItems = sections.flatMap((s) => itemsByDate.get(s.date) ?? NO_ITEMS);
  // 지도 숙소 핀 (2026-11-25): 보이는 날의 숙소 — 좌표가 있는 예약만, 같은 숙소는 한 번
  const mapLodgings = [
    ...new Map(
      sections
        .flatMap((s) => (s.date ? lodgingsOfDay(bookings, s.date) : []))
        .filter((b) => b.start.coords)
        .map((b) => [b.id, { id: b.id, title: b.title, position: b.start.coords! }] as const),
    ).values(),
  ];
  const pagerList = sections.flatMap((s) =>
    s.date
      ? items
          .filter((i) => i.date === s.date)
          .map((item, n) => ({
            item,
            n: n + 1,
            color: dayColor(s.index),
            dayIndex: s.index,
            day: t('plan.dayHeader', { n: s.index + 1, date: formatMonthDay(s.date!) }),
          }))
      : [],
  );
  const pagerItem = pagerList.find((p) => p.item.id === pagerId)?.item ?? pagerList[0]?.item;

  /** 일정·예약·숙소가 하나도 없는 날 */
  const isEmptyDay = (d: LocalDate) =>
    // 다른 플랜에만 일정이 있는 날도 날짜 칸을 보여 준다 (플랜을 고를 수 있게)
    !allItems.some((i) => i.date === d) &&
    bookingRowsForDay(rowBookings, d).length === 0 &&
    !lodgingForNight(bookings, d);

  // 전체 보기: 지금 화면 위쪽에 있는 날의 칩을 테두리로 표시하고 칩 줄을 그 칩으로 (docs/16 C2)
  const chipsRef = useRef<HTMLDivElement>(null);
  const stickyRef = useRef<HTMLDivElement>(null);
  useStuck(stickyRef);
  // 날짜 칩 줄·지도/편집 줄 접기 (사용자 요청 2026-11-17) — 이 기기에 기억. 편집 중에는 늘 펼침([완료] 버튼)
  const [toolsFolded, setToolsFolded] = useStoredFlag('tp-plan-tools-folded', false);
  const folded = toolsFolded && !editing;
  // 접었을 때 펴기 버튼은 날짜 머리 오른쪽에. 날짜 머리가 하나도 없는 화면(빈 여행 전체 보기·지도 크게)만 위에 얇은 줄로
  const headerUnfold = folded && mapBase !== 'large' && (items.length > 0 || filter !== 'all');
  // 위 고정 영역(칩 줄·지도/편집 줄·펼친 지도) 높이 — 날짜 머리가 그 바로 아래에 붙는다 (사용자 요청 2026-10-27)
  const [stickyH, setStickyH] = useState(0);
  useEffect(() => {
    const el = stickyRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    // 고정 영역의 실제 고정 위치(top) + 높이 = 날짜 머리가 붙을 자리 (화면마다 위 여백이 달라 직접 잰다)
    const measure = () =>
      setStickyH(Math.round((parseFloat(getComputedStyle(el).top) || 0) + el.offsetHeight));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const [seenDay, setInView] = useState<string | null>(null);
  const inView = filter === 'all' ? seenDay : null;
  useEffect(() => {
    if (filter !== 'all' || typeof IntersectionObserver === 'undefined') return;
    const visible = new Map<string, boolean>();
    const els = [...document.querySelectorAll<HTMLElement>('main [data-day]')];
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries)
          visible.set((e.target as HTMLElement).dataset.day!, e.isIntersecting);
        setInView(els.find((el) => visible.get(el.dataset.day!))?.dataset.day ?? null);
      },
      // 위쪽 고정 머리(제목·칩 줄·지도/편집 줄, 켜져 있으면 지도까지) 아래부터 화면 절반까지
      {
        rootMargin: `-${Math.round(stickyRef.current?.getBoundingClientRect().bottom ?? 160)}px 0px -50% 0px`,
      },
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [filter, items, bookings, openRuns, mapBase, editing, folded]);
  useEffect(() => {
    const bar = chipsRef.current;
    const chip = inView ? bar?.querySelector<HTMLElement>(`[data-chip="${inView}"]`) : null;
    if (!bar || !chip) return;
    bar.scrollTo?.({
      left: chip.offsetLeft - (bar.clientWidth - chip.clientWidth) / 2,
      behavior: 'smooth',
    });
  }, [inView]);

  // 손동작: 하루 보기에서 옆으로 밀면 이전·다음 날, 일정을 꾹 누르면 편집 모드 (usePlanGestures)
  const gestures = usePlanGestures({
    day: typeof filter === 'number' ? filter : null,
    dayCount: days.length,
    swipeOn: !editing && mapBase !== 'large',
    pressOn: canEdit && !editing,
    onDay: (d) => setFilter(d),
    onLongPress: () => setEditing(true),
  });

  function setFilter(next: DayFilter) {
    setParams({ day: String(next) }, { replace: true });
  }

  function openAdd(date: LocalDate | null) {
    setFormOpen(true, { date });
  }

  function openDetail(item: ItineraryItem) {
    setSelectedId(item.id);
    setDetailOpen(true);
  }

  async function remove(item: ItineraryItem) {
    if (!(await confirmDelete(t('confirm.item', { name: item.title })))) return;
    setDetailOpen(false);
    await itemRepo.softDelete(item.id);
    snackbar(t('detail.deleted'), {
      label: t('common.undo'),
      onAction: () => void itemRepo.restore(item.id),
    });
  }

  /** 그날 순서 바꾸기. 그 사이 일정이 지워졌거나 하면 알려 준다 */
  async function reorder(date: LocalDate | null, ids: readonly string[]) {
    try {
      await itemRepo.reorderDay(trip.id, date, ids);
      return true;
    } catch {
      toast(t('common.failed'));
      return false;
    }
  }

  async function sortDay(date: LocalDate | null) {
    const dayItems = items.filter((i) => i.date === date);
    setDayMenuOpen(false);
    if (dayItems.filter((i) => i.startTime).length < 2) {
      toast(t('plan.sortNeedsTime'));
      return;
    }
    const before = dayItems.map((i) => i.id);
    if (!(await reorder(date, sortByTimeKeepingUntimed(dayItems)))) return;
    snackbar(t('plan.sorted'), {
      label: t('common.undo'),
      onAction: () => void reorder(date, before),
    });
  }

  // 동선 짧게 (docs/20 G6): 시간 없는 장소 순서만 바꿈, 되돌리기 가능
  async function shortenDay(date: LocalDate | null) {
    const dayItems = items.filter((i) => i.date === date);
    setDayMenuOpen(false);
    const r = shortestOrder(dayItems, distanceKm);
    if (!r) {
      toast(t('plan.routeAlreadyShort'));
      return;
    }
    const before = dayItems.map((i) => i.id);
    if (!(await reorder(date, r.ids))) return;
    snackbar(t('plan.routeShortened', { km: formatDistance(r.savedKm) }), {
      label: t('common.undo'),
      onAction: () => void reorder(date, before),
    });
  }

  // 날짜 메뉴의 [하루 동선] (메뉴가 열렸을 때만 계산): 해외는 Google 지도,
  // 국내(첫 곳이 한국)는 고른 길찾기 앱 — 국내는 Google 지도가 잘 안 됨 (2026-12-15 사용자 요청)
  const menuRoute = ((): { link: MapLink; app: MapApp } | null => {
    if (!dayMenuOpen) return null;
    const stops = dayRouteStops(
      items.filter((i) => i.date === menuDate),
      exitOf,
    );
    if (stops.length < 2) return null;
    if (!inKorea(stops[0]!)) {
      const web = dayRouteUrl(stops);
      return web ? { link: { web }, app: 'google' } : null;
    }
    const { directionsApp, domesticMap, travelMode } = useSettings.getState();
    const app =
      directionsApp !== 'ask' ? directionsApp : domesticMap !== 'ask' ? domesticMap : 'naver';
    const link = routeLink(app, travelMode, stops, window.location.hostname);
    return link ? { link, app } : null;
  })();

  const dayTitle = (date: LocalDate | null) => {
    const i = date ? days.indexOf(date) : -1;
    return date
      ? t('plan.dayHeader', { n: i + 1, date: formatMonthDay(date) })
      : t('plan.wishlist');
  };

  function openLodging(b: Booking) {
    // 일정표에 들어간 숙소 일정이 있으면 다른 장소처럼 상세 (시간·후기·메모·길찾기)
    const stay = items.find((i) => i.bookingId === b.id);
    if (stay) return openDetail(stay);
    const d = lodgingDestination(b);
    if (openDirectionsDirect(d, isDomestic)) return;
    setDirOpen(true, d);
  }

  // 날짜 칸에 넘기는 함수는 한 번만 만들고 최신 상태는 ref로 읽는다 — 날짜 칸 메모가 깨지지 않게 (docs/35 A3)
  const handlers = {
    markVisit,
    openHours,
    openAdd,
    openDetail,
    openLodging,
    openMenu: (date: LocalDate | null) => setDayMenuOpen(true, date),
    openPlans: (date: LocalDate) => setPlanOpen(true, date),
    openRoute: () => setRouteOpen(true),
    unfold: () => setToolsFolded(false),
    goBookings: () => void navigate(`/trips/${trip.id}/bookings`),
  };
  const latest = useRef(handlers);
  useEffect(() => {
    latest.current = handlers;
  });
  const dayCb = useMemo(
    () => ({
      visit: (item: ItineraryItem, v: Visit | null) => void latest.current.markVisit(item, v),
      weather: (date: LocalDate) => latest.current.openHours(date),
      add: (date: LocalDate | null) => latest.current.openAdd(date),
      open: (item: ItineraryItem) => latest.current.openDetail(item),
      menu: (date: LocalDate | null) => latest.current.openMenu(date),
      plans: (date: LocalDate) => latest.current.openPlans(date),
      route: () => latest.current.openRoute(),
      unfold: () => latest.current.unfold(),
      bookings: () => latest.current.goBookings(),
      lodging: (b: Booking) => latest.current.openLodging(b),
    }),
    [],
  );

  /** 같은 날 안에서 자리 바꾸기 — 보이는 일정 기준 (숨은 플랜 일정 때문에 한 번에 안 움직이지 않게) */
  const moveInDay = async (index: number) => {
    if (selected)
      await itemRepo.move(selected.id, selected.date, index, { among: sameDay.map((i) => i.id) });
  };

  async function moveTo(date: LocalDate | null) {
    if (!selected) return;
    const count = items.filter((i) => i.date === date).length;
    const from = {
      id: selected.id,
      date: selected.date,
      index: position - 1,
      planId: selected.planId,
      among: sameDay.map((i) => i.id),
    };
    await itemRepo.move(selected.id, date, count, {
      among: items.filter((i) => i.date === date).map((i) => i.id),
      planId: planOn(date),
    });
    // 이동 시트와 상세 시트를 함께 닫는다
    void navigate(-2);
    snackbar(t('move.moved'), {
      label: t('common.undo'),
      onAction: () => void itemRepo.move(from.id, from.date, from.index, from),
    });
  }

  // 실험실 "다른 날과 바꾸기": 예약 일정은 제자리, 알림에서 되돌리기
  async function swapWith(other: LocalDate | null) {
    const a = menuDate;
    setSwapOpen(false);
    if (!a || !other || a === other) return;
    const { moves, kept } = swapMoves(items, a, other);
    const back = moves.map((m) => ({
      id: m.id,
      to: m.to === a ? other : a,
      planId: items.find((i) => i.id === m.id)?.planId,
    }));
    await itemRepo.setDates(
      trip.id,
      moves.map((m) => ({ ...m, planId: planOn(m.to) })),
    );
    snackbar(t(kept > 0 ? 'swapDays.doneKept' : 'swapDays.done'), {
      label: t('common.undo'),
      onAction: () => void itemRepo.setDates(trip.id, back),
    });
  }

  return (
    <div className="flex flex-col">
      <TravelModeGate trip={trip} />
      {/* 실험실 "여권 만료 경고" (docs/35 B2) */}
      <div className="flex flex-col gap-2 px-5 empty:hidden">
        <PassportBanner trip={trip} />
        {/* 실험실 "첫 여행 시작 안내" (2026-12-11) */}
        <FirstTripGuide
          trip={trip}
          bookings={bookings}
          items={allItems}
          canEdit={canEdit}
          onBookings={() => void navigate(`/trips/${trip.id}/bookings`)}
          onAddPlan={() => openAdd(trip.undated ? null : trip.startDate)}
        />
        {trip.undated && (
          <p className="flex items-center justify-between gap-2 rounded-btn bg-bg-subtle px-3 py-2 text-caption text-fg-sub">
            {t('undated.label')}
            {canEdit && (
              <button
                type="button"
                onClick={() => void navigate(`/trips/${trip.id}/settings`)}
                className="min-h-8 font-semibold text-primary"
              >
                {t('undated.setDates')}
              </button>
            )}
          </p>
        )}
        <OfflinePrepCard trip={trip} />
      </div>
      {/* 노선도는 도구 줄을 접어도 열린다 — 접힌 줄 안에 두면 그려지지 않았다 (2026-12-17 사용자 신고) */}
      {routeOpen && (
        <Suspense fallback={null}>
          <TripRouteSheet
            open={routeOpen}
            onOpenChange={setRouteOpen}
            days={days.map((d, index) => ({
              index,
              date: formatMonthDay(d),
              // 번호는 목록과 같게 — 메모도 세고 노선도에서는 빼기만 (2026-11-25)
              stops: items
                .filter((i) => i.date === d)
                .map((i, n) => ({ i, n: n + 1 }))
                .filter(({ i }) => i.kind !== 'note')
                .map(({ i, n }) => ({ name: i.title, n })),
            }))}
          />
        </Suspense>
      )}
      {/* 날짜 칩·지도·편집은 스크롤해도 늘 보이게, 켜 둔 지도도 함께 고정 (사용자 요청 2026-10-26).
          전체 화면 지도는 이 상자 안에서 fixed라 위 머리(z-20)보다 위로 올라오게 상자를 올린다 */}
      <div aria-hidden="true" className="h-0" />
      <div
        ref={stickyRef}
        data-plan-sticky=""
        className={cn(
          // 평소엔 투명, 붙었을 때만 유리. 전체 화면 지도는 이 상자 안에서 fixed라
          // 유리(backdrop-filter)가 그 기준을 바꾸지 않게 그동안은 꽉 찬 바탕 (2026-12-23)
          mapView === 'full'
            ? 'sticky top-[var(--topbar-h,calc(var(--safe-top)+56px))] z-50 bg-bg'
            : 'tp-stick sticky top-[var(--topbar-h,calc(var(--safe-top)+56px))] z-10',
        )}
      >
        {/* 접으면 이 줄은 높이 0 — 펴기 버튼은 날짜 머리 오른쪽에 (빈 공간 최소화, 사용자 요청 2026-11-17) */}
        {folded ? (
          headerUnfold ? null : (
            <div className="flex justify-end pr-2">
              <IconButton
                label={t('plan.toolsUnfold')}
                icon={<ChevronDown />}
                aria-expanded={false}
                onClick={() => setToolsFolded(false)}
              />
            </div>
          )
        ) : (
          <>
            <div className="flex items-center">
              <ScrollRow
                ref={chipsRef}
                role="toolbar"
                aria-label={t('plan.dayChipsLabel')}
                outerClassName="min-w-0 flex-1"
                // 위아래 여백 6px로 두 줄 간격을 맞춘다 (사용자 요청 2026-11-18)
                className="flex gap-1.5 py-1.5 pl-5"
              >
                {/* 고른 칩이 가장 눈에 띄게 (docs/31 U2): [전체]는 진한 바탕, 안 고른 일차 칩은 회색 + 일차 색 점만 */}
                <Chip
                  size="sm"
                  selected={filter === 'all'}
                  className={filter === 'all' ? 'bg-fg! text-bg!' : undefined}
                  onClick={() => setFilter('all')}
                >
                  {t('plan.all')}
                </Chip>
                {days.map((d, i) => (
                  <Chip
                    size="sm"
                    key={d}
                    data-chip={d}
                    aria-current={inView === d ? 'location' : undefined}
                    // 노선 색 알약 (docs/29 §4.3): 고르면 진한 노선 색 채움, 아니면 회색 칩 + 노선 색 점 (docs/31 U2). 버튼 구조·이름은 그대로
                    style={routeStyle(i)}
                    className={
                      filter === i + 1
                        ? 'border-transparent! bg-[var(--route-ink)]! text-on-primary!'
                        : inView === d
                          ? 'border-primary text-primary'
                          : undefined
                    }
                    selected={filter === i + 1}
                    onClick={() => setFilter(i + 1)}
                    // 글자가 번갈아 바뀌어도 이름은 그대로 "N일차 11.17 (화)" (+ 오늘)
                    aria-label={
                      t('plan.dayChip', { n: i + 1, date: formatMonthDay(d) }) +
                      (d === today ? ` · ${t('date.today')}` : '')
                    }
                    leading={
                      <span
                        aria-hidden="true"
                        className="size-2 rounded-full"
                        style={{
                          background: filter === i + 1 ? 'var(--tp-on-primary)' : dayColor(i),
                        }}
                      />
                    }
                  >
                    {/* "N일차"와 날짜를 번갈아 — 아래 날짜 머리줄과 같은 글자 (사용자 요청 2026-11-18).
                        칩 폭은 날짜(더 긴 쪽)에 맞춰 고정: 보이지 않는 날짜 글자로 자리를 잡고 그 위에서 굴린다 */}
                    <span aria-hidden="true" className="tabular relative inline-grid">
                      <span className="invisible">{formatMonthDay(d)}</span>
                      <RollingSlot
                        className="absolute! inset-0 h-full! justify-center"
                        items={[
                          <span key="day">{t('plan.dayN', { n: i + 1 })}</span>,
                          <span key="date">{formatMonthDay(d)}</span>,
                        ]}
                      />
                    </span>
                  </Chip>
                ))}
                <Chip
                  size="sm"
                  data-chip="wish"
                  aria-current={inView === 'wish' ? 'location' : undefined}
                  className={inView === 'wish' ? 'border-primary text-primary' : undefined}
                  selected={filter === 'wish'}
                  onClick={() => setFilter('wish')}
                >
                  {t('plan.wishlist')}
                </Chip>
              </ScrollRow>
              {!editing && (
                <IconButton
                  label={t('plan.toolsFold')}
                  icon={<ChevronUp />}
                  aria-expanded={true}
                  // 칩 줄 높이(40)를 넘지 않게 — 너비 44는 그대로
                  className="mr-2 h-10! shrink-0"
                  onClick={() => setToolsFolded(true)}
                />
              )}
            </div>

            <div className="flex items-center justify-between gap-2 px-5 tight:flex-wrap">
              {editing ? (
                <p className="flex-1 text-caption text-fg-muted">{t('plan.editHint')}</p>
              ) : (
                <Chip
                  size="sm"
                  selected={mapBase !== 'closed'}
                  leading={<MapIcon aria-hidden="true" className="size-3.5" />}
                  onClick={() => setMapBase(toggleMapBase(mapBase))}
                >
                  {t('map.toggle')}
                </Chip>
              )}
              {/* 여행 당일: 지금 위치에서 다음 일정까지 (사용자 요청 2026-10-27) */}
              {!editing && nextStopItem && nowTime && (
                <div className="flex min-w-0 flex-1 justify-center tight:order-last tight:basis-full">
                  <NextStopBar next={nextStopItem} now={nowTime} />
                </div>
              )}
              {canEdit && (
                <Button
                  size="sm"
                  // 지도 칩과 같은 높이 28 (너비는 넉넉해 누르기 쉬움)
                  className="h-7!"
                  variant={editing ? 'primary' : 'ghost'}
                  disabled={items.length === 0 && !editing}
                  onClick={() => setEditing(!editing)}
                >
                  {editing ? t('plan.editDone') : t('plan.edit')}
                </Button>
              )}
            </div>
          </>
        )}

        {mapView !== 'closed' && (
          <div className="px-5 pt-2">
            <Suspense fallback={<div className="h-60 rounded-card bg-bg-subtle" />}>
              <TripMap
                trip={trip}
                items={mapItems}
                lodgings={mapLodgings}
                dayIndexOf={dayIndexOf}
                exitOf={exitOf}
                // 크게 볼 때 핀을 누르면 아래 카드를 그 일정으로, 작게 볼 때는 바로 상세
                onSelect={(i) => (mapView === 'small' ? openDetail(i) : setPagerId(i.id))}
                size={mapView}
                focus={mapView === 'small' ? undefined : pagerItem}
                onSizeChange={(next) => {
                  const step = resizeMap(mapView, next);
                  if (step.kind === 'openFull') setMapFull(true);
                  else if (step.kind === 'closeFull') setMapFull(false);
                  else setMapBase(step.base);
                }}
              />
            </Suspense>
          </div>
        )}
      </div>

      <div
        {...gestures}
        className={cn('flex flex-col px-5', editing ? 'gap-6' : 'gap-6 pb-4')}
        style={{ '--day-top': `${stickyH}px` } as CSSProperties}
      >
        {/* 막 만든 여행: 무엇부터 할지 (docs/20 U5) */}
        {items.length === 0 && canEdit && !editing && (
          <div className="flex flex-col gap-2 rounded-card bg-bg-subtle p-4">
            <p className="text-body-2 font-semibold">{t('plan.startTitle')}</p>
            {/* 카드와 같은 회색 버튼이라 누르는 곳인지 안 보였다 → 흰 바탕 + 테두리 + 아이콘 (사용자 요청 2026-11-23) */}
            <div className="grid grid-cols-2 gap-2">
              <Button
                variant="secondary"
                className="border border-line bg-surface whitespace-nowrap text-primary tight:gap-1 tight:px-2"
                leading={<Search aria-hidden="true" className="size-4" />}
                onClick={() => void navigate(`/trips/${trip.id}/places`)}
              >
                {t('plan.startPlaces')}
              </Button>
              <Button
                variant="secondary"
                className="border border-line bg-surface whitespace-nowrap text-primary tight:gap-1 tight:px-2"
                leading={<Sparkles aria-hidden="true" className="size-4" />}
                onClick={() => void navigate(`/ai?trip=${trip.id}`)}
              >
                {t('plan.startAi')}
              </Button>
            </div>
          </div>
        )}
        {mapBase === 'large' && !editing ? (
          <MapPager
            list={pagerList}
            current={Math.max(
              0,
              pagerList.findIndex((p) => p.item.id === pagerItem?.id),
            )}
            onChange={(i) => setPagerId(pagerList[i]?.item.id ?? null)}
            onOpen={openDetail}
          />
        ) : editing ? (
          <Suspense fallback={null}>
            <EditModeList
              sections={sections.map((s) => ({
                ...s,
                color: s.date ? dayColor(s.index) : 'var(--tp-fg-muted)',
              }))}
              items={items}
              days={days}
              planOn={planOn}
            />
          </Suspense>
        ) : (
          // 막 만든 여행(일정이 하나도 없음)은 날마다 한 줄씩 — 묶으면 날짜 구조가 안 보임
          groupEmptyDays(sections, (d) => isEmptyDay(d), filter === 'all' && items.length > 0).map(
            (g) =>
              g.kind === 'empty-run' && !openRuns.has(g.key) ? (
                <EmptyRun
                  key={g.key}
                  from={g.days[0]!}
                  to={g.days[g.days.length - 1]!}
                  onOpen={() => setOpenRuns((s) => new Set(s).add(g.key))}
                />
              ) : (
                g.days.map(({ date, index }) =>
                  filter === 'all' && date && isEmptyDay(date) ? (
                    <EmptyDayRow
                      key={date}
                      date={date}
                      index={index}
                      isToday={date === today}
                      canEdit={canEdit}
                      onAdd={() => openAdd(date)}
                      weather={weather[date]}
                      onWeather={() => openHours(date)}
                    />
                  ) : (
                    <DaySection
                      key={date ?? 'wish'}
                      date={date}
                      index={index}
                      items={itemsByDate.get(date) ?? NO_ITEMS}
                      isToday={date === today}
                      timezone={trip.timezone}
                      onVisitItem={dayCb.visit}
                      historyOf={historyOf}
                      weather={date ? weather[date] : undefined}
                      onWeather={date ? dayCb.weather : undefined}
                      sun={date ? (sunByDay?.get(date) ?? null) : null}
                      isPast={date !== null && date < today}
                      lodging={date ? (perDay.get(date)?.lodging ?? null) : null}
                      wishes={date ? wishItems : undefined}
                      checkouts={date ? perDay.get(date)?.checkouts : undefined}
                      holiday={date ? holidays[date] : undefined}
                      lodgingCoords={
                        date ? coordsOfBooking(perDay.get(date)?.lodging?.booking.id) : undefined
                      }
                      breakfast={date ? (perDay.get(date)?.breakfast ?? null) : null}
                      bookingRows={date ? (perDay.get(date)?.bookingRows ?? NO_ROWS) : NO_ROWS}
                      bookingById={bookingById}
                      bookingSpots={bookingSpots}
                      luggage={date ? luggageOf(date) : null}
                      mapCtx={mapCtx}
                      onBooking={dayCb.bookings}
                      onLodging={dayCb.lodging}
                      canEdit={canEdit}
                      onAdd={dayCb.add}
                      onOpen={dayCb.open}
                      onMenu={dayCb.menu}
                      plan={date && plansView.on ? plansView.info[date] : undefined}
                      onPlans={date && plansView.on ? dayCb.plans : undefined}
                      hideWhenEmpty={filter === 'all' && date === null}
                      onRouteMap={dayCb.route}
                      onUnfold={headerUnfold ? dayCb.unfold : undefined}
                      noteTrip={dayNoteOn && canEdit && date && date <= today ? trip : undefined}
                      tripRange={tripRange}
                    />
                  ),
                )
              ),
          )
        )}
      </div>

      <DayHoursSheet
        date={hoursDate}
        hours={hoursDate ? weather[hoursDate]?.hours : undefined}
        air={hoursDate ? weather[hoursDate]?.air : undefined}
        open={hoursOpen}
        onOpenChange={setHoursOpen}
        itemsAt={
          rainOn && hoursDate ? hourTitles(itemsByDate.get(hoursDate) ?? NO_ITEMS) : undefined
        }
      />
      <DayMenuSheet
        open={dayMenuOpen}
        onOpenChange={setDayMenuOpen}
        items={items}
        date={menuDate}
        dayLabel={dayTitle(menuDate)}
        canEdit={canEdit}
        hasLodging={!!menuDate && lodgingsOfDay(bookings, menuDate).length > 0}
        route={menuRoute}
        onSwitch={switchDayMenuTo}
        onSort={() => void sortDay(menuDate)}
        onShorten={() => void shortenDay(menuDate)}
        wish={{
          country: trip.destinations.find((d) => d.countryCode)?.countryCode,
          onMap: () => {
            setFilter('wish');
            setMapBase('small');
          },
        }}
      />
      {wishSpreadOpen && (
        <WishSpreadSheet
          open={wishSpreadOpen}
          onOpenChange={setWishSpreadOpen}
          trip={trip}
          items={items}
          planOn={planOn}
        />
      )}
      {wishSavedOpen && (
        <WishSavedSheet
          open={wishSavedOpen}
          onOpenChange={setWishSavedOpen}
          trip={trip}
          items={items}
        />
      )}

      {lodgingStopsOpen && menuDate && (
        <LodgingStopsSheet
          open={lodgingStopsOpen}
          onOpenChange={setLodgingStopsOpen}
          tripId={trip.id}
          date={menuDate}
          lodgings={lodgingsOfDay(bookings, menuDate)}
          dayItems={items.filter((i) => i.date === menuDate)}
          planId={plansView.info[menuDate]?.plan?.id}
        />
      )}
      {bulkOpen && menuDate && (
        <BulkAddSheet open={bulkOpen} onOpenChange={setBulkOpen} tripId={trip.id} date={menuDate} />
      )}
      {dupOpen && (
        <DuplicateDaySheet
          open={dupOpen}
          onOpenChange={setDupOpen}
          trip={trip}
          from={menuDate}
          items={items.filter((i) => i.date === menuDate)}
          undo
          planOn={planOn}
        />
      )}
      {swapOpen && menuDate && (
        <MoveDaySheet
          open={swapOpen}
          onOpenChange={setSwapOpen}
          days={days}
          items={items}
          current={menuDate}
          onPick={(d) => void swapWith(d)}
          title={t('swapDays.pick', { day: dayTitle(menuDate) })}
          noWish
        />
      )}

      <ItemFormSheet
        open={formOpen}
        onOpenChange={setFormOpen}
        tripId={trip.id}
        date={formTarget.date}
        item={formTarget.itemId ? items.find((i) => i.id === formTarget.itemId) : undefined}
        planId={formTarget.date ? plansView.info[formTarget.date]?.plan?.id : undefined}
        focus={formTarget.focus}
      />
      {plansView.on && (
        <DayPlanSheet
          open={planOpen}
          onOpenChange={setPlanOpen}
          trip={trip}
          date={planDate}
          title={dayTitle(planDate)}
          info={planDate ? plansView.info[planDate] : undefined}
          canEdit={canEdit}
        />
      )}
      <ItemDetailSheet
        open={detailOpen}
        onOpenChange={setDetailOpen}
        item={selected}
        dayLabel={selectedDayLabel}
        showDone={ongoing}
        mapApp={isDomestic ? 'naver' : 'google'}
        onDirections={() => {
          if (!selected) return;
          const d = {
            name: selected.title,
            address: selected.place?.address,
            coords: selected.place?.coords,
          };
          if (openDirectionsDirect(d, isDomestic)) return;
          setDirOpen(true, d);
        }}
        onEdit={(focus) => {
          if (selected)
            setFormOpen(true, {
              date: selected.date,
              itemId: selected.id,
              ...(focus ? { focus } : {}),
            });
        }}
        onMoveDay={() => setMoveOpen(true)}
        onDelete={() => selected && void remove(selected)}
        onToggleDone={(done) => selected && void itemRepo.update(selected.id, { done })}
        onVisit={
          selected && canEdit && selectedPast ? (v) => void markVisit(selected, v) : undefined
        }
        tripId={trip.id}
        visited={!!selected?.date && selected.date <= today}
        domestic={isDomestic}
        near={trip.destinations.find((d) => d.coords)?.coords}
        countryCode={
          trip.destinations.find((d) => d.countryCode && d.countryCode !== 'KR')?.countryCode
        }
        onVisitTime={(time) =>
          selected && void itemRepo.update(selected.id, { startTime: time || undefined })
        }
        position={position}
        total={sameDay.length}
        // 같은 날 안에서 한 칸씩 (시트는 열어 둔 채 바로 반영)
        onMoveUp={() => selected && void moveInDay(position - 2)}
        onMoveDown={() => selected && void moveInDay(position)}
        prevTitle={sameDay[position - 2]?.title}
        nextTitle={sameDay[position]?.title}
        onStep={(dir) => {
          const next = sameDay[position - 1 + dir];
          if (next) setSelectedId(next.id);
        }}
        readOnly={!canEdit}
        booking={selected ? bookingForItem(selected, bookings) : undefined}
        onOpenBooking={() => void navigate(`/trips/${trip.id}/bookings`)}
      />
      <DirectionsSheet
        open={dirOpen}
        onOpenChange={setDirOpen}
        destination={dirDest}
        isDomestic={isDomestic}
      />
      <MoveDaySheet
        open={moveOpen}
        onOpenChange={setMoveOpen}
        days={days}
        items={items}
        current={selected?.date}
        onPick={(d) => void moveTo(d)}
      />
    </div>
  );
}

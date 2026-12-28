import {
  addDays,
  distanceKm,
  diffDays,
  inKorea,
  type Booking,
  type ItineraryItem,
  type LocalDate,
  type LocalTime,
} from '@trippocket/shared';

export interface LodgingNight {
  booking: Booking;
  /** 몇 번째 밤 (1부터) */
  night: number;
  /** 전체 박 수 */
  nights: number;
}

/**
 * 그날 밤 묵는 숙소 (docs/04 §3 Booking: start.date ≤ d < end.date — 체크아웃 날은 제외).
 * 숙소 예약이 겹치면 체크인이 늦은 쪽 (옮겨 간 숙소).
 */
export function lodgingForNight(
  bookings: readonly Booking[],
  date: LocalDate,
): LodgingNight | null {
  let found: LodgingNight | null = null;
  for (const b of bookings) {
    if (b.kind !== 'lodging' || !b.end) continue;
    const nights = diffDays(b.start.date, b.end.date);
    const night = diffDays(b.start.date, date) + 1;
    if (night >= 1 && night <= nights) {
      if (!found || diffDays(found.booking.start.date, b.start.date) > 0) {
        found = { booking: b, night, nights };
      }
    }
  }
  return found;
}

/**
 * 숙소 길찾기 목적지. 국내 숙소는 좌표까지 — 이름만 넘기면 지도 앱이 엉뚱한 곳을 찾기도 한다 (2026-12-28).
 * 해외는 Google 지도가 이름·주소로 숙소를 찾아 주므로 그대로 둔다
 */
export function lodgingDestination(b: Booking) {
  const coords = b.start.coords;
  return {
    name: b.title,
    address: b.details?.address,
    ...(coords && inKorea(coords) ? { coords } : {}),
  };
}

/** 지금 시각 이후 첫 일정 (안 다녀온 것, 메모·미방문은 빼고). 시간 없는 일정은 시간 있는 일정이 다 지난 뒤 순서대로 */
export function nextItem(dayItems: readonly ItineraryItem[], now: LocalTime): ItineraryItem | null {
  const pending = dayItems.filter((i) => !i.done && i.kind !== 'note' && i.visit !== 'skipped');
  return (
    pending.find((i) => i.startTime && i.startTime >= now) ??
    pending.find((i) => !i.startTime) ??
    null
  );
}

/** 시간대별 시각 형식기 (만들기가 비싸 한 번만) */
const clockFormat = new Map<string, Intl.DateTimeFormat>();

/** 여행지 시간대의 지금 시각 "HH:mm" */
export function nowTimeIn(timezone: string, now: Date = new Date()): LocalTime {
  let f = clockFormat.get(timezone);
  if (!f) {
    f = new Intl.DateTimeFormat('en-GB', {
      timeZone: timezone,
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    });
    clockFormat.set(timezone, f);
  }
  return f.format(now);
}

/** "HH:mm"까지 남은 분 (지났으면 음수) */
export function minutesUntil(from: LocalTime, to: LocalTime): number {
  const m = (t: LocalTime) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
  return m(to) - m(from);
}

export interface BookingRow {
  booking: Booking;
  /** 항공권이 다음 날 도착하면 도착일에는 'arrive' */
  part: 'start' | 'arrive';
  time: LocalTime | undefined;
}

/**
 * 그날 일정 위에 보여줄 예약 (숙소 제외 — 숙소는 날짜 아래 띠로).
 * 항공권은 출발일, 그리고 도착일이 다르면 도착일에도. 시간순.
 */
export function bookingRowsForDay(bookings: readonly Booking[], date: LocalDate): BookingRow[] {
  const rows: BookingRow[] = [];
  for (const b of bookings) {
    if (b.kind === 'lodging') continue;
    if (b.start.date === date) rows.push({ booking: b, part: 'start', time: b.start.time });
    else if (b.kind === 'flight' && b.end?.date === date)
      rows.push({ booking: b, part: 'arrive', time: b.end.time });
  }
  return rows.sort((a, b) => (a.time ?? '').localeCompare(b.time ?? ''));
}

/**
 * 일정에 연결된 예약 (docs/16 D2): bookingId가 있으면 그것, 없으면 같은 날·같은 종류·같은 시각의 예약.
 * 이동 일정 ↔ 항공·기차·렌터카, 숙소 ↔ 숙소(체크인 날), 맛집 ↔ 음식점
 */
export function bookingForItem(
  item: {
    date: LocalDate | null;
    kind: string;
    startTime?: string | undefined;
    bookingId?: string | undefined;
  },
  bookings: readonly Booking[],
): Booking | undefined {
  const live = bookings.filter((b) => !b.deletedAt);
  if (item.bookingId) return live.find((b) => b.id === item.bookingId);
  if (!item.date) return undefined;
  const kinds: Partial<Record<string, readonly Booking['kind'][]>> = {
    transport: ['flight', 'transfer', 'train', 'car'],
    lodging: ['lodging'],
    food: ['restaurant'],
    activity: ['tour', 'ticket'],
  };
  const want = kinds[item.kind];
  if (!want) return undefined;
  const same = live.filter((b) => want.includes(b.kind) && b.start.date === item.date);
  if (item.kind === 'lodging') return same[0];
  return same.find((b) => b.start.time && b.start.time === item.startTime);
}

/** 숙소에서 조식을 먹는 아침들: 체크인 다음 날 ~ 체크아웃 날 */
export function breakfastMornings(b: Booking): LocalDate[] {
  if (b.kind !== 'lodging' || !b.end) return [];
  const out: LocalDate[] = [];
  for (let i = 1; i <= diffDays(b.start.date, b.end.date); i++) out.push(addDays(b.start.date, i));
  return out;
}

/** 그날 아침 조식이 있는 숙소 (사용자 요청 2026-10-26) */
export function breakfastOn(bookings: readonly Booking[], date: LocalDate): Booking | null {
  for (const b of bookings) {
    if (b.kind !== 'lodging' || !b.details?.breakfast || b.deletedAt) continue;
    if (!breakfastMornings(b).includes(date)) continue;
    const dates = b.details.breakfastDates;
    if (!dates || dates.includes(date)) return b;
  }
  return null;
}

/**
 * 그날 관련 숙소 (2026-11-25 사용자 요청 — 지도 숙소 핀·[숙소 일정 추가]):
 * 아침에 나오는 숙소(전날 밤 묵은 곳 = 오늘 체크아웃) 먼저, 그다음 오늘 밤 숙소. 같은 숙소면 하나만.
 * 숙소를 옮기는 날은 둘 다 — 골라서 쓴다
 */
export function lodgingsOfDay(bookings: readonly Booking[], date: LocalDate): Booking[] {
  const out: Booking[] = [];
  const morning = lodgingForNight(bookings, addDays(date, -1))?.booking;
  if (morning) out.push(morning);
  const night = lodgingForNight(bookings, date)?.booking;
  if (night && !out.some((b) => b.id === night.id)) out.push(night);
  return out;
}

/** 숙소와 직선거리 이만큼 안이면 "(숙소 근처)" (2026-11-25 사용자 요청) */
export const NEAR_LODGING_KM = 1;

/**
 * 일정 장소가 그날 숙소와 1km 안인가 (숙소 일정·숙소 예약에서 온 일정은 빼고).
 * 좌표가 있는 장소·숙소만 — 없으면 false
 */
export function isNearLodging(
  item: ItineraryItem,
  lodgings: readonly Booking[],
  /**
   * 예약에 좌표가 없을 때 쓸 그 숙소 일정의 좌표 (예약 id → 좌표). 해외 숙소는 Google에서 찾은 좌표를
   * 예약에 남기지 않아 일정에만 있다 — 그래서 해외에서는 "(숙소 근처)"가 뜨지 않았다 (2026-12-16 사용자 신고)
   */
  spots?: ReadonlyMap<string, { lat: number; lng: number }>,
): boolean {
  const c = item.place?.coords;
  if (!c || item.kind === 'lodging' || item.kind === 'note') return false;
  return lodgings.some((b) => {
    const at = b.start.coords ?? spots?.get(b.id);
    return !!at && b.id !== item.bookingId && distanceKm(c, at) <= NEAR_LODGING_KM;
  });
}

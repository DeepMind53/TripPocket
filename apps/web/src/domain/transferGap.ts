import {
  addDays,
  type Booking,
  type ItineraryItem,
  type LocalDate,
  type Trip,
} from '@trippocket/shared';
import { lodgingForNight } from './lodging';
import { visitCity } from './visitLog';

/** 숙소 도시가 바뀌는 날 이동 예약이 없는 곳 (date = 옮기는 날 = 앞 숙소 체크아웃 날) */
export interface TransferGap {
  date: LocalDate;
  from: string;
  to: string;
}

/** 도시를 옮길 만한 예약: 항공·기차(버스·배 포함)·픽업 */
const RIDES: readonly Booking['kind'][] = ['flight', 'train', 'transfer'];

/** 숙소 예약의 도시 — 좌표·주소·이름으로 여행 목적지 도시 중에서 (방문 기록과 같은 방법) */
function stayCity(b: Booking, trip: Pick<Trip, 'destinations'>) {
  return visitCity(
    {
      title: b.title,
      place: {
        name: b.title,
        ...(b.details?.address ? { address: b.details.address } : {}),
        ...(b.start.coords ? { coords: b.start.coords } : {}),
      },
    },
    trip,
  );
}

/** 그날 이동을 맡는 예약이나 이동 일정이 있는지 (렌터카는 빌린 기간 전체) */
function hasRide(
  date: LocalDate,
  bookings: readonly Booking[],
  items: readonly Pick<ItineraryItem, 'date' | 'kind' | 'transport' | 'deletedAt'>[],
): boolean {
  const booked = bookings.some(
    (b) =>
      (RIDES.includes(b.kind) && (b.start.date === date || b.end?.date === date)) ||
      (b.kind === 'car' && b.start.date <= date && date <= (b.end?.date ?? b.start.date)),
  );
  if (booked) return true;
  return items.some(
    (i) =>
      !i.deletedAt && i.date === date && i.kind === 'transport' && i.transport?.mode !== 'walk',
  );
}

/**
 * 실험실 "이동 예약 확인" (2026-12-15): 밤 N과 밤 N+1의 숙소 도시가 다른데
 * 그날 항공·기차·픽업 예약도, 렌터카도, 이동 일정도 없으면. 기기 안 데이터로만 계산한다.
 * 도시를 모르는 숙소(목적지 도시가 하나뿐이거나 멀리 떨어진 곳)는 건너뛴다 — 잘못 알리지 않게
 */
export function transferGaps(
  trip: Pick<Trip, 'startDate' | 'endDate' | 'destinations'>,
  bookings: readonly Booking[],
  items: readonly Pick<ItineraryItem, 'date' | 'kind' | 'transport' | 'deletedAt'>[],
): TransferGap[] {
  const live = bookings.filter((b) => !b.deletedAt);
  const out: TransferGap[] = [];
  for (let d = trip.startDate; addDays(d, 1) < trip.endDate; d = addDays(d, 1)) {
    const next = addDays(d, 1);
    const a = lodgingForNight(live, d)?.booking;
    const b = lodgingForNight(live, next)?.booking;
    if (!a || !b || a.id === b.id) continue;
    const from = stayCity(a, trip);
    const to = stayCity(b, trip);
    if (!from || !to || from.key === to.key) continue;
    if (hasRide(next, live, items)) continue;
    out.push({ date: next, from: from.name, to: to.name });
  }
  return out;
}

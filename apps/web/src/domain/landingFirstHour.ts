import type { Booking, LocalDate, Trip } from '@trippocket/shared';
import { isDomesticTrip } from './tripPlace';

/**
 * 실험실 "도착 첫 한 시간" (2026-12-15): 해외로 가는 첫 항공편이 내린 날, 도착 시각부터 6시간 동안
 * 입국 → 유심·eSIM → 교통카드 → 숙소 가는 길 순서 카드. 기기 안 데이터로만 계산하는 순수 함수
 */
export const LANDING_STEPS = ['entry', 'sim', 'transit', 'stay'] as const;
export type LandingStep = (typeof LANDING_STEPS)[number];

/** 도착 뒤 카드를 보여 주는 시간 (분) */
export const LANDING_WINDOW_MIN = 6 * 60;

const mins = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));

/**
 * 지금 카드를 띄울 항공편 (없으면 null).
 * - 국내 여행 → 없음
 * - 여행의 첫 항공편(가는 편)만 — 여행 마지막 날 도착하는 편(돌아오는 편)은 빼고
 * - 오늘(여행지 날짜)이 도착일이고, 도착 시각 ~ 6시간 뒤. 도착 시각이 없으면 그날 내내
 */
export function landingFlight(
  trip: Pick<Trip, 'destinations' | 'timezone' | 'endDate'>,
  bookings: readonly Booking[],
  today: LocalDate,
  now: string,
): Booking | null {
  if (isDomesticTrip(trip)) return null;
  const first = bookings
    .filter((b) => b.kind === 'flight' && !b.deletedAt && b.end)
    .sort((a, b) =>
      `${a.start.date} ${a.start.time ?? ''}`.localeCompare(
        `${b.start.date} ${b.start.time ?? ''}`,
      ),
    )[0];
  const end = first?.end;
  if (!first || !end || end.date >= trip.endDate || end.date !== today) return null;
  if (!end.time) return first;
  const d = mins(now) - mins(end.time);
  return d >= 0 && d < LANDING_WINDOW_MIN ? first : null;
}

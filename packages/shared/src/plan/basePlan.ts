import type { Booking, DayPlan, ItineraryItem, Trip } from '../schema/entities';

/**
 * 일정이 속한 대안 플랜(Plan B) id. null = 기본 일정.
 * 플랜이 지워졌거나 플랜 날짜와 일정 날짜가 다르면 기본으로 본다 — 어느 화면에도 안 보이는 일정이 생기지 않게 (2026-12-28)
 */
export function planIdOf(
  plans: readonly DayPlan[] | undefined,
  item: Pick<ItineraryItem, 'planId' | 'date'>,
): string | null {
  if (!item.planId) return null;
  return plans?.some((p) => p.id === item.planId && p.date === item.date) ? item.planId : null;
}

/**
 * 남에게 보내는 일정 (글·보기 전용 링크): 대안 플랜 일정은 빼고,
 * 이미 일정으로 들어간 예약은 예약 줄에서 뺀다 — 같은 비행기·숙소가 두 번 나왔다 (2026-12-28)
 */
export function sharedRows(
  trip: Pick<Trip, 'dayPlans'>,
  items: readonly ItineraryItem[],
  bookings: readonly Booking[],
): { items: ItineraryItem[]; bookings: Booking[] } {
  const base = items.filter((i) => !i.deletedAt && !planIdOf(trip.dayPlans, i));
  const placed = new Set(base.map((i) => (i.date ? i.bookingId : undefined)));
  return { items: base, bookings: bookings.filter((b) => !b.deletedAt && !placed.has(b.id)) };
}

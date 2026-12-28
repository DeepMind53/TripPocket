import { expect, it } from 'vitest';
import type { Booking, ItineraryItem } from '../schema/entities';
import { planIdOf, sharedRows } from './basePlan';

const plans = [{ id: 'p', date: '2026-10-24', name: 'B', match: 'any' as const, conditions: [] }];
const item = (v: Partial<ItineraryItem>) => ({ date: '2026-10-24', ...v }) as ItineraryItem;

it('플랜이 지워졌거나 날짜가 다르면 기본 일정', () => {
  expect(planIdOf(plans, item({ planId: 'p' }))).toBe('p');
  expect(planIdOf(plans, item({ planId: 'p', date: '2026-10-25' }))).toBeNull();
  expect(planIdOf(plans, item({ planId: 'p', date: null }))).toBeNull();
  expect(planIdOf(plans, item({ planId: 'gone' }))).toBeNull();
  expect(planIdOf(undefined, item({ planId: 'p' }))).toBeNull();
});

it('보낼 때는 대안 플랜 일정과, 일정에 이미 있는 예약을 뺀다', () => {
  const r = sharedRows(
    { dayPlans: plans },
    [
      item({ id: 'base', bookingId: 'b1' }),
      item({ id: 'alt', planId: 'p', bookingId: 'b2' }),
      item({ id: 'wish', date: null, bookingId: 'b3' }),
    ],
    [{ id: 'b1' }, { id: 'b2' }, { id: 'b3' }] as Booking[],
  );
  expect(r.items.map((i) => i.id)).toEqual(['base', 'wish']);
  expect(r.bookings.map((b) => b.id)).toEqual(['b2', 'b3']);
});

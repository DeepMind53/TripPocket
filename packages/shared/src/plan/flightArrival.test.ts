import { expect, it } from 'vitest';
import type { ItineraryItem } from '../schema/entities';
import { isFlightArrival } from './flightArrival';

const at = (name: string, v: Partial<ItineraryItem> = {}) =>
  ({ kind: 'transport', bookingId: 'f', place: { name }, ...v }) as ItineraryItem;
const leg = at('청주국제공항', { transport: { mode: 'flight', from: 'CJJ', to: 'TPE' } });
const arrival = at('타오위안국제공항');

it('도착 공항만 — 출발 공항·비행 일정·직접 넣은 일정은 아니다', () => {
  expect(isFlightArrival(arrival, [leg, arrival])).toBe(true);
  expect(isFlightArrival(at('청주국제공항'), [leg])).toBe(false);
  expect(isFlightArrival(leg, [leg])).toBe(false);
  expect(isFlightArrival({ ...arrival, kind: 'place' }, [leg])).toBe(false);
  expect(isFlightArrival({ ...arrival, bookingId: undefined }, [leg])).toBe(false);
});

it('같은 예약의 비행 일정이 없으면 보통 일정으로 둔다', () => {
  expect(isFlightArrival(arrival, [arrival])).toBe(false);
  expect(isFlightArrival(arrival, [{ ...leg, bookingId: 'other' }])).toBe(false);
});

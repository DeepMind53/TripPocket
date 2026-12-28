import type { Booking } from '@trippocket/shared';
import { shiftedEndDate } from '../features/bookings/bookingForm';
import { bookingDone } from './bookingDone';
import { checkinHoursLeft } from './checkinOpen';
import { flightArrivalDate } from './flightArrival';
import { flightLog } from './flightLog';
import { sunSideOf } from './sunSide';

/** 예약에는 시간대가 없다 — 공항 시간대로 계산하는지 (2026-12-28 점검) */
const flight = (from: string, dep: string, to: string, arr: string) =>
  ({
    id: 'b',
    tripId: 't',
    kind: 'flight',
    title: 'x',
    start: { date: dep.slice(0, 10), time: dep.slice(11), place: from },
    end: { date: arr.slice(0, 10), time: arr.slice(11), place: to },
  }) as Booking;
const back = flight('CDG', '2026-12-20 13:00', 'ICN', '2026-12-21 08:30');

it('파리 출발 귀국편의 체크인 창은 파리 시각으로', () => {
  // 파리 13:00 = 12:00Z
  expect(checkinHoursLeft(back, Date.UTC(2026, 11, 19, 17))).toBe(19);
  expect(checkinHoursLeft(back, Date.UTC(2026, 11, 20, 9))).toBe(3);
});

it('비행 시간: 인천 → 파리 13:00-18:30은 13시간 반', () => {
  const out = flight('ICN', '2026-12-10 13:00', 'CDG', '2026-12-10 18:30');
  expect(flightLog([out]).hours).toBe(14);
});

it('파리 낮 출발 귀국편은 가다가 해가 진다', () => {
  expect(sunSideOf(back)?.event).toBe('sunset');
});

it('귀국편은 한국 도착 시각이 지나야 지난 예약', () => {
  const at = (h: number) => bookingDone(back, 'Europe/Paris', new Date(Date.UTC(2026, 11, 20, h)));
  expect(at(23)).toBe(false);
  expect(bookingDone(back, 'Europe/Paris', new Date(Date.UTC(2026, 11, 21, 0)))).toBe(true);
});

it('편명으로 받은 시각의 도착 날짜', () => {
  const d = (from: string, a: string, to: string, z: string) =>
    flightArrivalDate('2026-12-10', { place: from, time: a }, { place: to, time: z });
  expect(d('ICN', '14:30', 'LAX', '08:30')).toBe('2026-12-10');
  expect(d('LAX', '23:30', 'ICN', '05:30')).toBe('2026-12-12');
  expect(d('ICN', '23:30', 'BKK', '03:30')).toBe('2026-12-11');
  expect(d('ICN', '09:00', 'NRT', '11:20')).toBe('2026-12-10');
  // 모르는 공항은 예전 규칙
  expect(d('ZZZ', '23:30', 'ICN', '05:30')).toBe('2026-12-11');
});

it('출발 날짜를 바꾸면 항공·렌터카의 도착·반납도 같은 일수만큼', () => {
  expect(shiftedEndDate('flight', '2026-12-25', '2026-12-24', '2026-12-26')).toBe('2026-12-27');
  expect(shiftedEndDate('car', '2027-01-02', '2026-12-30', '2026-12-28')).toBe('2026-12-31');
  // 도착일을 안 적었거나, 숙소이거나, 날짜를 치는 중이면 그대로
  expect(shiftedEndDate('flight', '', '2026-12-24', '2026-12-26')).toBe('');
  expect(shiftedEndDate('lodging', '2026-12-25', '2026-12-24', '2026-12-26')).toBe('2026-12-25');
  expect(shiftedEndDate('flight', '2026-12-25', '2026-12-24', '0002-12-26')).toBe('2026-12-25');
});

import type { Booking } from '@trippocket/shared';
import { describe, expect, it } from 'vitest';
import { checkinHoursLeft, checkinQuery, zonedEpoch } from './checkinOpen';
import { CONCEPT_PACKING } from './conceptPacking';
import { TRIP_CONCEPTS } from './tripCover';

const flight = (date: string, time?: string, timezone?: string) =>
  ({
    id: 'b',
    tripId: 't',
    kind: 'flight',
    title: '대한항공',
    start: { date, ...(time ? { time } : {}), ...(timezone ? { timezone } : {}) },
    details: { flightNo: 'KE703' },
  }) as unknown as Booking;

describe('온라인 체크인 열림', () => {
  it('시간대를 지켜 기준 시각으로', () => {
    expect(zonedEpoch('2026-12-20', '09:00', 'Asia/Seoul')).toBe(Date.UTC(2026, 11, 20, 0, 0));
    expect(zonedEpoch('2026-07-01', '12:00', 'Europe/Paris')).toBe(Date.UTC(2026, 6, 1, 10, 0));
  });
  it('출발 24시간 안이면 남은 시간, 밖이면 null', () => {
    const now = Date.UTC(2026, 11, 19, 3, 0); // 서울 12-19 12:00
    expect(checkinHoursLeft(flight('2026-12-20', '09:00'), now)).toBe(21);
    expect(checkinHoursLeft(flight('2026-12-21', '09:00'), now)).toBeNull();
    expect(checkinHoursLeft(flight('2026-12-19', '09:00'), now)).toBeNull();
    expect(
      checkinHoursLeft({ ...flight('2026-12-20', '09:00'), kind: 'train' } as Booking, now),
    ).toBeNull();
  });
  it('검색어는 편명 우선', () => {
    expect(checkinQuery(flight('2026-12-20'), '온라인 체크인')).toBe('KE703 온라인 체크인');
  });
});

describe('컨셉 맞춤 준비물', () => {
  it('8개 컨셉 모두 5개 이상, 한 컨셉 안에서 겹치지 않는다', () => {
    for (const c of TRIP_CONCEPTS) {
      const list = CONCEPT_PACKING[c.id];
      expect(list.length).toBeGreaterThanOrEqual(5);
      expect(new Set(list).size).toBe(list.length);
    }
  });
});

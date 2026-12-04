import { describe, expect, it } from 'vitest';
import type { Trip } from '../schema/entities';
import { toPublicTrip } from './share';

const trip: Trip = {
  id: '01900000-0000-7000-8000-000000000001',
  createdAt: '2026-11-01T00:00:00.000Z',
  updatedAt: '2026-11-01T00:00:00.000Z',
  title: '도쿄',
  destinations: [],
  startDate: '2026-12-01',
  endDate: '2026-12-03',
  timezone: 'Asia/Tokyo',
  cover: {},
  memo: '비밀 메모',
  dayNotes: [{ date: '2026-12-01', text: '내 기록' }],
};

describe('보기 전용 링크', () => {
  it('예전 여행의 하루 한 줄(내 기록)은 어떤 링크에도 싣지 않는다', () => {
    expect(toPublicTrip(trip, [], [], false).trip).not.toHaveProperty('dayNotes');
    expect(toPublicTrip(trip, [], [], false).trip).not.toHaveProperty('memo');
    const full = toPublicTrip(trip, [], [], true).trip;
    expect(full).not.toHaveProperty('dayNotes');
    expect(full).toHaveProperty('memo', '비밀 메모');
  });
});

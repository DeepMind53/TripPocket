import { describe, expect, it } from 'vitest';
import {
  addSnow,
  rainOf,
  seaLife,
  snowmanScale,
  waterRise,
  backdropDate,
  backdropLook,
  nearestTrip,
  seasonOf,
  skyOf,
  snowmanStage,
} from './weatherBackdrop';

const trip = (id: string, startDate: string, endDate: string, extra = {}) => ({
  id,
  startDate,
  endDate,
  undated: false,
  deletedAt: undefined,
  ...extra,
});

describe('날씨 배경', () => {
  it('가장 가까운 여행: 여행 중 > 곧 떠날 여행, 지난·날짜 미정 여행은 빼고', () => {
    const trips = [
      trip('past', '2026-12-01', '2026-12-05'),
      trip('later', '2027-01-10', '2027-01-12'),
      trip('soon', '2026-12-20', '2026-12-22'),
      trip('undated', '2026-12-14', '2026-12-15', { undated: true }),
    ];
    expect(nearestTrip(trips, '2026-12-13')?.id).toBe('soon');
    expect(nearestTrip([...trips, trip('now', '2026-12-12', '2026-12-14')], '2026-12-13')?.id).toBe(
      'now',
    );
    expect(nearestTrip([trips[0]!], '2026-12-13')).toBeUndefined();
  });

  it('날짜: 여행 중이면 오늘, 떠나기 전이면 첫날, 예보 밖이면 없음', () => {
    expect(backdropDate(trip('a', '2026-12-12', '2026-12-14'), '2026-12-13')).toBe('2026-12-13');
    expect(backdropDate(trip('a', '2026-12-20', '2026-12-22'), '2026-12-13')).toBe('2026-12-20');
    expect(backdropDate(trip('a', '2026-12-28', '2026-12-30'), '2026-12-13')).toBe('2026-12-28');
    expect(backdropDate(trip('a', '2026-12-29', '2026-12-30'), '2026-12-13')).toBeNull();
    expect(backdropDate(trip('a', '2026-12-01', '2026-12-02'), '2026-12-13')).toBeNull();
  });

  it('하늘·자외선·미세먼지', () => {
    expect([0, 2, 3, 45, 53, 61, 67, 73, 95].map(skyOf)).toEqual([
      'clear',
      'partly',
      'cloud',
      'fog',
      'drizzle',
      'rain',
      'sleet',
      'snow',
      'storm',
    ]);
    expect(
      backdropLook(
        { code: 0, min: 20, max: 30, uvMax: 9, windMax: 35 },
        { pm25: 50 },
        '2027-07-01',
        37,
      ),
    ).toEqual({ sky: 'clear', uv: true, dust: true, wind: true, season: 'summer', rain: 'none' });
    expect(backdropLook({ code: 71, min: -5, max: 0 }, undefined, '2027-01-10', 43)).toEqual({
      sky: 'snow',
      uv: false,
      dust: false,
      wind: false,
      season: 'winter',
      rain: 'none',
    });
    expect(backdropLook(undefined, { pm25: 80 })).toBeNull();
  });

  it('계절(남반구는 반대)·눈사람 단계·쌓이는 눈', () => {
    expect(seasonOf('2027-04-01', 37)).toBe('spring');
    expect(seasonOf('2027-10-01', 37)).toBe('autumn');
    expect(seasonOf('2027-01-01', -33)).toBe('summer');
    expect([0, 39, 40, 61, 95, 200].map(snowmanStage)).toEqual([0, 0, 1, 2, 4, 5]);
    const pile = new Float32Array(10);
    addSnow(pile, 55, 100, 2, 3);
    expect([...pile].slice(4, 7)).toEqual([1, 2, 1]);
    for (let i = 0; i < 10; i++) addSnow(pile, 55, 100, 2, 3);
    expect(pile[5]).toBe(3);
  });

  it('비 세기·차오르는 물·바다 생물·눈사람 크기', () => {
    expect([53, 61, 63, 65, 80, 82, 95, 0].map(rainOf)).toEqual([
      'light',
      'light',
      'normal',
      'heavy',
      'light',
      'heavy',
      'heavy',
      'none',
    ]);
    // 이슬비·잠깐 오는 비는 물이 차지 않는다, 폭우는 더 빨리
    expect(waterRise('light')).toBe(0);
    expect(waterRise('heavy')).toBeGreaterThan(waterRise('normal'));
    expect(seaLife(20)).toEqual({ bubbles: false, fish: 0, shark: false });
    expect(seaLife(80)).toEqual({ bubbles: true, fish: 2, shark: false });
    expect(seaLife(220)).toEqual({ bubbles: true, fish: 5, shark: true });
    expect(snowmanScale(0)).toBe(0.55);
    expect(snowmanScale(10_000)).toBeCloseTo(1.15);
  });
});

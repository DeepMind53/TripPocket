import type { DestinationAlert } from '@trippocket/shared';
import { describe, expect, it } from 'vitest';
import { dailyAir } from './air';
import { dayFlags, hourFlags, typhoonDates } from './weatherFlags';

describe('날씨 특이사항', () => {
  it('일별: 위험(태풍·강풍·폭염)이 먼저, 조심(미세먼지·자외선)이 뒤', () => {
    const f = dayFlags({ max: 34, windMax: 54, air: { pm25: 80, uv: 9 } }, true);
    expect(f.map((x) => x.key)).toEqual(['typhoon', 'wind', 'heat', 'pm25VeryBad', 'uvVeryHigh']);
    expect(f.find((x) => x.key === 'wind')?.v).toBe(15);
    expect(f.find((x) => x.key === 'heat')?.tone).toBe('danger');
    expect(f.find((x) => x.key === 'pm25VeryBad')?.tone).toBe('warn');
  });

  it('일별: 기준 아래면 없음, 자외선은 대기질이 없으면 날씨 예보 값', () => {
    expect(dayFlags({ max: 32, windMax: 49, air: { pm25: 35, uv: 7 } })).toEqual([]);
    expect(dayFlags({ max: 20, uvMax: 11 }).map((x) => x.key)).toEqual(['uvExtreme']);
  });

  it('시간대별: 그 시각 풍속·미세먼지만 본다', () => {
    const air = dailyAir(['2026-12-25T09:00', '2026-12-25T10:00'], [20, 50], [1, 2])['2026-12-25'];
    const w = { max: 10, hours: { code: [], temp: [], wind: [] as number[] }, air };
    w.hours.wind[9] = 60;
    expect(hourFlags(w, 9).map((x) => x.key)).toEqual(['wind']);
    expect(hourFlags(w, 10).map((x) => x.key)).toEqual(['pm25Bad']);
    expect(hourFlags(w, 11)).toEqual([]);
  });

  it('태풍 영향 날: GDACS 열대저기압 기간, 끝을 모르면 사흘, 이름에 태풍이 든 기상청 특보', () => {
    const base = { country: 'JP', title: 't', source: 'gdacs', url: 'https://x' } as const;
    const dates = ['2026-12-24', '2026-12-25', '2026-12-26', '2026-12-27', '2026-12-28'];
    const a = (o: Partial<DestinationAlert>): DestinationAlert => ({
      ...base,
      id: Math.random().toString(),
      kind: 'cyclone',
      level: 'orange',
      ...o,
    });
    expect([
      ...typhoonDates(
        [a({ from: '2026-12-25T00:00:00Z', until: '2026-12-26T03:00:00Z' })],
        'Asia/Tokyo',
        '2026-12-24',
        dates,
      ),
    ]).toEqual(['2026-12-25', '2026-12-26']);
    expect([...typhoonDates([a({})], 'Asia/Tokyo', '2026-12-26', dates)]).toEqual([
      '2026-12-26',
      '2026-12-27',
      '2026-12-28',
    ]);
    expect(typhoonDates([a({ level: 'info' })], 'Asia/Tokyo', '2026-12-24', dates).size).toBe(0);
    expect(
      typhoonDates(
        [
          a({
            kind: 'weather',
            source: 'kma',
            names: ['태풍주의보'],
            until: '2026-12-24T12:00:00Z',
          }),
        ],
        'Asia/Seoul',
        '2026-12-24',
        dates,
      ).has('2026-12-24'),
    ).toBe(true);
  });
});

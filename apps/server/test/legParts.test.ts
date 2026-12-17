import { legParts } from '../src/services/routes';

const step = (mode: string, m: number, s: number, type?: string) => ({
  travelMode: mode,
  distanceMeters: m,
  staticDuration: `${s}s`,
  ...(type ? { transitDetails: { stopCount: 3, transitLine: { vehicle: { type } } } } : {}),
});

describe('대중교통 조합 길 → 수단별 몫 (2026-12-12)', () => {
  it('걷기·버스·지하철을 따로 더하고, 기다린 시간은 가장 오래 탄 수단에', () => {
    const parts = legParts(
      [
        step('WALK', 300, 240),
        step('TRANSIT', 3000, 600, 'BUS'),
        step('WALK', 100, 120),
        step('TRANSIT', 10000, 1500, 'SUBWAY'),
        step('WALK', 200, 180),
      ],
      52,
      ['bus', 'subway'],
    );
    expect(parts).toEqual([
      { mode: 'walk', km: 0.6, min: 9 },
      { mode: 'bus', km: 3, min: 10 },
      { mode: 'subway', km: 10, min: 33 },
    ]);
  });

  it('버스+지하철을 골라도 지하철만 탔으면 지하철만, 모르는 탈것은 고른 첫 수단', () => {
    expect(
      legParts([step('TRANSIT', 8000, 1200, 'METRO_RAIL')], 20, ['bus', 'subway']).map(
        (p) => p.mode,
      ),
    ).toEqual(['subway']);
    expect(legParts([step('TRANSIT', 5000, 900, 'FERRY')], 15, ['bus'])[0]?.mode).toBe('bus');
    expect(legParts([], 10, ['bus'])).toEqual([]);
  });
});

it('트램을 골랐으면 TRAM 단계는 트램으로, 아니면 지하철로 (2026-12-17)', () => {
  const steps = [
    {
      travelMode: 'TRANSIT',
      distanceMeters: 2000,
      staticDuration: '600s',
      transitDetails: { transitLine: { vehicle: { type: 'TRAM' } } },
    },
  ];
  expect(legParts(steps, 10, ['tram']).map((p) => p.mode)).toEqual(['tram']);
  expect(legParts(steps, 10, ['subway']).map((p) => p.mode)).toEqual(['subway']);
});

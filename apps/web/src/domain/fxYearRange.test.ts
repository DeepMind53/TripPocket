import { fxYearRange, parseFxSeries, type FxYearPoint } from './fxYearRange';

it('Frankfurter 응답: 원화 1원당 외화 → 표시 단위당 원화, 날짜순, 이상한 값은 뺀다', () => {
  const body = {
    rates: {
      '2026-01-03': { JPY: 0.1 },
      '2026-01-02': { JPY: 0.125 },
      '2026-01-04': { JPY: 0 },
      bad: { JPY: 0.1 },
      '2026-01-05': { USD: 0.0007 },
    },
  };
  expect(parseFxSeries(body, 'JPY', 100)).toEqual([
    { date: '2026-01-02', rate: 800 },
    { date: '2026-01-03', rate: 1000 },
  ]);
  expect(parseFxSeries(null, 'JPY', 100)).toEqual([]);
  expect(parseFxSeries({ rates: 3 }, 'JPY', 1)).toEqual([]);
});

const series = (values: number[], now: number): FxYearPoint[] =>
  [...values, now].map((rate, i) => ({ date: `d${String(i).padStart(3, '0')}`, rate }));

it('1년 중 자리: 낮은 편은 하위 %, 높은 편은 상위 %', () => {
  const base = Array.from({ length: 99 }, (_, i) => 1000 + i); // 1000~1098
  const low = fxYearRange(series(base, 1010))!;
  expect(low).toMatchObject({ level: 'low', pct: 12, min: 1000, max: 1098 });
  expect(low.pos).toBeCloseTo(10 / 98);
  expect(fxYearRange(series(base, 1095))).toMatchObject({ level: 'high', pct: 5 });
  expect(fxYearRange(series(base, 1049))).toMatchObject({ level: 'mid', pct: 51 });
  // 1년 중 가장 낮으면 하위 1%
  expect(fxYearRange(series(base, 990))).toMatchObject({ level: 'low', pct: 1, pos: 0 });
});

it('30일치 미만이거나 값이 모두 같으면 없음', () => {
  expect(fxYearRange(series([1, 2, 3], 2))).toBeNull();
  expect(fxYearRange(series(Array(40).fill(5), 5))).toBeNull();
});

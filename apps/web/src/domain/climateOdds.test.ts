import { climateRanges, shiftYear, summarizeClimate, type ClimateDay } from './climateOdds';

it('해 옮기기: 2월 29일은 2월 28일', () => {
  expect(shiftYear('2028-02-29', -1)).toBe('2027-02-28');
  expect(shiftYear('2027-05-03', -10)).toBe('2017-05-03');
});

it('지난 10년 범위: 앞뒤 3일, 가까운 해부터, 31일 넘으면 자름', () => {
  const r = climateRanges('2027-05-10', '2027-05-12');
  expect(r).toHaveLength(10);
  expect(r[0]).toEqual({ start: '2026-05-07', end: '2026-05-15' });
  expect(r[9]).toEqual({ start: '2017-05-07', end: '2017-05-15' });
  // 해를 넘는 여행
  expect(climateRanges('2027-12-30', '2028-01-02')[0]).toEqual({
    start: '2026-12-27',
    end: '2027-01-05',
  });
  const long = climateRanges('2027-07-01', '2027-08-30')[0]!;
  expect(long).toEqual({ start: '2026-06-28', end: '2026-07-28' });
});

const day = (date: string, rain: number, max: number, min: number): ClimateDay => ({
  date,
  rain,
  max,
  min,
});

it('요약: 1mm 이상이 비 온 날, 기온은 중앙값', () => {
  const days: ClimateDay[] = [];
  for (let y = 2017; y <= 2026; y++) {
    days.push(day(`${y}-05-10`, y < 2020 ? 5 : 0.4, 20 + (y % 3), 12));
    days.push(day(`${y}-05-11`, 0, 24, 15));
  }
  const s = summarizeClimate(days)!;
  expect(s).toMatchObject({ years: 10, days: 20, rainyDays: 3, rainPct: 15 });
  expect(s.high).toBe(23);
  expect(s.low).toBe(14);
});

it('요약: 3년치 미만이거나 날이 너무 적으면 null, 숫자 아닌 값은 뺀다', () => {
  expect(summarizeClimate([])).toBeNull();
  const two = Array.from({ length: 20 }, (_, i) => day(`${2025 + (i % 2)}-05-10`, 0, 20, 10));
  expect(summarizeClimate(two)).toBeNull();
  const ok = Array.from({ length: 12 }, (_, i) =>
    day(`${2020 + (i % 4)}-05-10`, i === 0 ? NaN : 2, 20, 10),
  );
  expect(summarizeClimate(ok)).toMatchObject({ days: 11, rainPct: 100 });
});

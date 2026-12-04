import { rainAt } from './rainHours';

const day = (pop: number[], code: number[] = []) => ({
  code: 0,
  min: 10,
  max: 20,
  hours: { code, temp: [], pop },
});

it('일정 시각에 비가 오면 그 시간과 확률, 실내·시각 없음·확률 없는 예보는 빼기 (docs/35 B18)', () => {
  const pop = Array.from({ length: 24 }, (_, h) => (h === 14 ? 70 : 10));
  expect(rainAt(day(pop), { kind: 'place', startTime: '13:00', endTime: '15:30' })).toEqual({
    h: 14,
    p: 70,
  });
  expect(rainAt(day(pop), { kind: 'place', startTime: '10:00' })).toBeNull();
  expect(rainAt(day(pop), { kind: 'food', startTime: '14:00' })).toBeNull();
  expect(rainAt(day(pop), { kind: 'place' })).toBeNull();
  expect(
    rainAt(
      { code: 0, min: 1, max: 2, hours: { code: [], temp: [] } },
      { kind: 'place', startTime: '14:00' },
    ),
  ).toBeNull();
  // 확률이 낮아도 비 예보 코드면
  const code = Array.from({ length: 24 }, (_, h) => (h === 9 ? 63 : 0));
  expect(rainAt(day(Array(24).fill(20), code), { kind: 'activity', startTime: '09:00' })).toEqual({
    h: 9,
    p: 20,
  });
});

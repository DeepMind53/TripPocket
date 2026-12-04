import { IDLE_MS, isResting, MAX_MS, periodicDelay } from './syncSchedule';

it('실패할수록 간격을 늘리고 10분에서 멈춘다 (docs/35 A4)', () => {
  expect([0, 1, 2, 3, 4, 5, 6, 50].map(periodicDelay)).toEqual([
    30_000,
    60_000,
    120_000,
    240_000,
    480_000,
    MAX_MS,
    MAX_MS,
    MAX_MS,
  ]);
});

it('화면이 가려졌거나 3분 동안 만지지 않으면 쉰다', () => {
  expect(isResting(true, 0, IDLE_MS)).toBe(false);
  expect(isResting(true, 0, IDLE_MS + 1)).toBe(true);
  expect(isResting(false, 0, 1)).toBe(true);
});

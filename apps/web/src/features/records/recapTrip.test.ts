import { recapTrip, closeRecap } from './recapTrip';

const trip = (id: string, endDate: string) =>
  ({ id, endDate, timezone: 'Asia/Seoul' }) as Parameters<typeof recapTrip>[0][number];

beforeEach(() => localStorage.clear());

it('귀국 다음 날부터 3일만, 닫으면 다시 안 보인다 (docs/35 B13)', () => {
  const now = new Date('2026-12-05T03:00:00Z'); // 한국 12-05
  expect(recapTrip([trip('a', '2026-12-05')], now)).toBeUndefined();
  expect(recapTrip([trip('a', '2026-12-04')], now)?.id).toBe('a');
  expect(recapTrip([trip('a', '2026-12-02')], now)?.id).toBe('a');
  expect(recapTrip([trip('a', '2026-12-01')], now)).toBeUndefined();
  closeRecap('a');
  expect(recapTrip([trip('a', '2026-12-04')], now)).toBeUndefined();
});

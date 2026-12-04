import { seoulDayStartIso, seoulToday } from '../src/repositories/userDailyRepo';

it('하루 한도 기준은 한국 자정 (docs/35 A6)', () => {
  // UTC 12-03 15:30 = 한국 12-04 00:30 → 이미 다음 날
  const t = new Date('2026-12-03T15:30:00Z');
  expect(seoulToday(t)).toBe('2026-12-04');
  expect(seoulDayStartIso(t)).toBe('2026-12-03T15:00:00.000Z');
  // UTC 12-04 14:59 = 한국 12-04 23:59 → 같은 날
  expect(seoulToday(new Date('2026-12-04T14:59:00Z'))).toBe('2026-12-04');
});

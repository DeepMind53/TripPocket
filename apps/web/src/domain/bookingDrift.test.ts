import { bookingDrift } from './bookingDrift';

const booking = (date: string, time?: string, kind: 'tour' | 'lodging' = 'tour') => ({
  kind,
  start: { date, ...(time ? { time } : {}) },
});

it('연결한 예약과 날짜·시각이 다르면 알리고, 그대로 두기로 한 시각이면 조용히 (docs/35 B5)', () => {
  const item = { date: '2026-12-04', startTime: '10:00' };
  expect(bookingDrift(item, booking('2026-12-04', '10:00'))).toBeNull();
  expect(bookingDrift(item, booking('2026-12-04', '14:00'))).toEqual({
    date: '2026-12-04',
    time: '14:00',
    dateDiffers: false,
    sig: '2026-12-04 14:00',
  });
  expect(bookingDrift(item, booking('2026-12-05'))?.dateDiffers).toBe(true);
  // 예약에 시각이 없으면 날짜만 본다
  expect(bookingDrift(item, booking('2026-12-04'))).toBeNull();
  expect(
    bookingDrift({ ...item, bookingDriftOk: '2026-12-04 14:00' }, booking('2026-12-04', '14:00')),
  ).toBeNull();
  expect(bookingDrift(item, booking('2026-12-05', '15:00', 'lodging'))).toBeNull();
  expect(bookingDrift({ date: null }, booking('2026-12-05'))).toBeNull();
});

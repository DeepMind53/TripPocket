import { expect, it } from 'vitest';
import { shareExpired, shareExpiresOn, shareLastDay } from './expiry';

it('링크 기한: 여행 끝 다음 날까지·7일·30일·없음 (docs/35 B11)', () => {
  expect(shareLastDay('trip', null, '2026-12-10')).toBe('2026-12-11');
  expect(shareExpiresOn('d7', '2026-12-04')).toBe('2026-12-11');
  expect(shareLastDay('d7', '2026-12-11', '2026-12-10')).toBe('2026-12-11');
  expect(shareExpiresOn('trip', '2026-12-04')).toBeNull();
  expect(shareLastDay('none', null, '2026-12-10')).toBeNull();
  expect(shareExpired('2026-12-11', '2026-12-11')).toBe(false);
  expect(shareExpired('2026-12-11', '2026-12-12')).toBe(true);
  expect(shareExpired(null, '2099-01-01')).toBe(false);
});

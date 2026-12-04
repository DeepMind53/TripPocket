import { expect, it } from 'vitest';
import { countryName } from './countryName';
import { isoLocalDate } from './isoDate';

it('서버 ISO 시각(UTC)은 이 기기 날짜로 — 한국 오전 9시 전 기록이 하루 전으로 보이지 않게', () => {
  // 시험 환경 시간대와 상관없이: 기기 시간대로 다시 센 날짜와 같아야 한다
  const iso = '2026-11-03T23:30:00.000Z';
  const d = new Date(iso);
  const local = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  expect(isoLocalDate(iso)).toBe(local);
});

it('날짜만 있는 값·읽을 수 없는 값은 앞 10글자 그대로', () => {
  expect(isoLocalDate('2026-11-03')).toBe('2026-11-03');
  expect(isoLocalDate('2026-11-03 garbage')).toBe('2026-11-03');
});

it('나라 이름: 한국어 이름, 모르는 코드는 그대로', () => {
  expect(countryName('JP')).toBe('일본');
  expect(countryName('not-a-code')).toBe('not-a-code');
});

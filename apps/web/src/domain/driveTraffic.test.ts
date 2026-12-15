import { describe, expect, it } from 'vitest';
import { congestionFactor, departEpoch, withCongestion } from './driveTraffic';

describe('차 이동 막힘 보정 (2026-12-15)', () => {
  it('평일 출퇴근은 크게, 밤·주말 밤은 그대로, 모르면 1.2', () => {
    // 2026-12-24 목요일 · 12-26 토요일
    expect(congestionFactor('2026-12-24', '08:30')).toBe(1.5);
    expect(congestionFactor('2026-12-24', '18:00')).toBe(1.6);
    expect(congestionFactor('2026-12-24', '13:00')).toBe(1.25);
    expect(congestionFactor('2026-12-24', '23:00')).toBe(1);
    expect(congestionFactor('2026-12-26', '14:00')).toBe(1.3);
    expect(congestionFactor('2026-12-26', '08:00')).toBe(1);
    expect(congestionFactor('2026-12-24', undefined)).toBe(1.2);
    expect(withCongestion(22, 1.6)).toBe(35);
  });
  it('여행지 시각 → UTC', () => {
    expect(new Date(departEpoch('2026-12-24', '20:41', 'Asia/Seoul')!).toISOString()).toBe(
      '2026-12-24T11:41:00.000Z',
    );
    expect(new Date(departEpoch('2026-07-01', '09:00', 'Europe/Paris')!).toISOString()).toBe(
      '2026-07-01T07:00:00.000Z',
    );
    expect(departEpoch('2026-12-24', undefined, 'Asia/Seoul')).toBeUndefined();
  });
});

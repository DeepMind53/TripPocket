import { describe, expect, it } from 'vitest';
import { todayIn } from './localDate';

describe('todayIn (2026-12-16 F13)', () => {
  const now = new Date('2026-12-31T20:00:00Z');
  it('시간대의 날짜', () => {
    expect(todayIn('Asia/Seoul', now)).toBe('2027-01-01');
    expect(todayIn('America/New_York', now)).toBe('2026-12-31');
  });
  it('모르는 시간대여도 던지지 않고 날짜를 준다', () => {
    expect(todayIn('Bad/Zone', now)).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});

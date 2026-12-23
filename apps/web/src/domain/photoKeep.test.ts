import { daysLeft, keepReminder, keepStage } from './photoKeep';

describe('공유 사진 받기 안내 시점', () => {
  const end = '2026-10-27';
  const until = '2026-11-26';
  it('여행 중엔 없고, 끝난 다음 날부터 단계가 나뉜다', () => {
    expect(keepStage('2026-10-27', end, until)).toBeNull();
    expect(keepStage('2026-10-28', end, until)).toBe('ended');
    expect(keepStage('2026-11-18', end, until)).toBe('ended');
    expect(keepStage('2026-11-19', end, until)).toBe('week');
    expect(keepStage('2026-11-25', end, until)).toBe('day');
    expect(keepStage('2026-11-26', end, until)).toBe('day');
    expect(keepStage('2026-11-27', end, until)).toBeNull();
  });
  it('받았으면 안 띄우고, 단계마다 한 번만', () => {
    expect(keepReminder('ended', [], false)).toBe('ended');
    expect(keepReminder('ended', ['ended'], false)).toBeNull();
    expect(keepReminder('week', ['ended'], false)).toBe('week');
    expect(keepReminder('day', [], true)).toBeNull();
    expect(keepReminder(null, [], false)).toBeNull();
  });
  it('남은 날', () => {
    expect(daysLeft('2026-11-19', until)).toBe(7);
    expect(daysLeft('2026-11-26', until)).toBe(0);
  });
});

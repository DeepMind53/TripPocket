import { describe, expect, it } from 'vitest';
import { fxTrendSummary, quietestDay, sparkPoints } from './labTrend';

describe('환율 2주 흐름', () => {
  it('표시 단위로 바꾸고 어제·최고·최저 대비', () => {
    const s = fxTrendSummary(
      [
        { date: '2026-12-01', rate: 9.1 },
        { date: '2026-12-02', rate: 9.3 },
        { date: '2026-12-03', rate: 9.2 },
      ],
      100,
    )!;
    expect(s.values).toEqual([910, 930, 920]);
    expect([s.min, s.max, s.dayChange, s.dayPct]).toEqual([910, 930, -10, 1.1]);
    expect([s.fromMax, s.fromMaxPct, s.fromMin, s.fromMinPct]).toEqual([-10, 1.1, 10, 1.1]);
  });
  it('하루뿐이면 없음, 14일까지만', () => {
    expect(fxTrendSummary([{ date: '2026-12-01', rate: 1 }], 1)).toBeNull();
    const many = Array.from({ length: 20 }, (_, i) => ({ date: `d${i}`, rate: 1 + i }));
    expect(fxTrendSummary(many, 1)!.values).toHaveLength(14);
  });
  it('꺾은선 점: 칸 안에, 같은 값이면 가운데', () => {
    expect(sparkPoints([1, 2], 100, 20)).toBe('2,18 98,2');
    expect(sparkPoints([5, 5], 100, 20)).toBe('2,10 98,10');
  });
});

describe('더 한산한 날', () => {
  const rates: Record<string, number> = {
    '2026-12-17': 80,
    '2026-12-18': 40,
    '2026-12-19': 70,
    '2026-12-25': 10,
  };
  const on = (d: string) => rates[d] ?? null;
  const dates = Object.keys(rates);
  it('여행 기간 안, 이날 빼고 가장 낮은 날 (15 이상 차이일 때만)', () => {
    expect(quietestDay(on, dates, '2026-12-17', '2026-12-19', '2026-12-17', 80)).toEqual({
      date: '2026-12-18',
      rate: 40,
    });
    expect(quietestDay(on, dates, '2026-12-17', '2026-12-19', '2026-12-18', 40)).toBeNull();
    expect(quietestDay(on, dates, '2026-12-17', '2026-12-17', '2026-12-17', 80)).toBeNull();
  });
});

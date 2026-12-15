import { jetLagPlan } from './jetLagPlan';

describe('시차 적응 (jetLagPlan)', () => {
  it('동쪽(빠름 4시간 이상) → 출발 3일 전부터 하루 1시간씩 일찍', () => {
    expect(jetLagPlan(5, '2099-03-10')).toEqual({
      dir: 'earlier',
      days: [
        { date: '2099-03-07', h: 1 },
        { date: '2099-03-08', h: 2 },
        { date: '2099-03-09', h: 3 },
      ],
    });
  });

  it('서쪽(느림) → 늦게, 월을 넘겨도 날짜가 맞다', () => {
    const p = jetLagPlan(-8, '2099-03-01');
    expect(p?.dir).toBe('later');
    expect(p?.days.map((d) => d.date)).toEqual(['2099-02-26', '2099-02-27', '2099-02-28']);
  });

  it('4시간 미만이면 없다', () => {
    expect(jetLagPlan(3.5, '2099-03-10')).toBeNull();
    expect(jetLagPlan(-2, '2099-03-10')).toBeNull();
    expect(jetLagPlan(0, '2099-03-10')).toBeNull();
    expect(jetLagPlan(4, '2099-03-10')?.dir).toBe('earlier');
  });
});

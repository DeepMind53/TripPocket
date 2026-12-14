import {
  airportCode,
  bagTotal,
  formatWeight,
  fxTargetHit,
  heatLevel,
  hkSignal,
  parseWeight,
  pollenDays,
} from './labWorld';

describe('실험실 계산 (2026-12-14)', () => {
  it('더위 지수 단계: 21·25·28·31', () => {
    expect([20.9, 21, 25, 28, 31].map(heatLevel)).toEqual([
      'safe',
      'care',
      'warn',
      'severe',
      'danger',
    ]);
  });

  it('꽃가루: 날마다 종류별 최고값 → 보통 이상만, 높은 것 먼저', () => {
    const days = pollenDays(['2026-04-12T00:00', '2026-04-12T12:00', '2026-04-13T00:00', 'x'], {
      birch_pollen: [10, 120, 1, 999],
      grass_pollen: [6, 2, 0, null],
      ragweed_pollen: [],
    });
    expect(days).toEqual([
      {
        date: '2026-04-12',
        top: [
          { type: 'birch_pollen', level: 'high' },
          { type: 'grass_pollen', level: 'mid' },
        ],
      },
      { date: '2026-04-13', top: [] },
    ]);
  });

  it('홍콩 신호: 8호 이상 > 흑색 > 3호 > 적색, 다른 나라 경보는 무시', () => {
    expect(hkSignal(['hko-TC3', 'hko-TC8NE'])).toBe('tc8');
    expect(hkSignal(['hko-WRAINB', 'hko-TC3'])).toBe('black');
    expect(hkSignal(['hko-WRAINR', 'hko-TC3'])).toBe('tc3');
    expect(hkSignal(['hko-WRAINR'])).toBe('red');
    expect(hkSignal(['hko-TC1', 'jma-TC8'])).toBeNull();
  });

  it('짐 무게: 단위 없으면 kg, 합계·표시', () => {
    expect(parseWeight('1.2')).toBe(1200);
    expect(parseWeight('800g')).toBe(800);
    expect(parseWeight('1,5kg')).toBe(1500);
    expect(parseWeight('많이')).toBeUndefined();
    expect(parseWeight('99')).toBeUndefined();
    expect(bagTotal([1200, undefined, 350])).toBe(1550);
    expect([formatWeight(1550), formatWeight(350)]).toEqual(['1.6kg', '350g']);
  });

  it('환율 목표: 이하·이상', () => {
    expect(fxTargetHit({ currency: 'JPY', rate: 900, below: true }, 899.5)).toBe(true);
    expect(fxTargetHit({ currency: 'JPY', rate: 900, below: true }, 901)).toBe(false);
    expect(fxTargetHit({ currency: 'USD', rate: 1300, below: false }, 1301)).toBe(true);
  });

  it('공항 코드: 앞 세 글자', () => {
    expect(airportCode('SFO 샌프란시스코')).toBe('SFO');
    expect(airportCode('서울')).toBeUndefined();
  });
});

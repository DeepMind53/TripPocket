import { airportCode, fxTargetHit } from './labWorld';

describe('실험실 계산 (2026-12-14)', () => {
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

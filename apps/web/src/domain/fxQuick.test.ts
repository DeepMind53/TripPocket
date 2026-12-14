import { describe, expect, it } from 'vitest';
import { addAmount, quickSteps } from './fxQuick';

describe('환율 [+금액] 버튼', () => {
  it('통화 가치에 맞춰 10배씩 4개', () => {
    expect(quickSteps(40.09)).toEqual([10, 100, 1000, 10000]);
    expect(quickSteps(1400)).toEqual([1, 10, 100, 1000]);
    expect(quickSteps(9.3)).toEqual([100, 1000, 10000, 100000]);
    expect(quickSteps(1)).toEqual([1000, 10000, 100000, 1000000]);
    expect(quickSteps(0.055)).toEqual([10000, 100000, 1000000, 10000000]);
    expect(quickSteps(undefined)).toEqual([1000, 10000, 100000, 1000000]);
  });
  it('누를 때마다 더한다, 소수는 자리 수까지', () => {
    expect(addAmount('', 10, 0)).toBe('10');
    expect(addAmount('25', 100, 0)).toBe('125');
    expect(addAmount('1.5', 1, 2)).toBe('2.5');
    expect(addAmount('999999999999', 1000, 0)).toBe('999999999999');
  });
});

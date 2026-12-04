import { describe, expect, it } from 'vitest';
import { AIRLINE_PROGRAMS, airlineProgramFor } from './airlineTiers';

describe('항공사 회원 프로그램 찾기', () => {
  it('모든 항공사가 자기 코드·이름으로 자기 프로그램을 찾는다', () => {
    for (const p of AIRLINE_PROGRAMS) {
      expect(airlineProgramFor(p.code)?.code).toBe(p.code);
      expect(airlineProgramFor(p.name)?.code).toBe(p.code);
    }
  });

  it('다른 항공사 별칭에 걸리지 않는다', () => {
    expect(airlineProgramFor('ANA')?.code).toBe('NH'); // koreanair에 "ana"가 들어 있다
    expect(airlineProgramFor('Asiana Airlines')?.code).toBe('OZ');
    expect(airlineProgramFor('에어아시아X')?.code).toBe('D7');
  });
});

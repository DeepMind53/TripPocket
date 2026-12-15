import { isOutsideHours } from '@trippocket/shared';
import { osmClosedOn, osmPeriods, parseOsmHours } from './osmHours';

describe('OSM 영업시간 읽기', () => {
  it('요일 범위·쉬는 날·여러 시간대', () => {
    const w = parseOsmHours('Mo-Fr 11:00-14:00,17:00-22:00; Sa 10:00-22:00; Tu off')!;
    expect(w[1]).toEqual([
      { open: '11:00', close: '14:00' },
      { open: '17:00', close: '22:00' },
    ]);
    expect(w[2]).toEqual([]);
    expect(w[6]).toEqual([{ open: '10:00', close: '22:00' }]);
    expect(w[0]).toBeNull();
  });

  it('24/7, 요일 없는 시간, 주말을 넘는 범위, 공휴일은 건너뜀', () => {
    expect(parseOsmHours('24/7')!.every((d) => d?.[0]?.close === '24:00')).toBe(true);
    expect(parseOsmHours('09:00-18:00')!.every((d) => d?.[0]?.open === '09:00')).toBe(true);
    const w = parseOsmHours('Fr-Mo 10:00-20:00; PH off')!;
    expect([0, 1, 5, 6].every((d) => w[d]?.length === 1)).toBe(true);
    expect(w[3]).toBeNull();
  });

  it('자정을 넘는 영업: 26:00 → 다음 날 02:00, 경고 계산과 맞물린다', () => {
    const w = parseOsmHours('Mo-Sa 18:00-26:00')!;
    expect(w[5]).toEqual([{ open: '18:00', close: '02:00' }]);
    const periods = osmPeriods(w);
    expect(isOutsideHours(periods, 6, '01:30')).toBe(false); // 금요일 밤에 열어 토요일 새벽
    expect(isOutsideHours(periods, 1, '12:00')).toBe(true);
  });

  it('못 읽는 규칙(달·날짜·해 뜨는 시각)이 있으면 null', () => {
    expect(parseOsmHours('Apr-Oct Mo-Su 09:00-17:00')).toBeNull();
    expect(parseOsmHours('sunrise-sunset')).toBeNull();
    expect(parseOsmHours('')).toBeNull();
    expect(parseOsmHours('PH off')).toBeNull();
  });
});

describe('쉬는 날 확인 (osmClosedOn)', () => {
  it('적힌 쉬는 요일, 적히지 않은 요일은 쉬는 날일 수 있다', () => {
    expect(osmClosedOn('Tu-Su 09:00-17:00; Mo off', 1, false)).toBe('weekday');
    expect(osmClosedOn('Tu-Su 09:00-17:00', 1, false)).toBe('weekday');
    expect(osmClosedOn('Tu-Su 09:00-17:00', 3, false)).toBeNull();
    expect(osmClosedOn('24/7', 0, true)).toBeNull();
  });

  it('공휴일은 PH off이고 그날이 공휴일일 때만', () => {
    expect(osmClosedOn('Mo-Su 10:00-18:00; PH off', 2, true)).toBe('holiday');
    expect(osmClosedOn('Mo-Su 10:00-18:00; PH off', 2, false)).toBeNull();
    expect(osmClosedOn('Mo-Su 10:00-18:00', 2, true)).toBeNull();
    expect(osmClosedOn('Mo-Su 10:00-18:00; PH 10:00-15:00', 2, true)).toBeNull();
  });

  it('못 읽는 규칙은 확신하지 않는다', () => {
    expect(osmClosedOn('Jan-Mar Mo-Fr 09:00-17:00', 0, false)).toBeNull();
    expect(osmClosedOn('', 0, false)).toBeNull();
  });
});

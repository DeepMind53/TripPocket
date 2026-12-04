import { passportCheck } from './passportCheck';

const trip = (cc: string[]) => ({
  destinations: cc.map((countryCode) => ({
    name: countryCode,
    kind: 'city' as const,
    countryCode,
  })),
  endDate: '2027-01-10',
});

it('해외 여행이면 나라 기준(귀국일 + N개월)으로 여권 기간 확인 (docs/35 B2)', () => {
  expect(passportCheck(trip(['KR']), null)).toBeNull();
  expect(passportCheck(trip(['TH']), null)).toEqual({ kind: 'ask' });
  // 태국: 귀국일 + 6개월
  expect(passportCheck(trip(['TH']), '2027-03-01')).toEqual({ kind: 'short', until: '2027-07-10' });
  expect(passportCheck(trip(['TH']), '2028-01-01')).toBeNull();
});

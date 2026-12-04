import { essentialsFor, passportNeededUntil, type LocalDate, type Trip } from '@trippocket/shared';

/**
 * 여권 남은 기간 확인 (실험실 "여권 만료 경고", docs/35 B2): 해외 여행이면 나라별 기준(대부분 귀국일 + 6개월) 중 가장 늦은 날까지
 * 여권이 남아야 한다. 기준을 모르는 나라는 6개월로 본다. 국내 여행은 묻지 않는다
 */
export type PassportCheck = { kind: 'short'; until: LocalDate } | { kind: 'ask' } | null;

export function passportCheck(
  trip: Pick<Trip, 'destinations' | 'endDate'>,
  expiry: LocalDate | null,
): PassportCheck {
  const codes = [
    ...new Set(
      trip.destinations.flatMap((d) =>
        d.countryCode && d.countryCode !== 'KR' ? [d.countryCode] : [],
      ),
    ),
  ];
  if (codes.length === 0) return null;
  const until = codes
    .map((c) => passportNeededUntil(trip.endDate, essentialsFor(c)?.passportMonths ?? 6))
    .sort()
    .at(-1)!;
  if (!expiry) return { kind: 'ask' };
  return expiry < until ? { kind: 'short', until } : null;
}

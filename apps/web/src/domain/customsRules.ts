import { addDays, type LocalDate, type Trip } from '@trippocket/shared';

/**
 * 실험실 "면세·검역 주의" (customsCheck, 2026-12-22): 해외여행이면
 * - 출발 3일 전 ~ 첫날: 여행지 나라·지역의 입국 면세 한도·검역 (여러 곳이면 모두)
 * - 마지막 날 전날 ~ 마지막 날: 한국 귀국 면세·반입 금지
 * 표는 data/customs.data.ts (월간 갱신 A6)
 */
export type CustomsPhase = 'entry' | 'return';

type TripLike = Pick<Trip, 'destinations' | 'startDate' | 'endDate' | 'undated'>;

export function customsPhase(trip: TripLike, today: LocalDate): CustomsPhase | null {
  if (trip.undated) return null;
  if (!trip.destinations.some((d) => d.countryCode && d.countryCode !== 'KR')) return null;
  if (today >= addDays(trip.startDate, -3) && today <= trip.startDate) return 'entry';
  if (today >= addDays(trip.endDate, -1) && today <= trip.endDate) return 'return';
  return null;
}

/** 유럽연합 공통 규정을 쓰는 나라 */
const EU = new Set(
  'AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE'.split(' '),
);

/** 목적지 → 지역 키 (하와이·발리는 이름으로 구분). known: 표에 있는 키 */
export function customsRegionOf(
  d: { name: string; countryCode?: string | undefined },
  known: ReadonlySet<string>,
): string | undefined {
  const c = d.countryCode;
  if (!c || c === 'KR') return undefined;
  const key =
    c === 'US' && /하와이|호놀룰루|와이키키|마우이|hawaii|honolulu|maui/i.test(d.name)
      ? 'US-HI'
      : c === 'ID' && /발리|우붓|꾸따|bali|ubud/i.test(d.name)
        ? 'ID-BA'
        : EU.has(c)
          ? 'EU'
          : c;
  return known.has(key) ? key : undefined;
}

/** 여행지 지역 키 (겹치면 한 번) */
export function entryRegions(
  trip: Pick<Trip, 'destinations'>,
  known: ReadonlySet<string>,
): string[] {
  return [...new Set(trip.destinations.flatMap((d) => customsRegionOf(d, known) ?? []))];
}

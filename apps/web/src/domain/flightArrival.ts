import { addDays, airportTimeZone } from '@trippocket/shared';
import { zonedEpoch } from './checkinOpen';

/**
 * 편명으로 받은 출발·도착 시각(각 공항 현지)으로 도착 날짜 정하기 (2026-12-28 점검).
 * 두 공항의 시간대를 알면 "출발보다 뒤인 가장 이른 날" (비행은 24시간 안) — 인천→LA는 같은 날, LA→인천 밤 비행은 이틀 뒤.
 * 모르면 예전처럼 도착 시각이 더 이르면 다음 날
 */
export function flightArrivalDate(
  date: string,
  from: { place?: string | undefined; time?: string | undefined },
  to: { place?: string | undefined; time?: string | undefined },
): string {
  if (!from.time || !to.time) return date;
  const a = airportTimeZone(from.place);
  const z = airportTimeZone(to.place);
  if (a && z) {
    const dep = zonedEpoch(date, from.time, a);
    for (const n of [-1, 0, 1, 2]) {
      const d = addDays(date, n);
      if (zonedEpoch(d, to.time, z) > dep) return d;
    }
  }
  return to.time < from.time ? addDays(date, 1) : date;
}

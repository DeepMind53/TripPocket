import { findAirport, flightPointTimeZone, type Booking } from '@trippocket/shared';
import { zonedEpoch } from './checkinOpen';
import { airportCode } from './labWorld';

/**
 * 실험실 "환승 시간 점검" (layoverCheck, 2026-12-22): 앞 항공편이 내리는 공항에서 다음 항공편이 24시간 안에 뜨면
 * 사이 시간을 계산한다. 넉넉히 잡은 최소 환승 시간(같은 나라 안 45분, 나라가 바뀌면 90분)보다 짧으면 빠듯함,
 * 같은 도시의 다른 공항(나리타 → 하네다 등)이면 공항을 옮겨야 한다고 알린다. 외부 호출 없음
 */
export const MIN_DOMESTIC = 45;
export const MIN_INTERNATIONAL = 90;

export interface Layover {
  /** 다음(갈아타는) 항공편 예약 id */
  nextId: string;
  airport: string;
  /** 사이 시간(분). 음수면 앞 항공편이 늦게 내림 */
  minutes: number;
  /** 빠듯함 기준(분) */
  min: number;
  short: boolean;
  /** 내린 공항과 다음 출발 공항이 다름 (같은 도시) */
  otherAirport?: string;
}

const DAY_MIN = 24 * 60;

function at(p: Booking['start'], fallbackTz?: string): number | null {
  if (!p.time) return null;
  try {
    return zonedEpoch(p.date, p.time, flightPointTimeZone(p, fallbackTz ?? 'Asia/Seoul'));
  } catch {
    return null;
  }
}

export function layoversOf(bookings: readonly Booking[]): Layover[] {
  const flights = bookings
    .filter((b) => b.kind === 'flight' && !b.deletedAt)
    .map((b) => ({ b, dep: at(b.start) }))
    .filter((f): f is { b: Booking; dep: number } => f.dep !== null)
    .sort((a, z) => a.dep - z.dep);
  const out: Layover[] = [];
  for (let i = 1; i < flights.length; i++) {
    const prev = flights[i - 1]!.b;
    const next = flights[i]!;
    const landed = airportCode(prev.end?.place);
    const leaves = airportCode(next.b.start.place);
    if (!landed || !leaves || !prev.end) continue;
    const arr = at(prev.end, prev.start.timezone);
    if (arr === null) continue;
    const minutes = Math.round((next.dep - arr) / 60_000);
    if (minutes > DAY_MIN) continue;
    const a = findAirport(landed);
    const d = findAirport(leaves);
    if (landed !== leaves && (!a || !d || a.city !== d.city)) continue;
    const from = findAirport(airportCode(prev.start.place) ?? '');
    const to = findAirport(airportCode(next.b.end?.place) ?? '');
    const sameCountry =
      !!a &&
      !!from &&
      !!to &&
      from.countryCode === a.countryCode &&
      to.countryCode === a.countryCode;
    const min = sameCountry ? MIN_DOMESTIC : MIN_INTERNATIONAL;
    out.push({
      nextId: next.b.id,
      airport: landed,
      minutes,
      min,
      // 공항을 옮겨야 하면 3시간 안쪽은 빠듯하다
      short: landed !== leaves ? minutes < 180 : minutes < min,
      ...(landed !== leaves ? { otherAirport: leaves } : {}),
    });
  }
  return out;
}

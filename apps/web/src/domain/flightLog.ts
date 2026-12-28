import { distanceKm, findAirport, flightPointTimeZone, type Booking } from '@trippocket/shared';
import { zonedEpoch } from './checkinOpen';
import { airportCode } from './labWorld';

/**
 * 실험실 "비행 기록" (flightStats, 2026-12-22): 다녀온 여행의 항공 예약으로 비행 거리·시간·공항 수.
 * 거리는 공항 좌표 사이 직선(대권) 거리, 시간은 출발·도착 시각이 둘 다 있으면 그 차이, 없으면 거리로 어림
 */
export interface FlightLog {
  flights: number;
  km: number;
  hours: number;
  airports: number;
  longest?: { from: string; to: string; km: number } | undefined;
}

const epoch = (p: Booking['start'], tz?: string): number | null => {
  if (!p.time) return null;
  try {
    return zonedEpoch(p.date, p.time, flightPointTimeZone(p, tz ?? 'Asia/Seoul'));
  } catch {
    return null;
  }
};

export function flightLog(bookings: readonly Booking[]): FlightLog {
  let flights = 0;
  let km = 0;
  let minutes = 0;
  const airports = new Set<string>();
  let longest: FlightLog['longest'];
  for (const b of bookings) {
    if (b.kind !== 'flight' || b.deletedAt) continue;
    flights++;
    const from = airportCode(b.start.place);
    const to = airportCode(b.end?.place);
    if (from) airports.add(from);
    if (to) airports.add(to);
    const a = from ? findAirport(from)?.coords : undefined;
    const z = to ? findAirport(to)?.coords : undefined;
    const d = a && z ? distanceKm(a, z) : 0;
    km += d;
    if (from && to && d > (longest?.km ?? 0)) longest = { from, to, km: Math.round(d) };
    const dep = epoch(b.start);
    const arr = b.end ? epoch(b.end, b.start.timezone) : null;
    // 시각이 없거나 이상하면 시속 800km + 30분으로 어림
    if (dep !== null && arr !== null && arr > dep && arr - dep < 30 * 3_600_000)
      minutes += (arr - dep) / 60_000;
    else if (d > 0) minutes += (d / 800 + 0.5) * 60;
  }
  return {
    flights,
    km: Math.round(km),
    hours: Math.round(minutes / 60),
    airports: airports.size,
    longest,
  };
}

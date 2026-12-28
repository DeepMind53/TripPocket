import { flightPointTimeZone, type Booking } from '@trippocket/shared';

/**
 * 실험실 "온라인 체크인 열림" (2026-12-14): 항공편 출발까지 24시간 안이면 대부분 항공사 온라인 체크인이 열려 있다.
 * 출발 시각은 예약의 출발 날짜·시각, 출발 공항의 시간대 (모르는 공항이면 서울, 시각이 없으면 그날 0시)
 */
export const CHECKIN_HOURS = 24;

/** 그 시간대의 "YYYY-MM-DD HH:mm" → 기준 시각(ms) */
export function zonedEpoch(date: string, time: string, timeZone: string): number {
  const [y, m, d] = date.split('-').map(Number);
  const [hh, mm] = time.split(':').map(Number);
  const guess = Date.UTC(y!, m! - 1, d!, hh!, mm!);
  const offset = (at: number) => {
    const p = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    }).formatToParts(at);
    const v = (t: string) => Number(p.find((x) => x.type === t)?.value);
    return Date.UTC(v('year'), v('month') - 1, v('day'), v('hour'), v('minute')) - at;
  };
  const first = guess - offset(guess);
  return guess - offset(first);
}

/** 출발까지 남은 시간(시간, 올림) — 체크인 창(0~24시간) 밖이거나 항공편이 아니면 null */
export function checkinHoursLeft(b: Booking, now: number): number | null {
  if (b.kind !== 'flight') return null;
  let dep: number;
  try {
    dep = zonedEpoch(
      b.start.date,
      b.start.time ?? '00:00',
      flightPointTimeZone(b.start, 'Asia/Seoul'),
    );
  } catch {
    return null;
  }
  const hours = (dep - now) / 3_600_000;
  return hours > 0 && hours <= CHECKIN_HOURS ? Math.ceil(hours) : null;
}

/** 검색어: 편명이 있으면 편명, 없으면 예약 이름 + 온라인 체크인 */
export function checkinQuery(b: Booking, suffix: string): string {
  const flightNo = b.details?.flightNo?.trim();
  return `${flightNo || b.title} ${suffix}`.trim();
}

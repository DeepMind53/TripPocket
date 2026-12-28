import { flightPointTimeZone, todayIn, type Booking } from '@trippocket/shared';
import { nowTimeIn } from './lodging';

/**
 * 지난 예약 (실험실 5차 2026-12-24): 끝(없으면 시작) 날짜·시각이 지났는지 — 그 지점의 시간대 기준.
 * 시각이 없으면 그날이 다 지나야 지난 것
 */
export function bookingDone(
  b: Pick<Booking, 'start' | 'end'> & { kind?: Booking['kind'] },
  tripTz: string,
  now: Date,
): boolean {
  const p = b.end?.date ? b.end : b.start;
  const tz = b.kind === 'flight' ? flightPointTimeZone(p, tripTz) : (p.timezone ?? tripTz);
  const today = todayIn(tz, now);
  if (p.date < today) return true;
  if (p.date > today || !p.time) return false;
  return nowTimeIn(tz, now) >= p.time;
}

/** 도장 글: 항공·기차 = 탑승 완료, 숙소 = 체크아웃, 그 밖 = 다녀옴 */
export function doneStamp(kind: Booking['kind']): 'boarded' | 'checkedOut' | 'done' {
  return kind === 'flight' || kind === 'train'
    ? 'boarded'
    : kind === 'lodging'
      ? 'checkedOut'
      : 'done';
}

/** 지난 예약을 묶음 아래로 (나머지 순서는 그대로) */
export function doneLast<T>(list: readonly T[], done: (b: T) => boolean): T[] {
  return [...list.filter((b) => !done(b)), ...list.filter(done)];
}

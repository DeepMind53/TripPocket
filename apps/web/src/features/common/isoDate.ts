import { todayIn, type LocalDate } from '@trippocket/shared';

/**
 * 서버가 준 ISO 시각(UTC, 예: "2026-11-03T23:30:00.000Z") → 이 기기 날짜 "YYYY-MM-DD".
 * 앞 10글자를 그대로 쓰면 UTC 날짜라, 한국에서는 오전 9시 전 기록이 하루 전 날짜로 보인다.
 * 날짜만 있는 값·읽을 수 없는 값은 앞 10글자 그대로
 */
export function isoLocalDate(iso: string): LocalDate {
  if (iso.length <= 10) return iso;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso.slice(0, 10) : todayIn(undefined, d);
}

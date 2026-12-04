import { addDays, type LocalDate } from '../date/localDate';

/**
 * 보기 전용 링크 기한 (docs/35 B11, 2026-12-04 사용자 결정): 기본은 여행 끝날 때까지.
 * trip = 귀국 다음 날까지 열림(여행 날짜를 바꾸면 따라감), d7·d30 = 만든 날부터, none = 기한 없음(예전 링크)
 */
export const SHARE_EXPIRIES = ['trip', 'd7', 'd30', 'none'] as const;
export type ShareExpiry = (typeof SHARE_EXPIRIES)[number];

export const isShareExpiry = (v: unknown): v is ShareExpiry =>
  typeof v === 'string' && (SHARE_EXPIRIES as readonly string[]).includes(v);

/** 저장할 마지막 날 (trip·none은 날짜를 저장하지 않는다) */
export function shareExpiresOn(kind: ShareExpiry, today: LocalDate): LocalDate | null {
  if (kind === 'd7') return addDays(today, 7);
  if (kind === 'd30') return addDays(today, 30);
  return null;
}

/** 링크가 열리는 마지막 날 (그 여행 시간대 기준, null = 기한 없음) */
export function shareLastDay(
  kind: ShareExpiry,
  expiresOn: LocalDate | null,
  tripEnd: LocalDate,
): LocalDate | null {
  if (kind === 'trip') return addDays(tripEnd, 1);
  if (kind === 'none') return null;
  return expiresOn;
}

export const shareExpired = (lastDay: LocalDate | null, today: LocalDate): boolean =>
  lastDay !== null && today > lastDay;

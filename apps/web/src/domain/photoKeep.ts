import { addDays } from '@trippocket/shared';

/**
 * 공유 사진 받기 안내 시점 (2026-12-23 사용자 요청): 여행이 끝난 뒤, 서버 보관 마감 7일 전, 하루 전.
 * 그때까지 한 번도 받지 않았으면 단계마다 한 번씩 (사람마다 따로)
 */
export type KeepStage = 'ended' | 'week' | 'day';

/** 오늘(여행지 날짜) 어느 단계인지 — 보관이 끝났거나 아직 여행 중이면 null */
export function keepStage(today: string, endDate: string, keepUntil: string): KeepStage | null {
  if (today <= endDate || today > keepUntil) return null;
  if (today >= addDays(keepUntil, -1)) return 'day';
  if (today >= addDays(keepUntil, -7)) return 'week';
  return 'ended';
}

/** 띄울 단계: 받은 적 없고, 이번 단계를 아직 안 보여 줬으면 */
export function keepReminder(
  stage: KeepStage | null,
  shown: readonly KeepStage[],
  saved: boolean,
): KeepStage | null {
  return stage && !saved && !shown.includes(stage) ? stage : null;
}

/** 서버가 공유 사진을 두는 날수 (여행 끝난 뒤, ADR-0016 — 서버 services/tripPhotos.ts KEEP_DAYS와 같게) */
const KEEP_DAYS = 30;
/** 서버 사본이 이미 정리됐을 때인가 — 그러면 기기에 있는 것이 유일하다 */
export const sharedCopyGone = (today: string, endDate: string): boolean =>
  today > addDays(endDate, KEEP_DAYS);

/** 마감까지 남은 날 (마감일 당일 0) */
export const daysLeft = (today: string, keepUntil: string) =>
  Math.round((Date.parse(keepUntil) - Date.parse(today)) / 86_400_000);

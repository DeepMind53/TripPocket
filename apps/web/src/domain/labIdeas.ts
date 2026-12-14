import type { LegMode } from '@trippocket/shared';

/**
 * 2026-12-11 실험실 아이디어 묶음 (사용자 요청 "전부 실험실에 넣어줘"): 순수 계산만 — 화면은 각 기능 폴더
 */

/** 이동 수단 추천 (legSuggest): 1.2km 이하 도보, 25km 이하 지하철, 그보다 멀면 기차 — 어림, 누르면 확정 */
export function suggestLegMode(km: number): LegMode {
  if (km <= 1.2) return 'walk';
  if (km <= 25) return 'subway';
  return 'train';
}

/** 첫 여행 시작 안내 (firstTripGuide): 항공·숙소 예약과 첫 일정이 있는지 */
export function firstTripSteps(
  bookings: readonly { kind: string; deletedAt?: string | null | undefined }[],
  items: readonly {
    bookingId?: string | undefined;
    kind: string;
    deletedAt?: string | null | undefined;
  }[],
): { flight: boolean; lodging: boolean; plan: boolean } {
  const live = bookings.filter((b) => !b.deletedAt);
  return {
    flight: live.some((b) => b.kind === 'flight'),
    lodging: live.some((b) => b.kind === 'lodging'),
    plan: items.some((i) => !i.deletedAt && !i.bookingId && i.kind !== 'note'),
  };
}

/** 도움말 검색 (helpSearch): 띄어쓰기·대소문자 무시, 낱말이 모두 들어 있으면 */
export function matchesQuery(text: string, query: string): boolean {
  const norm = (s: string) => s.toLowerCase().replace(/\s+/g, '');
  const words = query.trim().split(/\s+/).filter(Boolean).map(norm);
  if (words.length === 0) return true;
  const hay = norm(text);
  return words.every((w) => hay.includes(w));
}

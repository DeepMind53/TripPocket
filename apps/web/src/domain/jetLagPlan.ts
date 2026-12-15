import { addDays, type LocalDate } from '@trippocket/shared';

/**
 * 실험실 "시차 적응" (2026-12-15): 시차가 4시간 이상이면 출발 3일 전부터 하루 1시간씩 잠자는 시각을 옮긴다.
 * 동쪽(여행지가 빠름) → 일찍, 서쪽(느림) → 늦게. 의학 조언이 아닌 일반 안내. 순수 함수
 */
export const JET_LAG_MIN_HOURS = 4;

export interface JetLagPlan {
  /** earlier = 일찍 자기(동쪽), later = 늦게 자기(서쪽) */
  dir: 'earlier' | 'later';
  /** 출발 3일 전 ~ 전날: 그날 옮길 시간 (1, 2, 3) */
  days: { date: LocalDate; h: number }[];
}

/** ahead: 여행지가 집보다 몇 시간 빠른지 (hoursAhead) */
export function jetLagPlan(ahead: number, startDate: LocalDate): JetLagPlan | null {
  if (!Number.isFinite(ahead) || Math.abs(ahead) < JET_LAG_MIN_HOURS) return null;
  return {
    dir: ahead > 0 ? 'earlier' : 'later',
    days: [3, 2, 1].map((before, i) => ({ date: addDays(startDate, -before), h: i + 1 })),
  };
}

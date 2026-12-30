/** 지운 기록을 앱에서 되살릴 수 있는 날수 (사용자 결정 2026-10-27) */
export const PURGE_DELETED_DAYS = 7;

/** 지운 지 7일이 지나 이제 되살릴 수 없는가. 시각을 못 읽으면 아직으로 본다 (덜 지우는 쪽) */
export const restoreWindowOver = (deletedAt: string, now: Date): boolean =>
  Date.parse(deletedAt) < now.getTime() - PURGE_DELETED_DAYS * 86_400_000;

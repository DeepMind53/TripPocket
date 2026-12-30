/** 동기화 상태 표(syncState) 키 — 백업 복원도 함께 쓴다 */

/** 마지막으로 받은 서버 rev */
export const LAST_REV = 'lastRev';

/**
 * 백업에서 넣은 뒤(2026-12-16 점검 Q1)나 로그인하며 [올리기]를 고른 뒤, 계정과 합치는 중.
 * 다음 받기를 처음부터 하고, dirty = 2 행은 서버 것보다 새로울 때만 올린다
 */
export const RESTORE_MERGE = 'restoreMerge';

/** 되살린 여행 — 값은 지웠던 시각. 늦게 올라가면 안의 것도 다시 올린다 (syncEngine push) */
const RESTORED_TRIP = 'restoredTrip:';
export const restoredTripKey = (tripId: string) => RESTORED_TRIP + tripId;
export const restoredTripId = (key: string): string | null =>
  key.startsWith(RESTORED_TRIP) ? key.slice(RESTORED_TRIP.length) : null;

/** 이 기기가 마지막으로 동기화한 계정 id */
export const USER_ID = 'userId';

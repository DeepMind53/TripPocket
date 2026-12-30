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

/** 로그아웃한 앞 계정 id — 다른 계정으로 로그인해 [올리기]를 고르면 앞 계정 여행을 사본으로 올리려고 (2026-12-30) */
export const PREV_USER_ID = 'prevUserId';

/** 서버를 백업으로 되돌린 시각 (서버가 알려 줌) — 바뀌면 올렸던 기록을 비교해 다시 올린다 */
export const SERVER_RESTORED = 'serverRestoredAt';

/** 서버를 되돌린 뒤 내 멤버십이 없어진 남의 여행 id들 — 주인이 다시 올릴 때까지 기기에서 지우지 않는다 */
export const RESTORE_KEEP = 'restoreKeepTrips';

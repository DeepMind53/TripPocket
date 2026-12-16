/** 동기화 상태 표(syncState) 키 — 백업 복원도 함께 쓴다 */

/** 마지막으로 받은 서버 rev */
export const LAST_REV = 'lastRev';

/**
 * 백업 "전체 바꾸기" 뒤 계정과 합치는 중 (2026-12-16 점검 Q1).
 * 다음 받기를 처음부터 하고, dirty = 2 행은 서버 것보다 새로울 때만 올린다
 */
export const RESTORE_MERGE = 'restoreMerge';

/** 이 기기가 마지막으로 동기화한 계정 id */
export const USER_ID = 'userId';

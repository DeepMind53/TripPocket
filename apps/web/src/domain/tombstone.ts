/** 복원 기간(data/repositories/trashRepo TRASH_DAYS)과 같은 7일 */
export const TOMBSTONE_KEEP_MS = 7 * 86_400_000;

/**
 * 복원 기간을 세는 시작 (ms): 서버가 삭제를 받은 시각이 있으면 둘 중 늦은 쪽 (2026-12-30 사용자 결정) —
 * 지운 기기가 오래 오프라인이었거나 시계가 틀려도 다른 기기에서 7일 동안 되살릴 수 있게
 */
export function deletedAtMs(r: { deletedAt?: unknown; deletedSeenAt?: unknown }): number {
  const ms = (v: unknown) => (typeof v === 'string' ? Date.parse(v) || 0 : 0);
  return Math.max(ms(r.deletedAt), ms(r.deletedSeenAt));
}

/**
 * 서버가 내용을 비운 삭제 표시(purged) 또는 복원 기간이 지난 삭제 기록인가
 * — 동기화로 받으면 기기에 두지 않고 바로 지운다 (서버는 지운 지 7일 지나면 내용을 비운다, 2026-10-27)
 */
export function isExpiredTombstone(
  r: { deletedAt?: unknown; deletedSeenAt?: unknown; purged?: unknown },
  now = Date.now(),
): boolean {
  if (typeof r.deletedAt !== 'string') return false;
  return r.purged === 1 || now - deletedAtMs(r) > TOMBSTONE_KEEP_MS;
}

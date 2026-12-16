import type { TripRole } from '@trippocket/shared';
import type { Db } from '../db/database';

/**
 * 여행 멤버 역할 조회 — 모든 라우트의 인가가 이 한 곳을 쓴다 (2026-12-16 점검 M1).
 * 예전엔 sync·share·attachments·reviews 가 같은 SQL을 따로 들고 있었다
 */
export function tripRoleOf(db: Db, tripId: string, userId: string): TripRole | null {
  const r = db
    .prepare('SELECT role FROM trip_members WHERE trip_id = ? AND user_id = ?')
    .get(tripId, userId) as { role: TripRole } | undefined;
  return r?.role ?? null;
}

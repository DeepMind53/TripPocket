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

/** 주인이 아닌 멤버를 여행에서 뺀다. 뺐으면 true (주인은 빠지지 않는다) */
export function removeMember(db: Db, tripId: string, userId: string): boolean {
  return (
    db
      .prepare("DELETE FROM trip_members WHERE trip_id = ? AND user_id = ? AND role <> 'owner'")
      .run(tripId, userId).changes > 0
  );
}

/**
 * 내가 허용·거절할 요청 중 가장 늦게 온 시각 (없으면 null) — 동기화 받기 때 함께 내려 앱이 요청 창을 바로 띄우게
 * (2026-12-16 사용자 요청). 내 여행 참여 요청 + 관리자면 가입 요청. /api/me/pending-approvals와 같은 범위
 */
export function latestApprovalAt(db: Db, userId: string): string | null {
  const trip = db
    .prepare(
      `SELECT MAX(r.requested_at) AS at FROM trip_join_requests r
       JOIN trip_members m ON m.trip_id = r.trip_id AND m.user_id = ? AND m.role = 'owner'`,
    )
    .get(userId) as { at: string | null };
  const admin = db
    .prepare(
      `SELECT MAX(j.requested_at) AS at FROM join_requests j
       WHERE j.status = 'pending' AND EXISTS (SELECT 1 FROM users WHERE id = ? AND is_admin = 1)`,
    )
    .get(userId) as { at: string | null };
  const at = [trip.at, admin.at].filter((v): v is string => !!v).sort();
  return at.at(-1) ?? null;
}

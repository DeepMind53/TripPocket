import type { MemberNotice } from '@trippocket/shared';
import type { Db } from '../db/database';

/**
 * 여행 주인이 탈퇴할 때 (docs/35 A7, 2026-12-04 사용자 결정 "일행에게 넘기기").
 * - 먼저 들어온 편집 일행이 새 주인 — 함께 쓰는 행(여행·일정·예약·공유한 준비물)도 그 사람 것으로, 앱을 열면 안내
 * - 편집 일행이 없고 보기 일행만 있으면 여행 전체를 삭제 표시 → 일행 기기에서도 정리 (내용은 지운 표시만 남는다)
 * - 혼자 쓰던 여행은 그대로 (탈퇴 처리에서 지운다)
 * 탈퇴 트랜잭션 안에서, 내 행을 지우기 전에 부른다
 */
const nicknameOf = (db: Db, userId: string) =>
  (
    db.prepare('SELECT nickname FROM users WHERE id = ?').get(userId) as
      { nickname: string } | undefined
  )?.nickname ?? '';

export function handOverOwnedTrips(db: Db, userId: string, now = new Date().toISOString()): void {
  const name = nicknameOf(db, userId);
  const owned = db
    .prepare("SELECT trip_id FROM trip_members WHERE user_id = ? AND role = 'owner'")
    .all(userId) as { trip_id: string }[];
  const nextRev = () => {
    db.prepare("UPDATE counters SET value = value + 1 WHERE name = 'rev'").run();
    return (db.prepare("SELECT value FROM counters WHERE name = 'rev'").get() as { value: number })
      .value;
  };
  for (const { trip_id: tripId } of owned) {
    const others = db
      .prepare(
        'SELECT user_id, role FROM trip_members WHERE trip_id = ? AND user_id != ? ORDER BY created_at, user_id',
      )
      .all(tripId, userId) as { user_id: string; role: string }[];
    if (others.length === 0) continue;
    const heir = others.find((m) => m.role === 'editor');
    if (heir) {
      db.prepare("UPDATE trip_members SET role = 'owner' WHERE trip_id = ? AND user_id = ?").run(
        tripId,
        heir.user_id,
      );
      // 내 기록과 지금 공유 중이 아닌 준비물은 넘기지 않는다 (탈퇴하면 지운다, 2026-12-30 사용자 결정)
      db.prepare(
        `UPDATE records SET owner_user_id = ?
         WHERE owner_user_id = ? AND trip_id = ?
           AND table_name NOT IN ('itemMarks', 'dayNotes')
           AND NOT (table_name = 'checklistItems' AND COALESCE(json_extract(data_json, '$.shared'), 0) != 1)`,
      ).run(heir.user_id, userId, tripId);
      db.prepare(
        'INSERT INTO member_notices (user_id, trip_id, kind, from_name, created_at) VALUES (?, ?, ?, ?, ?)',
      ).run(heir.user_id, tripId, 'ownerLeft', name, now);
      continue;
    }
    // 보기 일행만 — 여행 전체를 삭제 표시로 바꿔 내려보낸다. 내 행은 남은 일행 이름으로 두어 탈퇴 정리에서 빠지게.
    // 다른 일행의 행은 주인을 그대로 — 바꾸면 그 사람의 하루 한 줄·준비물이 다른 일행에게 내려간다
    const keeper = others[0]!.user_id;
    const rows = db
      .prepare('SELECT table_name, id FROM records WHERE trip_id = ? AND deleted_at IS NULL')
      .all(tripId) as { table_name: string; id: string }[];
    const mark = db.prepare(
      `UPDATE records SET deleted_at = ?, deleted_seen_at = ?, rev = ?,
         owner_user_id = CASE WHEN owner_user_id = ? THEN ? ELSE owner_user_id END,
         data_json = json_set(data_json, '$.deletedAt', ?, '$.updatedAt', ?)
       WHERE table_name = ? AND id = ?`,
    );
    for (const r of rows)
      mark.run(now, now, nextRev(), userId, keeper, now, now, r.table_name, r.id);
  }
}

/** 내게 온 안내를 꺼내고 지운다 (동기화 받기 때 한 번) */
export function takeMemberNotices(db: Db, userId: string): MemberNotice[] {
  const rows = db
    .prepare(
      'SELECT trip_id, kind, from_name FROM member_notices WHERE user_id = ? ORDER BY created_at',
    )
    .all(userId) as { trip_id: string; kind: string; from_name: string }[];
  if (rows.length) db.prepare('DELETE FROM member_notices WHERE user_id = ?').run(userId);
  // 내보낸 뒤 다시 초대돼 지금 멤버면 '빠짐' 안내는 버린다 — 기기에서 지우면 안 되니까
  const member = db.prepare('SELECT 1 FROM trip_members WHERE trip_id = ? AND user_id = ?');
  return rows
    .filter(
      (r) => r.kind === 'ownerLeft' || (r.kind === 'removed' && !member.get(r.trip_id, userId)),
    )
    .map((r) => ({
      kind: r.kind as MemberNotice['kind'],
      tripId: r.trip_id,
      from: r.from_name,
    }));
}

/** 주인이 멤버를 내보냈다는 안내를 남긴다 — 그 사람 기기가 다음 동기화 때 여행을 지운다 */
export function noteRemoved(db: Db, userId: string, tripId: string, byUserId: string): void {
  db.prepare(
    'INSERT INTO member_notices (user_id, trip_id, kind, from_name, created_at) VALUES (?, ?, ?, ?, ?)',
  ).run(userId, tripId, 'removed', nicknameOf(db, byUserId), new Date().toISOString());
}

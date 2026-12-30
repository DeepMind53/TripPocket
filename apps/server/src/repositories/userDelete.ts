import type { Db } from '../db/database';
import { keepPurgedIds } from '../services/attachments';
import { handOverOwnedTrips } from './ownerHandover';

/**
 * 계정의 서버 데이터를 한 번에 지운다 — 탈퇴(DELETE /api/me)와 관리자 삭제(사용 중지된 사용자)가 함께 쓴다.
 * 로그인 연결(oauth_accounts)·세션·관찰 기록은 users 삭제에 따라 지워지므로(ON DELETE CASCADE)
 * 같은 계정으로 다시 로그인하면 새 가입 요청이 된다.
 * 호출하는 쪽 트랜잭션 안에서 부른다. 지울 첨부 파일 id를 돌려준다 (커밋 뒤에 파일을 지우도록)
 */
export function deleteUserData(db: Db, userId: string): string[] {
  const files = (
    db.prepare('SELECT id FROM attachments WHERE owner_user_id = ?').all(userId) as { id: string }[]
  ).map((r) => r.id);
  // 일행이 받아 둔 사본은 남게
  keepPurgedIds(db, 'owner_user_id', userId, new Date());
  db.prepare('DELETE FROM attachments WHERE owner_user_id = ?').run(userId);
  // 충돌 때 보관한 옛 내용: 내가 올리다 생긴 것과 내 기록의 것 (2026-12-30 사용자 결정) — 주인을 넘기기 전에
  db.prepare(
    `DELETE FROM conflicts WHERE user_id = ? OR EXISTS (
       SELECT 1 FROM records r WHERE r.table_name = conflicts.table_name AND r.id = conflicts.record_id
         AND r.owner_user_id = ?)`,
  ).run(userId, userId);
  // 함께 쓰던 여행은 먼저 들어온 편집 일행에게 넘긴다 (docs/35 A7)
  handOverOwnedTrips(db, userId);
  // 남의 여행에 넣어 둔 일정·예약·공유 중인 준비물은 그 여행 주인에게 넘긴다 — 지우면 주인의 새 기기에서 사라졌다
  // (2026-12-28 점검). 여행에서 이미 나간 뒤 탈퇴해도 같게, 지금 멤버인지가 아니라 여행 주인이 있는지로 본다
  db.prepare(
    `UPDATE records SET owner_user_id =
       (SELECT m.user_id FROM trip_members m WHERE m.trip_id = records.trip_id AND m.role = 'owner')
     WHERE owner_user_id = ? AND table_name NOT IN ('trips', 'itemMarks', 'dayNotes')
       AND NOT (table_name = 'checklistItems' AND COALESCE(json_extract(data_json, '$.shared'), 0) != 1)
       AND EXISTS (SELECT 1 FROM trip_members m
                   WHERE m.trip_id = records.trip_id AND m.role = 'owner' AND m.user_id != ?)`,
  ).run(userId, userId);
  db.prepare('DELETE FROM records WHERE owner_user_id = ?').run(userId);
  db.prepare('DELETE FROM users WHERE id = ?').run(userId);
  return files;
}

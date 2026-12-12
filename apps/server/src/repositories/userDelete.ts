import type { Db } from '../db/database';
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
  db.prepare('DELETE FROM attachments WHERE owner_user_id = ?').run(userId);
  // 함께 쓰던 여행은 먼저 들어온 편집 일행에게 넘긴다 (docs/35 A7)
  handOverOwnedTrips(db, userId);
  db.prepare('DELETE FROM records WHERE owner_user_id = ?').run(userId);
  db.prepare('DELETE FROM users WHERE id = ?').run(userId);
  return files;
}

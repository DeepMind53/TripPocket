import type { Db } from '../db/database';
import { deleteUserData } from '../repositories/userDelete';
import { keepPurgedIds, removeFiles } from '../services/attachments';

/** 서버 PC의 관리자 명령(cli/adminData.ts)이 지우는 일 — 시험할 수 있게 명령 줄과 나눠 둔다 */

function inTransaction<T>(db: Db, work: () => T): T {
  db.exec('BEGIN');
  try {
    const out = work();
    db.exec('COMMIT');
    return out;
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}

/** 계정 지우기: 탈퇴와 같은 순서 — 함께 쓰던 여행은 일행에게 넘기고 내 것만 지운다 */
export function deleteUserAccount(db: Db, dir: string, userId: string, now = new Date()): void {
  const files = inTransaction(db, () => {
    const ids = deleteUserData(db, userId);
    db.prepare(
      'INSERT INTO audit_log (user_id, action, target, created_at) VALUES (NULL, ?, ?, ?)',
    ).run('admin_delete_user', userId, now.toISOString());
    return ids;
  });
  // 파일은 DB에서 지운 것이 확정된 뒤에
  removeFiles(dir, files);
}

/** 한 여행의 문서를 서버에서 지운다 (기기에 받아 둔 것은 남는다). 반환: 지운 수 */
export function deleteTripFiles(db: Db, dir: string, tripId: string, now = new Date()): number {
  const ids = inTransaction(db, () => {
    const rows = db.prepare('SELECT id FROM attachments WHERE trip_id = ?').all(tripId) as {
      id: string;
    }[];
    keepPurgedIds(db, 'trip_id', tripId, now);
    db.prepare('DELETE FROM attachments WHERE trip_id = ?').run(tripId);
    return rows.map((r) => r.id);
  });
  removeFiles(dir, ids);
  return ids.length;
}

export interface SampleReport {
  trips: { id: string; title: string; left: number }[];
  savedPlaces: number;
  /** 지울(지운) 행 수 */
  left: number;
}

/**
 * 실험실 "샘플 테스트"로 만든 [샘플] 여행(과 그 일정·예약·준비물)·저장 장소를 지운다 (2026-10-27).
 * 기기들이 다음 동기화 때 지우도록 삭제 표시 + 새 순번(rev)으로 남긴다.
 * 사용자가 제목에 [샘플]을 쓴 여행을 지우지 않게 앱처럼 sample 표시도 함께 본다
 */
export function deleteSampleData(db: Db, { dryRun }: { dryRun: boolean }): SampleReport {
  const trips = (
    db
      .prepare(
        // 이미 지운 샘플 여행도 — 안의 일정·예약이 남아 있을 수 있다
        `SELECT id, json_extract(data_json, '$.title') AS title,
           (SELECT COUNT(*) FROM records c WHERE c.trip_id = records.id AND c.deleted_at IS NULL) AS n
         FROM records WHERE table_name = 'trips' AND json_extract(data_json, '$.sample') = 1
           AND json_extract(data_json, '$.title') LIKE '[샘플]%'`,
      )
      .all() as { id: string; title: string; n: number }[]
  ).map((t) => ({ id: t.id, title: t.title, left: t.n }));
  const saved = db
    .prepare(
      `SELECT id FROM records WHERE table_name = 'savedPlaces' AND deleted_at IS NULL
         AND json_extract(data_json, '$.sample') = 1 AND json_extract(data_json, '$.memo') = '[샘플]'`,
    )
    .all() as { id: string }[];
  const left = trips.reduce((n, t) => n + t.left, 0) + saved.length;
  const report = { trips, savedPlaces: saved.length, left };
  if (dryRun || left === 0) return report;

  const now = new Date().toISOString();
  const rev = () => {
    db.prepare("UPDATE counters SET value = value + 1 WHERE name = 'rev'").run();
    return (db.prepare("SELECT value FROM counters WHERE name = 'rev'").get() as { value: number })
      .value;
  };
  const mark = db.prepare(
    "UPDATE records SET deleted_at = ?, deleted_seen_at = ?, updated_at = ?, rev = ?, data_json = json_set(data_json, '$.deletedAt', ?, '$.updatedAt', ?) WHERE table_name = ? AND id = ?",
  );
  inTransaction(db, () => {
    for (const t of trips) {
      const children = db
        .prepare('SELECT table_name, id FROM records WHERE trip_id = ? AND deleted_at IS NULL')
        .all(t.id) as { table_name: string; id: string }[];
      for (const c of children) mark.run(now, now, now, rev(), now, now, c.table_name, c.id);
    }
    for (const sp of saved) mark.run(now, now, now, rev(), now, now, 'savedPlaces', sp.id);
  });
  return report;
}

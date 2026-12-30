import type { Db } from '../db/database';
import { attachmentsDir, purgeEndedTripFiles } from './attachments';
import { purgeReviewPhotos, reviewPhotosDir } from './reviewPhotos';
import { purgeTripPhotos, tripPhotosDir } from './tripPhotos';
import { PURGE_DELETED_DAYS } from './restoreWindow';
import { lodgingReportsRepo } from '../repositories/lodgingReportsRepo';

const DAY = 86_400_000;

/**
 * 서버 DB 정리 (2026-10-25 리소스 점검): 시간이 지나 쓰지 않는 행을 지우고 SQLite를 가볍게.
 * - 만료된 로그인 세션, 1시간 지난 로그인 시작 기록(state), 만료된 AI 결과 저장본
 * - 사용량 기록은 13개월만 (관리자 화면은 이번 달·지난달만 봄)
 * - 지운 뒤 PRAGMA optimize + WAL 파일 비우기 (WAL이 DB보다 커지는 것 방지)
 * - 서버가 삭제를 받은 지 7일(앱의 복원 기간)이 지난 기록은 내용을 비우고 삭제 표시만 남긴다 (사용자 결정 2026-10-27).
 *   삭제 표시(records.deleted_at)는 오래 꺼져 있던 기기가 받아야 해서 행은 남긴다. rev는 그대로(이미 받은 기기에 다시 보내지 않음).
 *   공유했던 준비물은 sharedAt도 남긴다 — 이것이 없으면 일행에게 내려가지 않아 일행 기기에 계속 남는다
 */
export function runMaintenance(db: Db, now = Date.now()): Record<string, number> {
  const iso = (ms: number) => new Date(ms).toISOString();
  const day = (ms: number) => iso(ms).slice(0, 10);
  const run = (sql: string, ...args: string[]) => Number(db.prepare(sql).run(...args).changes);
  const cutoff = iso(now - PURGE_DELETED_DAYS * DAY);
  /** 지운 지 7일 넘은 여행 */
  const goneTrips =
    "SELECT id FROM records WHERE table_name = 'trips' AND deleted_at IS NOT NULL AND COALESCE(deleted_seen_at, deleted_at) < ?";
  const removed = {
    sessions: run(
      'DELETE FROM sessions WHERE expires_at < ? OR absolute_expires_at < ?',
      iso(now),
      iso(now),
    ),
    oauthStates: run('DELETE FROM oauth_states WHERE created_at < ?', iso(now - 3_600_000)),
    aiCache: run('DELETE FROM ai_cache WHERE expires_at < ?', iso(now)),
    apiUsage: run('DELETE FROM api_usage WHERE date < ?', day(now - 400 * DAY)),
    placesUsage: run('DELETE FROM places_usage WHERE date < ?', day(now - 400 * DAY)),
    aiUsage: run('DELETE FROM ai_usage WHERE date < ?', day(now - 400 * DAY)),
    // 숙소 가격 기록 30일 (docs/28 §7.1)
    lodgingReports: lodgingReportsRepo(db).purgeExpired(now),
    deletedContent: run(
      `UPDATE records SET data_json = json_patch(
         json_object('id', id, 'updatedAt', updated_at, 'deletedAt', deleted_at, 'purged', 1),
         json_object('sharedAt', json_extract(data_json, '$.sharedAt')))
       WHERE deleted_at IS NOT NULL AND COALESCE(deleted_seen_at, deleted_at) < ? AND json_extract(data_json, '$.purged') IS NULL`,
      cutoff,
    ),
    // 지운 여행 안의 일정·예약·준비물·내 기록도 (2026-12-28 점검 — 여행 행만 비워 예약번호·메모가 남았다).
    // 삭제 표시로 바꿔 두어 새 기기가 받아도 바로 버린다. 충돌 때 보관한 옛 내용도 함께 지운다
    // 충돌에서 진 내용은 30일만 (2026-12-30 사용자 결정)
    oldConflicts: run('DELETE FROM conflicts WHERE created_at < ?', iso(now - 30 * DAY)),
    deletedTripConflicts: run(
      `DELETE FROM conflicts WHERE EXISTS (
         SELECT 1 FROM records r WHERE r.table_name = conflicts.table_name AND r.id = conflicts.record_id
           AND r.trip_id IN (${goneTrips}))`,
      cutoff,
    ),
    deletedTripContent: run(
      `UPDATE records SET
         deleted_seen_at = COALESCE(deleted_seen_at, (SELECT t.deleted_seen_at FROM records t WHERE t.table_name = 'trips' AND t.id = records.trip_id)),
         deleted_at = COALESCE(deleted_at, (SELECT t.deleted_at FROM records t WHERE t.table_name = 'trips' AND t.id = records.trip_id)),
         data_json = json_patch(json_object('id', id, 'updatedAt', updated_at, 'deletedAt',
           COALESCE(deleted_at, (SELECT t.deleted_at FROM records t WHERE t.table_name = 'trips' AND t.id = records.trip_id)),
           'purged', 1), json_object('sharedAt', json_extract(data_json, '$.sharedAt')))
       WHERE table_name != 'trips' AND trip_id IN (${goneTrips})
         AND json_extract(data_json, '$.purged') IS NULL`,
      cutoff,
    ),
  };
  db.exec('PRAGMA optimize; PRAGMA wal_checkpoint(TRUNCATE);');
  return removed;
}

/** 시작할 때 한 번 + 6시간마다. 반환값으로 멈춤 */
export function scheduleMaintenance(
  db: Db,
  log: (msg: string) => void,
  dataDir?: string,
): () => void {
  const tick = () => {
    try {
      const r = runMaintenance(db);
      // 끝난 여행의 문서는 서버에서 지운다 — 기기에만 남음 (docs/20 G2)
      if (dataDir) r.endedTripFiles = purgeEndedTripFiles(db, attachmentsDir(dataDir));
      // 공유 사진은 여행 끝나고 30일 뒤 (ADR-0016)
      if (dataDir) r.sharedPhotos = purgeTripPhotos(db, tripPhotosDir(dataDir));
      if (dataDir) r.reviewPhotos = purgeReviewPhotos(db, reviewPhotosDir(dataDir));
      const total = Object.values(r).reduce((a, b) => a + b, 0);
      if (total) log(`DB 정리: ${JSON.stringify(r)}`);
    } catch (e) {
      log(`DB 정리 실패: ${String(e)}`);
    }
  };
  tick();
  const id = setInterval(tick, 6 * 3_600_000);
  id.unref();
  return () => clearInterval(id);
}

import { tripRoleOf } from './membersRepo';
import {
  parseRecord,
  SAVED_PLACES_MAX,
  TRIP_SCOPED,
  PERSONAL_TRIP_SCOPED,
  USER_SCOPED,
  type PullResult,
  type PushResult,
  type SyncTable,
} from '@trippocket/shared';
import type { Db } from '../db/database';

type Role = 'owner' | 'editor' | 'viewer';

interface StoredRow {
  trip_id: string | null;
  owner_user_id: string;
  data_json: string;
  rev: number;
  deleted_at: string | null;
  deleted_seen_at: string | null;
}

/**
 * 동기화 저장소 — 모든 쿼리에 사용자·여행 멤버십 조건을 강제한다 (docs/09 §5, IDOR 방지).
 * 클라이언트가 보낸 tripId·소유자를 그대로 믿지 않는다.
 */
/** 반영한 변경의 종류 (사용 통계용) */
export type SyncOp = 'create' | 'update' | 'delete' | 'restore' | 'conflict';

export function syncRepo(db: Db, onApplied: (table: SyncTable, op: SyncOp) => void = () => {}) {
  const roleOf = (userId: string, tripId: string): Role | null => tripRoleOf(db, tripId, userId);
  const canEdit = (role: Role | null) => role === 'owner' || role === 'editor';
  // 올리기는 행마다 같은 SQL을 여러 번 쓴다 — 한 번만 준비해 둔다 (2026-12-16 점검 O2)
  const sql = {
    row: db.prepare(
      'SELECT trip_id, owner_user_id, data_json, rev, deleted_at, deleted_seen_at FROM records WHERE table_name = ? AND id = ?',
    ),
    bumpRev: db.prepare("UPDATE counters SET value = value + 1 WHERE name = 'rev'"),
    rev: db.prepare("SELECT value FROM counters WHERE name = 'rev'"),
    restored: db.prepare("SELECT value FROM counters WHERE name = 'restored_at'"),
    savedCount: db.prepare(
      "SELECT COUNT(*) AS n FROM records WHERE table_name = 'savedPlaces' AND owner_user_id = ? AND deleted_at IS NULL",
    ),
    conflict: db.prepare(
      'INSERT INTO conflicts (table_name, record_id, user_id, losing_data_json, created_at) VALUES (?, ?, ?, ?, ?)',
    ),
    upsert: db.prepare(
      `INSERT INTO records (table_name, id, trip_id, owner_user_id, data_json, updated_at, deleted_at, deleted_seen_at, rev)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (table_name, id) DO UPDATE SET
         trip_id = excluded.trip_id, data_json = excluded.data_json,
         updated_at = excluded.updated_at, deleted_at = excluded.deleted_at,
         deleted_seen_at = excluded.deleted_seen_at, rev = excluded.rev`,
    ),
    owner: db.prepare(
      "INSERT INTO trip_members (trip_id, user_id, role, created_at) VALUES (?, ?, 'owner', ?)",
    ),
    sample: db.prepare(
      "SELECT 1 FROM records WHERE table_name = 'trips' AND id = ? AND json_extract(data_json, '$.sample') = 1",
    ),
  };
  const getRow = (table: SyncTable, id: string) => sql.row.get(table, id) as StoredRow | undefined;
  const nextRev = () => {
    sql.bumpRev.run();
    return (sql.rev.get() as { value: number }).value;
  };

  /** 기기에 내려줄 모양: 준비 목록은 누구 것인지, 지운 것은 서버가 삭제를 받은 시각도 (기기의 7일도 이것으로) */
  const toRecord = (
    table: SyncTable,
    r: Pick<StoredRow, 'data_json' | 'rev' | 'owner_user_id' | 'deleted_seen_at'>,
  ) => ({
    ...(JSON.parse(r.data_json) as { id: string; updatedAt: string }),
    ...(table === 'checklistItems' && r.owner_user_id ? { ownerId: r.owner_user_id } : {}),
    ...(r.deleted_seen_at ? { deletedSeenAt: r.deleted_seen_at } : {}),
    rev: r.rev,
  });
  /** 이 사용자가 볼 수 있는 행인가 (pull의 조건과 같게) */
  const canSee = (userId: string, table: SyncTable, r: StoredRow): boolean => {
    if (USER_SCOPED.includes(table)) return r.owner_user_id === userId;
    if (!r.trip_id || !roleOf(userId, r.trip_id)) return false;
    if (r.owner_user_id === userId) return true;
    if (PERSONAL_TRIP_SCOPED.includes(table)) return false;
    return (
      table !== 'checklistItems' ||
      (JSON.parse(r.data_json) as { sharedAt?: unknown }).sharedAt !== undefined
    );
  };
  /** 거부한 행의 지금 서버 내용 — 볼 수 있는 것만. 기기가 못 올린 수정 대신 이것으로 되돌린다 */
  const currentFor = (userId: string, table: SyncTable, r: StoredRow | undefined) =>
    r && canSee(userId, table, r) ? { current: toRecord(table, r) } : {};

  /** 이 사용자가 이 행을 쓸 수 있나. 쓸 수 있으면 저장할 trip_id */
  function authorize(
    userId: string,
    table: SyncTable,
    record: { id: string; tripId?: string | undefined; deletedAt?: string | undefined },
    existing: StoredRow | undefined,
  ): { ok: true; tripId: string | null } | { ok: false } {
    if (USER_SCOPED.includes(table)) {
      if (existing && existing.owner_user_id !== userId) return { ok: false };
      return { ok: true, tripId: null };
    }
    if (table === 'trips') {
      if (!existing) {
        // 새 여행: 이 id가 다른 사람 여행 멤버십으로 이미 쓰이면 거부 (가로채기 방지)
        const taken = db.prepare('SELECT 1 FROM trip_members WHERE trip_id = ?').get(record.id);
        return taken ? { ok: false } : { ok: true, tripId: record.id };
      }
      const role = roleOf(userId, record.id);
      // 여행 삭제는 소유자만
      if (record.deletedAt && role !== 'owner') return { ok: false };
      return canEdit(role) ? { ok: true, tripId: record.id } : { ok: false };
    }
    if (PERSONAL_TRIP_SCOPED.includes(table)) {
      // 내 기록 (방문 표시·하루 한 줄, 2026-11-25): 여행 멤버면(보기 전용도) 자기 것만 쓴다
      if (!record.tripId || !roleOf(userId, record.tripId)) return { ok: false };
      if (existing && existing.owner_user_id !== userId) return { ok: false };
      return { ok: true, tripId: record.tripId };
    }
    if (table === 'checklistItems') {
      // 준비물·할 일·필수 항목은 사람마다 따로 (2026-10-27): 여행 멤버면(보기 전용도) 자기 것만 쓴다
      if (!record.tripId || !roleOf(userId, record.tripId)) return { ok: false };
      if (existing && existing.owner_user_id !== userId) return { ok: false };
      return { ok: true, tripId: record.tripId };
    }
    if (TRIP_SCOPED.includes(table)) {
      if (!record.tripId || !canEdit(roleOf(userId, record.tripId))) return { ok: false };
      // 다른 여행으로 옮기는 경우 원래 여행에도 권한이 있어야
      if (
        existing?.trip_id &&
        existing.trip_id !== record.tripId &&
        !canEdit(roleOf(userId, existing.trip_id))
      )
        return { ok: false };
      return { ok: true, tripId: record.tripId };
    }
    return { ok: false };
  }

  function push(
    userId: string,
    changes: { table: SyncTable; record: Record<string, unknown>; baseRev: number | null }[],
  ): PushResult {
    const result: PushResult = { applied: [], rejected: [] };
    /** 이번 올리기에서 이미 본 여행이 샘플인지 (행마다 다시 묻지 않게) */
    const samples = new Map<string, boolean>();
    db.exec('BEGIN');
    try {
      for (const c of changes) {
        const id = typeof c.record.id === 'string' ? c.record.id : '';
        const record = parseRecord(c.table, c.record);
        if (!record) {
          result.rejected.push({
            table: c.table,
            id,
            reason: 'invalid',
            ...currentFor(userId, c.table, id ? getRow(c.table, id) : undefined),
          });
          continue;
        }
        const existing = getRow(c.table, record.id);
        const auth = authorize(userId, c.table, record, existing);
        if (!auth.ok) {
          // 없는 것과 같은 응답 — 다른 사람 데이터가 있는지 알려 주지 않는다
          result.rejected.push({
            table: c.table,
            id: record.id,
            reason: 'forbidden',
            ...currentFor(userId, c.table, existing),
          });
          continue;
        }
        // 지운 것을 아직 모르는 기기의 수정은 삭제에 진다 (2026-12-30 사용자 결정) — 며칠 오프라인이던 기기가
        // 지운 여행·일정을 되살리지 않게. 진 내용은 conflicts에 남긴다. baseRev가 없으면(새로 넣기·백업 복원) 받는다
        if (
          existing?.deleted_at &&
          !record.deletedAt &&
          c.baseRev !== null &&
          c.baseRev !== existing.rev
        ) {
          sql.conflict.run(
            c.table,
            record.id,
            userId,
            JSON.stringify(record),
            new Date().toISOString(),
          );
          onApplied(c.table, 'conflict');
          result.rejected.push({
            table: c.table,
            id: record.id,
            reason: 'deleted',
            ...currentFor(userId, c.table, existing),
          });
          continue;
        }
        // 저장한 장소는 한 사람 200곳까지 (기기도 막지만, 고친 앱·여러 기기에서 넘지 않게)
        if (c.table === 'savedPlaces' && !existing && !record.deletedAt) {
          const { n } = sql.savedCount.get(userId) as { n: number };
          if (n >= SAVED_PLACES_MAX) {
            result.rejected.push({ table: c.table, id: record.id, reason: 'limit' });
            continue;
          }
        }
        // 충돌: 기기가 본 뒤에 서버 쪽이 바뀌었으면, 진 쪽(서버 기존 값)을 보관하고 나중 도착분 채택
        if (existing && c.baseRev !== existing.rev) {
          sql.conflict.run(
            c.table,
            record.id,
            userId,
            existing.data_json,
            new Date().toISOString(),
          );
          onApplied(c.table, 'conflict');
        }
        const rev = nextRev();
        const { rev: _ignored, ...data } = record;
        sql.upsert.run(
          c.table,
          record.id,
          auth.tripId,
          existing?.owner_user_id ?? userId,
          JSON.stringify(data),
          record.updatedAt,
          record.deletedAt ?? null,
          // 처음 받은 삭제 시각을 지킨다 — 지운 것을 다시 올려도 7일이 늘지 않게
          record.deletedAt
            ? (existing?.deleted_at && existing.deleted_seen_at) || new Date().toISOString()
            : null,
          rev,
        );
        if (c.table === 'trips' && !existing) {
          sql.owner.run(record.id, userId, new Date().toISOString());
        }
        // 샘플로 만든 여행·장소와 그 여행 안의 기록은 사용 통계에서 뺀다 (2026-11-02)
        const sampleTrip = (id: string | null) => {
          if (!id) return false;
          let hit = samples.get(id);
          if (hit === undefined) samples.set(id, (hit = !!sql.sample.get(id)));
          return hit;
        };
        if (!(record as { sample?: boolean }).sample && !sampleTrip(auth.tripId))
          onApplied(
            c.table,
            !existing
              ? 'create'
              : record.deletedAt && !existing.deleted_at
                ? 'delete'
                : !record.deletedAt && existing.deleted_at
                  ? 'restore'
                  : 'update',
          );
        result.applied.push({ table: c.table, id: record.id, rev });
      }
      db.exec('COMMIT');
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
    return result;
  }

  /**
   * 내가 볼 수 있는 것만: 내 여행(멤버)과 그 하위 행, 내 개인 행.
   * 준비 목록(checklistItems)은 내 것 + 일행이 한 번이라도 공유한 준비물(sharedAt — 공유를 끈 것도 숨기라고 내려준다)
   */
  function pull(userId: string, since: number, limit: number): PullResult {
    const rows = db
      .prepare(
        `SELECT table_name, data_json, rev, owner_user_id, deleted_seen_at FROM records
         WHERE rev > ? AND (
           (trip_id IS NOT NULL AND trip_id IN (SELECT trip_id FROM trip_members WHERE user_id = ?))
           OR (trip_id IS NULL AND owner_user_id = ?)
         )
         AND NOT (
           table_name = 'checklistItems' AND owner_user_id != ?
           AND json_extract(data_json, '$.sharedAt') IS NULL
         )
         -- 내 기록은 일행에게 내려주지 않는다 (사람마다 따로, 2026-11-25)
         AND NOT (table_name IN ('itemMarks', 'dayNotes') AND owner_user_id != ?)
         ORDER BY rev LIMIT ?`,
      )
      .all(since, userId, userId, userId, userId, limit + 1) as {
      table_name: SyncTable;
      data_json: string;
      rev: number;
      owner_user_id: string;
      deleted_seen_at: string | null;
    }[];
    const page = rows.slice(0, limit);
    // 내가 멤버인 여행: 내 역할 + 멤버 수
    const mine = db
      .prepare(
        `SELECT m.trip_id, m.role, (SELECT COUNT(*) FROM trip_members x WHERE x.trip_id = m.trip_id) AS n
         FROM trip_members m WHERE m.user_id = ?`,
      )
      .all(userId) as { trip_id: string; role: Role; n: number }[];
    const restoredAt = (sql.restored.get() as { value: number } | undefined)?.value;
    return {
      changes: page.map((r) => ({
        table: r.table_name,
        record: toRecord(r.table_name, r),
        rev: r.rev,
      })),
      nextRev: page.at(-1)?.rev ?? since,
      hasMore: rows.length > limit,
      roles: Object.fromEntries(mine.map((m) => [m.trip_id, m.role])),
      memberCounts: Object.fromEntries(mine.map((m) => [m.trip_id, m.n])),
      ...(restoredAt ? { restoredAt } : {}),
    };
  }

  return { push, pull };
}

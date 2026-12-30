import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { openDb, type Db } from '../src/db/database';
import { deleteSampleData, deleteTripFiles, deleteUserAccount } from '../src/ops/adminDelete';
import { runBackup, runRestore } from '../src/ops/runBackup';
import { deleteUserData } from '../src/repositories/userDelete';
import { syncRepo } from '../src/repositories/syncRepo';
import { attachmentsDir, purgeEndedTripFiles } from '../src/services/attachments';
import { runMaintenance } from '../src/services/maintenance';
import { purgeTripPhotos, tripPhotosDir } from '../src/services/tripPhotos';

/** 2026-12-30 전수검사 묶음 1 (데이터 안전) — 서버가 필요 이상으로 지우거나 되살리지 않는지 */
const NOW = new Date('2026-12-30T00:00:00Z');
const F1 = '01900000-0000-7000-8000-0000000000f1';
let db: Db;
let dataDir = '';

const user = (id: string) =>
  db.prepare("INSERT INTO users (id, nickname, created_at) VALUES (?, ?, 'x')").run(id, id);
const member = (id: string, role: string) =>
  db
    .prepare("INSERT INTO trip_members (trip_id, user_id, role, created_at) VALUES ('t', ?, ?, ?)")
    .run(id, role, '2026-01-01');
const record = (table: string, id: string, owner: string, data: object, deletedAt?: string) =>
  db
    .prepare(
      'INSERT INTO records (table_name, id, trip_id, owner_user_id, data_json, updated_at, deleted_at, rev) VALUES (?, ?, ?, ?, ?, ?, ?, 1)',
    )
    .run(
      table,
      id,
      table === 'savedPlaces' ? null : 't',
      owner,
      JSON.stringify({ id, updatedAt: 'x', ...data, ...(deletedAt ? { deletedAt } : {}) }),
      'x',
      deletedAt ?? null,
    );
const attach = (owner: string) => {
  db.prepare(
    "INSERT INTO attachments (id, trip_id, booking_id, owner_user_id, name, mime, size, created_at) VALUES (?, 't', 'b', ?, 'a.pdf', 'application/pdf', 4, 'x')",
  ).run(F1, owner);
  writeFileSync(join(attachmentsDir(dataDir), F1), '%PDF');
};
const owners = () =>
  Object.fromEntries(
    (
      db.prepare('SELECT id, owner_user_id AS o FROM records').all() as { id: string; o: string }[]
    ).map((r) => [r.id, r.o]),
  );
const purgedIds = () =>
  (db.prepare('SELECT id FROM purged_attachments').all() as { id: string }[]).map((r) => r.id);

beforeEach(() => {
  dataDir = mkdtempSync(join(tmpdir(), 'tp-safe-'));
  db = openDb(':memory:');
  for (const u of ['A', 'B', 'C']) user(u);
});
afterEach(() => {
  db.close();
  rmSync(dataDir, { recursive: true, force: true });
});

describe('계정 지우기', () => {
  it('관리자 삭제도 탈퇴와 같게: 함께 쓰던 여행은 편집 일행에게 넘긴다', () => {
    member('A', 'owner');
    member('B', 'editor');
    record('trips', 't', 'A', { title: '도쿄' });
    record('items', 'i-a', 'A', {});
    record('items', 'i-b', 'B', {});
    attach('A');
    deleteUserAccount(db, attachmentsDir(dataDir), 'A', NOW);
    expect(owners()).toEqual({ t: 'B', 'i-a': 'B', 'i-b': 'B' });
    expect(existsSync(join(dataDir, 'attachments', F1))).toBe(false);
    expect(db.prepare('SELECT action, target FROM audit_log').all()).toEqual([
      { action: 'admin_delete_user', target: 'A' },
    ]);
  });

  it('탈퇴한 사람이 올린 문서는 정리한 id로 남긴다 — 일행 기기의 사본을 지우지 않게', () => {
    member('A', 'owner');
    member('B', 'editor');
    record('trips', 't', 'A', {});
    attach('B');
    deleteUserData(db, 'B');
    expect(purgedIds()).toEqual([F1]);
  });

  it('보기 일행만 남아 여행을 정리할 때 그 사람의 기록 주인은 바꾸지 않는다', () => {
    member('A', 'owner');
    member('B', 'viewer');
    member('C', 'viewer');
    record('trips', 't', 'A', {});
    record('dayNotes', 'n-c', 'C', { text: '나만 보는 글' });
    deleteUserData(db, 'A');
    expect(owners()).toEqual({ t: 'B', 'n-c': 'C' });
  });
});

describe('관리자 도구', () => {
  it('한 여행의 문서를 지워도 정리한 id를 남긴다', () => {
    record('trips', 't', 'A', {});
    attach('A');
    expect(deleteTripFiles(db, attachmentsDir(dataDir), 't', NOW)).toBe(1);
    expect(purgedIds()).toEqual([F1]);
    expect(existsSync(join(dataDir, 'attachments', F1))).toBe(false);
  });

  it('제목에 [샘플]을 쓴 사용자 여행은 샘플 지우기에 걸리지 않는다', () => {
    record('trips', 't', 'A', { title: '[샘플] 내가 만든 여행' });
    record('trips', 's', 'A', { title: '[샘플] 제주', sample: true });
    db.prepare("UPDATE records SET trip_id = 's' WHERE id = 's'").run();
    record('savedPlaces', 'p-mine', 'A', { memo: '[샘플]' });
    record('savedPlaces', 'p-sample', 'A', { memo: '[샘플]', sample: true });
    expect(deleteSampleData(db, { dryRun: true }).left).toBe(2);
    expect(deleteSampleData(db, { dryRun: false }).left).toBe(2);
    const gone = db
      .prepare('SELECT id FROM records WHERE deleted_at IS NOT NULL ORDER BY id')
      .all();
    expect(gone).toEqual([{ id: 'p-sample' }, { id: 's' }]);
  });
});

describe('지운 여행은 7일 안에 되살릴 수 있다', () => {
  const days = (n: number) => new Date(NOW.getTime() - n * 86_400_000).toISOString();
  it.each([
    [6, 0],
    [8, 1],
  ])('지운 지 %i일 → 문서·공유 사진 %i개 정리', (ago, n) => {
    member('A', 'owner');
    record('trips', 't', 'A', { endDate: '2099-01-01', timezone: 'Asia/Seoul' }, days(ago));
    attach('A');
    db.prepare(
      "INSERT INTO trip_photos (id, trip_id, item_id, owner_user_id, size, created_at) VALUES (?, 't', 'i', 'A', 1, 'x')",
    ).run(F1);
    writeFileSync(join(tripPhotosDir(dataDir), F1), 'x');
    expect(purgeEndedTripFiles(db, attachmentsDir(dataDir), NOW)).toBe(n);
    expect(purgeTripPhotos(db, tripPhotosDir(dataDir), NOW)).toBe(n);
  });

  it('공유한 준비물의 삭제 표시는 내용을 비운 뒤에도 일행에게 내려간다', () => {
    member('A', 'owner');
    member('B', 'editor');
    record('trips', 't', 'A', {});
    record('checklistItems', 'c', 'A', { text: '충전기', shared: true, sharedAt: 'x' }, days(8));
    runMaintenance(db, NOW.getTime());
    const got = syncRepo(db)
      .pull('B', 0, 100)
      .changes.find((c) => c.record.id === 'c');
    expect(got?.record).toMatchObject({ deletedAt: days(8), purged: 1 });
    expect(got?.record).not.toHaveProperty('text');
  });
});

it('복구한 DB는 순번을 크게 올린다 — 백업 뒤까지 받았던 기기도 새 변경을 받게', () => {
  const live = join(dataDir, 'live');
  const file = openDb(live);
  file.prepare("UPDATE counters SET value = 50 WHERE name = 'rev'").run();
  const key = 'k'.repeat(20);
  const { saved } = runBackup({ dataDir: live, key, dirs: [join(dataDir, 'disk')] });
  file.close();
  const target = join(dataDir, 'restored.sqlite');
  runRestore(saved[0]!, target, key, NOW);
  const restored = new DatabaseSync(target, { readOnly: true });
  const { value } = restored.prepare("SELECT value FROM counters WHERE name = 'rev'").get() as {
    value: number;
  };
  restored.close();
  expect(value).toBeGreaterThanOrEqual(1_000_050);
  expect(value).toBeGreaterThanOrEqual(NOW.getTime() / 1000);
});

describe('보류 결정 적용 (2026-12-30)', () => {
  const T = '01900000-0000-7000-8000-000000000001';
  const I = '01900000-0000-7000-8000-000000000002';
  const at = '2026-12-01T00:00:00.000Z';
  const trip = (extra: object = {}) => ({
    table: 'trips' as const,
    record: {
      id: T,
      title: '도쿄',
      destinations: [],
      startDate: '2099-01-01',
      endDate: '2099-01-03',
      timezone: 'Asia/Tokyo',
      cover: {},
      createdAt: at,
      updatedAt: at,
      ...extra,
    },
  });
  const item = (extra: object = {}) => ({
    table: 'items' as const,
    record: {
      id: I,
      tripId: T,
      date: '2099-01-01',
      order: 'a0',
      kind: 'place',
      title: '센소지',
      createdAt: at,
      updatedAt: at,
      ...extra,
    },
  });
  const one = (sql: string) => db.prepare(sql).get() as Record<string, unknown>;

  it('삭제를 못 본 기기의 수정은 삭제에 지고, 진 내용은 보관한다', () => {
    const repo = syncRepo(db);
    const [, i] = repo.push('A', [
      { ...trip(), baseRev: null },
      { ...item(), baseRev: null },
    ]).applied;
    const del = repo.push('A', [{ ...item({ deletedAt: at }), baseRev: i!.rev }]).applied[0]!;
    const late = repo.push('A', [{ ...item({ memo: '늦은 수정' }), baseRev: i!.rev }]);
    expect(late.applied).toEqual([]);
    expect(late.rejected[0]).toMatchObject({
      reason: 'deleted',
      current: { id: I, deletedAt: at, rev: del.rev },
    });
    expect(String(one('SELECT losing_data_json AS d FROM conflicts').d)).toContain('늦은 수정');
    // 지운 것을 본 기기가 되살리는 것은 된다. 백업에서 새로 넣는 것(baseRev 없음)도
    expect(repo.push('A', [{ ...item(), baseRev: del.rev }]).applied).toHaveLength(1);
    repo.push('A', [{ ...item({ deletedAt: at }), baseRev: del.rev + 1 }]);
    expect(repo.push('A', [{ ...item(), baseRev: null }]).applied).toHaveLength(1);
  });

  it('거부할 때 지금 서버 내용은 볼 수 있는 사람에게만 준다', () => {
    const repo = syncRepo(db);
    repo.push('A', [
      { ...trip(), baseRev: null },
      { ...item({ memo: '비밀' }), baseRev: null },
    ]);
    db.prepare(
      "INSERT INTO trip_members (trip_id, user_id, role, created_at) VALUES (?, 'B', 'viewer', 'x')",
    ).run(T);
    const edit = [{ ...item({ title: '바꿈' }), baseRev: 2 }];
    expect(repo.push('B', edit).rejected[0]).toMatchObject({
      reason: 'forbidden',
      current: { title: '센소지' },
    });
    const outsider = repo.push('C', [
      ...edit,
      { ...trip({ title: 'x' }), baseRev: 1 },
      { table: 'items', record: { id: I }, baseRev: 1 },
    ]);
    expect(outsider.rejected).toHaveLength(3);
    expect(JSON.stringify(outsider)).not.toContain('비밀');
    expect(outsider.rejected.every((r) => !('current' in r))).toBe(true);
  });

  it('일행의 나만 보는 준비물·내 기록은 거부 응답으로도 내려주지 않는다', () => {
    const repo = syncRepo(db);
    repo.push('A', [{ ...trip(), baseRev: null }]);
    db.prepare(
      "INSERT INTO trip_members (trip_id, user_id, role, created_at) VALUES (?, 'B', 'editor', 'x')",
    ).run(T);
    const note = {
      table: 'dayNotes' as const,
      record: {
        id: I,
        tripId: T,
        date: '2099-01-01',
        text: '속마음',
        createdAt: at,
        updatedAt: at,
      },
      baseRev: null,
    };
    expect(repo.push('A', [note]).applied).toHaveLength(1);
    const packing = {
      table: 'checklistItems' as const,
      record: {
        id: F1,
        tripId: T,
        list: 'packing',
        text: '몰래 선물',
        checked: false,
        order: 'a0',
        createdAt: at,
        updatedAt: at,
      },
      baseRev: null,
    };
    expect(repo.push('A', [packing]).applied).toHaveLength(1);
    const r = repo.push('B', [note, packing]);
    expect(r.rejected).toHaveLength(2);
    expect(r.rejected.every((x) => !('current' in x))).toBe(true);
  });

  it('7일은 지운 기기의 시계가 아니라 서버가 삭제를 받은 때부터 센다', () => {
    const repo = syncRepo(db);
    const [, i] = repo.push('A', [
      { ...trip(), baseRev: null },
      { ...item(), baseRev: null },
    ]).applied;
    // 한 달 전에 오프라인에서 지운 것이 방금 도착
    repo.push('A', [{ ...item({ deletedAt: '2026-11-01T00:00:00.000Z' }), baseRev: i!.rev }]);
    expect(runMaintenance(db)).toMatchObject({ deletedContent: 0 });
    expect(repo.pull('A', 0, 10).changes.at(-1)!.record.deletedSeenAt).toBeTypeOf('string');
    expect(runMaintenance(db, Date.now() + 8 * 86_400_000)).toMatchObject({ deletedContent: 1 });
  });

  it('충돌에서 진 내용은 30일 뒤와 탈퇴 때 지운다', () => {
    const put = (id: string, by: string, created: string) =>
      db
        .prepare(
          "INSERT INTO conflicts (table_name, record_id, user_id, losing_data_json, created_at) VALUES ('items', ?, ?, '{}', ?)",
        )
        .run(id, by, created);
    member('B', 'owner');
    member('A', 'editor');
    record('items', 'i-a', 'A', {});
    record('items', 'i-b', 'B', {});
    put('i-b', 'B', '2026-11-01T00:00:00.000Z');
    put('i-b', 'B', '2026-12-29T00:00:00.000Z');
    put('i-b', 'A', '2026-12-29T00:00:00.000Z');
    put('i-a', 'B', '2026-12-29T00:00:00.000Z');
    expect(runMaintenance(db, NOW.getTime())).toMatchObject({ oldConflicts: 1 });
    deleteUserData(db, 'A');
    expect(db.prepare('SELECT record_id AS r, user_id AS u FROM conflicts').all()).toEqual([
      { r: 'i-b', u: 'B' },
    ]);
  });

  it('공유를 끈 준비물은 새 주인에게 넘기지 않는다', () => {
    member('A', 'owner');
    member('B', 'editor');
    record('checklistItems', 'on', 'A', { shared: true, sharedAt: 'x' });
    record('checklistItems', 'off', 'A', { shared: false, sharedAt: 'x' });
    deleteUserData(db, 'A');
    expect(owners()).toEqual({ on: 'B' });
  });

  it('백업으로 되돌린 서버는 기기에 알린다', () => {
    expect(syncRepo(db).pull('A', 0, 10)).not.toHaveProperty('restoredAt');
    const key = 'k'.repeat(16);
    const src = openDb(dataDir);
    src.close();
    const { saved } = runBackup({ dataDir, key, dirs: [join(dataDir, 'b')], now: NOW });
    const target = join(dataDir, 'new', 'trippocket.sqlite');
    runRestore(saved[0]!, target, key, NOW);
    const back = openDb(join(dataDir, 'new'));
    expect(syncRepo(back).pull('A', 0, 10).restoredAt).toBe(NOW.getTime());
    back.close();
  });
});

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

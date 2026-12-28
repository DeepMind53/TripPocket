import type { FastifyInstance } from 'fastify';
import { buildApp, PROXY_HEADER } from '../src/app';
import { createSession } from '../src/auth/session';
import { loadConfig } from '../src/config';
import { openDb, type Db } from '../src/db/database';

const SECRET = 's'.repeat(40);
const ORIGIN = 'https://a.dev';
const config = loadConfig({ NODE_ENV: 'test', WEB_ORIGIN: ORIGIN, PROXY_SECRET: SECRET });
const T = '2026-10-23T00:00:00.000Z';
const TRIP = '00000000-0000-7000-8000-000000000001';
const ITEM = '00000000-0000-7000-8000-000000000002';

let db: Db;
let app: FastifyInstance;
const sid: Record<string, string> = {};
const call = (who: string, method: 'GET' | 'POST' | 'DELETE', url: string, payload?: object) =>
  app.inject({
    method,
    url,
    headers: { [PROXY_HEADER]: SECRET, origin: ORIGIN, cookie: `__Host-sid=${sid[who]}` },
    ...(payload ? { payload } : {}),
  });

beforeEach(async () => {
  db = openDb(':memory:');
  app = await buildApp(config, db);
  for (const n of ['A', 'B', 'C']) {
    db.prepare('INSERT INTO users (id, nickname, created_at) VALUES (?, ?, ?)').run(`u-${n}`, n, T);
    sid[n] = createSession(db, `u-${n}`, 't');
  }
  const trip = {
    id: TRIP,
    title: '도쿄',
    destinations: [],
    startDate: '2026-11-01',
    endDate: '2026-11-02',
    timezone: 'Asia/Tokyo',
    cover: {},
    createdAt: T,
    updatedAt: T,
  };
  const item = {
    id: ITEM,
    tripId: TRIP,
    date: '2026-11-01',
    order: 'a0',
    kind: 'place',
    title: '센소지',
    createdAt: T,
    updatedAt: T,
  };
  const res = await call('A', 'POST', '/api/sync/push', {
    changes: [
      { table: 'trips', baseRev: null, record: trip },
      { table: 'items', baseRev: null, record: item },
    ],
  });
  expect(res.json().applied).toHaveLength(2);
});
afterEach(async () => {
  await app.close();
  db.close();
});

const join = (user: string, role: string, at: string) =>
  db
    .prepare('INSERT INTO trip_members (trip_id, user_id, role, created_at) VALUES (?, ?, ?, ?)')
    .run(TRIP, user, role, at);

it('주인이 탈퇴하면 먼저 들어온 편집 일행이 새 주인, 안내는 한 번 (docs/35 A7)', async () => {
  join('u-C', 'editor', '2026-10-25T00:00:00Z');
  join('u-B', 'editor', '2026-10-24T00:00:00Z');
  expect((await call('A', 'DELETE', '/api/me')).statusCode).toBe(200);
  const pull = (await call('B', 'GET', '/api/sync/pull?since=0')).json();
  expect(pull.roles[TRIP]).toBe('owner');
  expect(pull.changes.map((c: { table: string }) => c.table).sort()).toEqual(['items', 'trips']);
  expect(pull.notices).toEqual([{ kind: 'ownerLeft', tripId: TRIP, from: 'A' }]);
  expect((await call('B', 'GET', '/api/sync/pull?since=0')).json().notices).toBeUndefined();
  // 다른 편집 일행은 그대로 편집, 안내 없음
  const c = (await call('C', 'GET', '/api/sync/pull?since=0')).json();
  expect(c.roles[TRIP]).toBe('editor');
  expect(c.notices).toBeUndefined();
});

it('보기 일행만 있으면 여행을 삭제 표시로 내려보내 일행 기기에서도 정리', async () => {
  join('u-C', 'viewer', '2026-10-24T00:00:00Z');
  expect((await call('A', 'DELETE', '/api/me')).statusCode).toBe(200);
  const pull = (await call('C', 'GET', '/api/sync/pull?since=0')).json();
  const trip = pull.changes.find((ch: { table: string }) => ch.table === 'trips');
  expect(trip.record.deletedAt).toBeTruthy();
  expect(
    pull.changes.find((ch: { table: string }) => ch.table === 'items').record.deletedAt,
  ).toBeTruthy();
});

it('혼자 쓰던 여행은 탈퇴하면 지운다', async () => {
  expect((await call('A', 'DELETE', '/api/me')).statusCode).toBe(200);
  expect(db.prepare('SELECT COUNT(*) AS n FROM records').get()).toEqual({ n: 0 });
});

it('주인이 내보낸 멤버는 다음 받기에 "빠짐" 안내를 한 번 받는다 — 스스로 나가면 없음 (2026-12-16 점검 Q2)', async () => {
  join('u-B', 'editor', '2026-10-24T00:00:00Z');
  join('u-C', 'viewer', '2026-10-24T00:00:00Z');
  expect((await call('A', 'DELETE', `/api/trips/${TRIP}/members/u-B`)).statusCode).toBe(200);
  expect((await call('C', 'DELETE', `/api/trips/${TRIP}/members/u-C`)).statusCode).toBe(200);
  const b = (await call('B', 'GET', '/api/sync/pull?since=0')).json();
  expect(b.notices).toEqual([{ kind: 'removed', tripId: TRIP, from: 'A' }]);
  expect(b.roles[TRIP]).toBeUndefined();
  expect((await call('B', 'GET', '/api/sync/pull?since=0')).json().notices).toBeUndefined();
  expect((await call('C', 'GET', '/api/sync/pull?since=0')).json().notices).toBeUndefined();
});

it('내보낸 뒤 받기 전에 다시 들어왔으면 "빠짐" 안내는 버린다', async () => {
  join('u-B', 'editor', '2026-10-24T00:00:00Z');
  await call('A', 'DELETE', `/api/trips/${TRIP}/members/u-B`);
  join('u-B', 'editor', '2026-10-26T00:00:00Z');
  expect((await call('B', 'GET', '/api/sync/pull?since=0')).json().notices).toBeUndefined();
});

it('편집 일행이 탈퇴해도 내 여행에 넣어 준 일정은 남는다 — 나간 뒤 탈퇴해도, 그 사람 개인 기록은 지운다 (2026-12-28)', async () => {
  join('u-B', 'editor', '2026-10-24T00:00:00Z');
  const id = (n: number) => `00000000-0000-7000-8000-00000000001${n}`;
  const base = { tripId: TRIP, createdAt: T, updatedAt: T };
  const pack = { ...base, list: 'packing', checked: false, order: 'a0' };
  const res = await call('B', 'POST', '/api/sync/push', {
    changes: [
      {
        table: 'items',
        baseRev: null,
        record: { ...base, id: id(1), date: null, order: 'a1', kind: 'place', title: 'B의 일정' },
      },
      {
        table: 'checklistItems',
        baseRev: null,
        record: { ...pack, id: id(2), text: '나만', shared: false, sharedAt: T },
      },
      {
        table: 'checklistItems',
        baseRev: null,
        record: { ...pack, id: id(3), text: '같이', shared: true, sharedAt: T },
      },
    ],
  });
  expect(res.json().applied).toHaveLength(3);
  expect((await call('B', 'DELETE', `/api/trips/${TRIP}/members/u-B`)).statusCode).toBe(200);
  expect((await call('B', 'DELETE', '/api/me')).statusCode).toBe(200);
  const ids = (await call('A', 'GET', '/api/sync/pull?since=0'))
    .json()
    .changes.map((c: { record: { id: string } }) => c.record.id);
  expect(ids).toContain(id(1));
  expect(ids).toContain(id(3));
  expect(db.prepare('SELECT 1 FROM records WHERE id = ?').get(id(2))).toBeUndefined();
});

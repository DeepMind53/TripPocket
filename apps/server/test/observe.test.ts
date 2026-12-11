import type { FastifyInstance } from 'fastify';
import { buildApp, PROXY_HEADER } from '../src/app';
import { createSession } from '../src/auth/session';
import { loadConfig } from '../src/config';
import { openDb, type Db } from '../src/db/database';
import { observeRepo, OBSERVE_KEEP_DAYS } from '../src/repositories/observeRepo';

/** 관찰 대상 사용 기록 (ADR-0015): 관리자가 고른 사람만, 관리자만 본다 */
const SECRET = 's'.repeat(40);
const ORIGIN = 'https://a.dev';
const config = loadConfig({ NODE_ENV: 'test', WEB_ORIGIN: ORIGIN, PROXY_SECRET: SECRET });

let db: Db;
let app: FastifyInstance;
let admin: string;
let user: string;
let other: string;

beforeEach(async () => {
  db = openDb(':memory:');
  app = await buildApp(config, db);
  db.prepare(
    `INSERT INTO users (id, nickname, created_at, is_admin) VALUES
     ('a1', '관리자', '2026-10-01T00:00:00Z', 1),
     ('u1', '홍길동', '2026-10-02T00:00:00Z', 0),
     ('u2', '김철수', '2026-10-03T00:00:00Z', 0)`,
  ).run();
  admin = createSession(db, 'a1', 'Mozilla/5.0 (iPhone) Safari/604.1');
  user = createSession(db, 'u1', 'Mozilla/5.0 (Linux; Android 14) Chrome/130');
  other = createSession(db, 'u2', 'Mozilla/5.0 (Linux; Android 14) Chrome/130');
});
afterEach(async () => {
  await app.close();
  db.close();
});

const call = (method: 'GET' | 'POST', url: string, sid?: string, payload?: object) =>
  app.inject({
    method,
    url,
    headers: {
      [PROXY_HEADER]: SECRET,
      origin: ORIGIN,
      ...(sid ? { cookie: `__Host-sid=${sid}` } : {}),
    },
    ...(payload ? { payload } : {}),
  });

const events = (userId: string) =>
  db
    .prepare(
      'SELECT kind, name, screen, ms, status FROM observe_events WHERE user_id = ? ORDER BY id',
    )
    .all(userId) as {
    kind: string;
    name: string;
    screen: string | null;
    ms: number | null;
    status: number | null;
  }[];

const sample = (t = Date.now()) => ({
  events: [
    { t, v: 'abcd1234', k: 'open', n: 'online' },
    { t: t + 1, v: 'abcd1234', k: 'screen', n: '/trips/:id' },
    { t: t + 2, v: 'abcd1234', k: 'tap', n: 'itinerary.add', s: '/trips/:id' },
    { t: t + 3, v: 'abcd1234', k: 'span', n: 'fg', ms: 60_000 },
  ],
});

describe('관찰 대상 사용 기록', () => {
  it('관찰 켜기·끄기·보기는 관리자만 (로그인 안 하면 401, 일반 사용자는 403)', async () => {
    expect(
      (await call('POST', '/api/admin/users/u1/observe', undefined, { on: true })).statusCode,
    ).toBe(401);
    expect((await call('POST', '/api/admin/users/u1/observe', user, { on: true })).statusCode).toBe(
      403,
    );
    expect((await call('GET', '/api/admin/observe', other)).statusCode).toBe(403);
    expect((await call('GET', '/api/admin/observe/u1', user)).statusCode).toBe(403);
    expect((await call('GET', '/api/admin/observe/u1/export', user)).statusCode).toBe(403);
    expect(
      (await call('POST', '/api/admin/users/zz/observe', admin, { on: true })).statusCode,
    ).toBe(404);
    expect(
      (await call('POST', '/api/admin/users/u1/observe', admin, { on: true })).statusCode,
    ).toBe(200);
    const list = await call('GET', '/api/admin/observe', admin);
    expect(list.json()).toMatchObject({ keepDays: OBSERVE_KEEP_DAYS, users: [{ id: 'u1' }] });
  });

  it('관찰 대상이 아닌 사람이 보낸 기록은 저장하지 않는다', async () => {
    const res = await call('POST', '/api/observe/events', other, sample());
    expect(res.json()).toEqual({ ok: true, observed: false });
    expect(events('u2')).toEqual([]);
    // /api/me에도 표시가 없다
    expect((await call('GET', '/api/me', other)).json().usageDetail).toBeUndefined();
  });

  it('관찰 대상은 앱 기록과 서버 요청이 사람별로 남고, 요약에 나온다', async () => {
    await call('POST', '/api/admin/users/u1/observe', admin, { on: true });
    expect((await call('GET', '/api/me', user)).json().usageDetail).toBe(true);
    const res = await call('POST', '/api/observe/events', user, sample());
    expect(res.json()).toEqual({ ok: true, observed: true });
    const ev = events('u1');
    expect(ev.filter((e) => e.kind !== 'api').map((e) => [e.kind, e.name])).toEqual([
      ['open', 'online'],
      ['screen', '/trips/:id'],
      ['tap', 'itinerary.add'],
      ['span', 'fg'],
    ]);
    // 서버 요청: 경로 패턴만 (기록 보내기 요청은 빼고)
    expect(ev.filter((e) => e.kind === 'api').map((e) => e.name)).toEqual(['GET /api/me']);
    // 다른 사람 기록은 섞이지 않는다
    expect(events('u2')).toEqual([]);

    const r = (await call('GET', '/api/admin/observe/u1?days=7', admin)).json();
    expect(r.user).toMatchObject({ id: 'u1', nickname: '홍길동' });
    expect(r.totals).toMatchObject({ visits: 1, activeMs: 60_000, taps: 1, screens: 1 });
    expect(r.taps[0]).toEqual({ name: '/trips/:id|itinerary.add', n: 1 });
    const exp = (await call('GET', '/api/admin/observe/u1/export', admin)).json();
    expect(exp.events.length).toBeGreaterThanOrEqual(4);
  });

  it('이상한 이름·종류·오래된 시각은 버린다 (입력값이 섞이지 않게)', async () => {
    await call('POST', '/api/admin/users/u1/observe', admin, { on: true });
    const t = Date.now();
    await call('POST', '/api/observe/events', user, {
      events: [
        { t, v: 'abcd1234', k: 'tap', n: '홍길동 여행' },
        { t, v: 'abcd1234', k: 'tap', n: '<script>' },
        { t, v: 'abcd1234', k: 'geo', n: 'x' },
        { t, v: 'ABCD', k: 'tap', n: 'ok' },
        { t: t - 30 * 86_400_000, v: 'abcd1234', k: 'tap', n: 'old' },
        { t, v: 'abcd1234', k: 'tap', n: 'other', s: '서울' },
        { t, v: 'abcd1234', k: 'tap', n: 'common.save', s: '/trips' },
      ],
    });
    expect(
      events('u1')
        .filter((e) => e.kind === 'tap')
        .map((e) => e.name),
    ).toEqual(['common.save']);
  });

  it('관찰을 끄면 모은 기록을 지우고 더 받지 않는다', async () => {
    await call('POST', '/api/admin/users/u1/observe', admin, { on: true });
    await call('POST', '/api/observe/events', user, sample());
    expect(events('u1').length).toBeGreaterThan(0);
    await call('POST', '/api/admin/users/u1/observe', admin, { on: false });
    expect(events('u1')).toEqual([]);
    expect((await call('GET', '/api/admin/observe/u1', admin)).statusCode).toBe(404);
    await call('POST', '/api/observe/events', user, sample());
    expect(events('u1')).toEqual([]);
  });

  it('탈퇴하면 기록도 함께 지워진다', async () => {
    await call('POST', '/api/admin/users/u1/observe', admin, { on: true });
    await call('POST', '/api/observe/events', user, sample());
    db.prepare("DELETE FROM users WHERE id = 'u1'").run();
    expect(events('u1')).toEqual([]);
  });

  it('90일이 지난 기록은 지운다', () => {
    const repo = observeRepo(db);
    db.prepare("UPDATE users SET observed_at = '2026-01-01T00:00:00Z' WHERE id = 'u1'").run();
    const old = new Date(Date.now() - (OBSERVE_KEEP_DAYS + 1) * 86_400_000).toISOString();
    repo.addMany('u1', [
      { at: old, visit: 'abcd1234', kind: 'tap', name: 'a', screen: null, ms: null, status: null },
      {
        at: new Date().toISOString(),
        visit: 'abcd1234',
        kind: 'tap',
        name: 'b',
        screen: null,
        ms: null,
        status: null,
      },
    ]);
    expect(events('u1').map((e) => e.name)).toEqual(['b']);
  });

  it('특이 행동: 1분 안에 요청이 몰리거나 한도에 자주 걸리면 표시', () => {
    const repo = observeRepo(db);
    db.prepare("UPDATE users SET observed_at = '2026-01-01T00:00:00Z' WHERE id = 'u1'").run();
    for (let i = 0; i < 65; i++)
      repo.addApi('u1', 'POST /api/places/search', i < 5 ? 429 : 200, 50);
    const codes = repo.report('u1', 7).flags.map((f) => f.code);
    expect(codes).toContain('burst');
    expect(codes).toContain('limit');
  });
});

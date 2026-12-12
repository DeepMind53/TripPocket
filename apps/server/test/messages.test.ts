import type { FastifyInstance } from 'fastify';
import { buildApp, PROXY_HEADER } from '../src/app';
import { createSession } from '../src/auth/session';
import { loadConfig } from '../src/config';
import { openDb, type Db } from '../src/db/database';
import { MESSAGE_KEEP_DAYS, MESSAGE_MAX, messagesRepo } from '../src/repositories/messagesRepo';

/** 관리자 메시지 (2026-12-12): 관리자만 보내고, 받은 사람만 보고 한 번 답한다 */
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
  admin = createSession(db, 'a1', 'test');
  user = createSession(db, 'u1', 'test');
  other = createSession(db, 'u2', 'test');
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

describe('관리자 메시지', () => {
  it('보내면 받은 사람의 /api/me에 수, 목록에 글 → 확인하면 사라지고 관리자 화면엔 읽은 시각', async () => {
    const sent = await call('POST', '/api/admin/users/u1/messages', admin, {
      body: '  안녕하세요  ',
    });
    expect(sent.statusCode).toBe(200);
    const id = sent.json().message.id as string;
    expect((await call('GET', '/api/me', user)).json().messages).toBe(1);
    expect((await call('GET', '/api/me', other)).json().messages).toBeUndefined();
    const mine = (await call('GET', '/api/me/messages', user)).json().messages;
    expect(mine).toEqual([{ id, body: '안녕하세요', createdAt: expect.any(String) }]);
    expect((await call('GET', '/api/me/messages', other)).json().messages).toEqual([]);

    expect((await call('POST', `/api/me/messages/${id}/read`, user)).statusCode).toBe(200);
    expect((await call('GET', '/api/me', user)).json().messages).toBeUndefined();
    const list = (await call('GET', '/api/admin/users/u1/messages', admin)).json().messages;
    expect(list[0]).toMatchObject({ id, body: '안녕하세요', reply: null });
    expect(list[0].readAt).toBeTruthy();
    expect(db.prepare("SELECT 1 FROM audit_log WHERE action = 'message_sent'").get()).toBeTruthy();
  });

  it('답장은 한 번, 받은 사람만', async () => {
    const id = (await call('POST', '/api/admin/users/u1/messages', admin, { body: '질문' })).json()
      .message.id as string;
    expect(
      (await call('POST', `/api/me/messages/${id}/reply`, other, { body: '남' })).statusCode,
    ).toBe(404);
    expect((await call('POST', `/api/me/messages/${id}/read`, other)).statusCode).toBe(404);
    expect(
      (await call('POST', `/api/me/messages/${id}/reply`, user, { body: '답' })).statusCode,
    ).toBe(200);
    expect(
      (await call('POST', `/api/me/messages/${id}/reply`, user, { body: '또' })).statusCode,
    ).toBe(409);
    const [m] = (await call('GET', '/api/admin/users/u1/messages', admin)).json().messages;
    expect(m).toMatchObject({ reply: '답' });
    expect(m.readAt).toBeTruthy();
  });

  it('권한: 로그인 안 함 401, 관리자 아님 403, 빈 글·긴 글 400, 없는 사람 404, 나에게 400', async () => {
    expect(
      (await call('POST', '/api/admin/users/u1/messages', undefined, { body: 'x' })).statusCode,
    ).toBe(401);
    expect(
      (await call('POST', '/api/admin/users/u2/messages', user, { body: 'x' })).statusCode,
    ).toBe(403);
    expect((await call('GET', '/api/admin/users/u2/messages', user)).statusCode).toBe(403);
    expect((await call('GET', '/api/me/messages')).statusCode).toBe(401);
    expect(
      (await call('POST', '/api/admin/users/u1/messages', admin, { body: '   ' })).statusCode,
    ).toBe(400);
    expect(
      (
        await call('POST', '/api/admin/users/u1/messages', admin, {
          body: 'a'.repeat(MESSAGE_MAX + 1),
        })
      ).statusCode,
    ).toBe(400);
    expect(
      (await call('POST', '/api/admin/users/nope/messages', admin, { body: 'x' })).statusCode,
    ).toBe(404);
    expect(
      (await call('POST', '/api/admin/users/a1/messages', admin, { body: 'x' })).statusCode,
    ).toBe(400);
  });

  it('90일 지나면 지우고, 계정을 지우면 함께 지운다', async () => {
    const repo = messagesRepo(db);
    repo.send('u1', '새 글');
    const old = new Date(Date.now() - (MESSAGE_KEEP_DAYS + 1) * 86_400_000).toISOString();
    db.prepare(
      "INSERT INTO admin_messages (id, user_id, body, created_at) VALUES ('old', 'u1', '옛 글', ?)",
    ).run(old);
    expect(
      messagesRepo(db)
        .listFor('u1')
        .map((m) => m.body),
    ).toEqual(['새 글']);
    db.prepare("DELETE FROM users WHERE id = 'u1'").run();
    expect(db.prepare('SELECT COUNT(*) AS n FROM admin_messages').get()).toEqual({ n: 0 });
  });
});

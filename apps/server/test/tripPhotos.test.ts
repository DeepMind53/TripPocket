import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { FastifyInstance } from 'fastify';
import { buildApp, PROXY_HEADER } from '../src/app';
import { createSession } from '../src/auth/session';
import { loadConfig } from '../src/config';
import { openDb, type Db } from '../src/db/database';
import { purgeTripPhotos, tripPhotosDir } from '../src/services/tripPhotos';

const SECRET = 's'.repeat(40);
const ORIGIN = 'https://a.dev';
const P1 = '01900000-0000-7000-8000-000000000001';
const P2 = '01900000-0000-7000-8000-000000000002';
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]);
let db: Db;
let app: FastifyInstance;
let dataDir = '';
const sid: Record<string, string> = {};

const record = (table: string, id: string, trip: string | null, data: object) =>
  db
    .prepare(
      'INSERT INTO records (table_name, id, trip_id, owner_user_id, data_json, updated_at, rev) VALUES (?, ?, ?, ?, ?, ?, 1)',
    )
    .run(table, id, trip, 'u-A', JSON.stringify(data), 'x');
const headers = (who: string, extra: Record<string, string> = {}) => ({
  [PROXY_HEADER]: SECRET,
  origin: ORIGIN,
  cookie: `__Host-sid=${sid[who]}`,
  ...extra,
});
const put = (who: string, id = P1, item = 'i1', body = JPEG) =>
  app.inject({
    method: 'PUT',
    url: `/api/trips/t/photos/${id}`,
    headers: headers(who, { 'content-type': 'image/jpeg', 'x-item-id': item }),
    payload: body,
  });
const req = (who: string, method: 'GET' | 'PATCH' | 'DELETE', url: string, payload?: object) =>
  app.inject({ method, url, headers: headers(who), ...(payload ? { payload } : {}) });

beforeEach(async () => {
  dataDir = mkdtempSync(join(tmpdir(), 'tp-photo-'));
  db = openDb(':memory:');
  app = await buildApp(
    loadConfig({ NODE_ENV: 'test', WEB_ORIGIN: ORIGIN, PROXY_SECRET: SECRET, DATA_DIR: dataDir }),
    db,
  );
  for (const [n, role] of [
    ['A', 'owner'],
    ['B', 'editor'],
    ['V', 'viewer'],
    ['X', null],
  ] as const) {
    db.prepare('INSERT INTO users (id, nickname, created_at) VALUES (?, ?, ?)').run(
      `u-${n}`,
      n === 'A' ? '하늘' : n,
      'x',
    );
    sid[n] = createSession(db, `u-${n}`, 't');
    if (role)
      db.prepare(
        "INSERT INTO trip_members (trip_id, user_id, role, created_at) VALUES ('t', ?, ?, 'x')",
      ).run(`u-${n}`, role);
  }
  record('trips', 't', null, { endDate: '2099-01-01', timezone: 'Asia/Seoul' });
  record('items', 'i1', 't', {});
  record('items', 'i2', 't', {});
});
afterEach(async () => {
  await app.close();
  db.close();
  rmSync(dataDir, { recursive: true, force: true });
});

describe('멤버와 공유한 사진 (ADR-0016)', () => {
  it('올리기·목록·받기 — 멤버만, 남은 못 봄, 이름은 닉네임', async () => {
    const up = await put('A');
    expect(up.statusCode).toBe(200);
    expect(up.json()).toMatchObject({ id: P1, itemId: 'i1', mine: true, owner: '하늘' });
    // 보기 멤버도 자기 사진은 공유할 수 있다
    expect((await put('V', P2)).statusCode).toBe(200);
    expect((await put('X', P2)).statusCode).toBe(404);
    const list = await req('B', 'GET', '/api/trips/t/photos');
    expect(list.json()).toMatchObject({ keepUntil: '2099-01-31' });
    expect(list.json().photos).toHaveLength(2);
    expect(list.json().photos[0]).toMatchObject({ mine: false, owner: '하늘' });
    expect((await req('X', 'GET', '/api/trips/t/photos')).statusCode).toBe(404);
    const img = await req('B', 'GET', `/api/trip-photos/${P1}`);
    expect(img.statusCode).toBe(200);
    expect(img.headers['content-type']).toBe('image/jpeg');
    expect((await req('X', 'GET', `/api/trip-photos/${P1}`)).statusCode).toBe(404);
  });

  it('JPEG가 아니거나 동기화 안 된 일정·남의 사진 id는 거절', async () => {
    const png = await app.inject({
      method: 'PUT',
      url: `/api/trips/t/photos/${P1}`,
      headers: headers('A', { 'content-type': 'image/jpeg', 'x-item-id': 'i1' }),
      payload: Buffer.from('<html>'),
    });
    expect(png.statusCode).toBe(415);
    expect((await put('A', P1, 'nope')).statusCode).toBe(409);
    expect((await put('A', 'x')).statusCode).toBe(400);
    await put('A');
    // B가 A의 사진 id로 덮어쓰기
    expect((await put('B', P1)).statusCode).toBe(400);
  });

  it('일정 바꾸기·지우기는 올린 사람만', async () => {
    await put('A');
    expect((await req('B', 'PATCH', `/api/trip-photos/${P1}`, { itemId: 'i2' })).statusCode).toBe(
      403,
    );
    expect((await req('B', 'DELETE', `/api/trip-photos/${P1}`)).statusCode).toBe(403);
    expect((await req('X', 'DELETE', `/api/trip-photos/${P1}`)).statusCode).toBe(404);
    const moved = await req('A', 'PATCH', `/api/trip-photos/${P1}`, { itemId: 'i2' });
    expect(moved.json()).toMatchObject({ itemId: 'i2' });
    expect((await req('A', 'PATCH', `/api/trip-photos/${P1}`, { itemId: 'zz' })).statusCode).toBe(
      409,
    );
    expect((await req('A', 'DELETE', `/api/trip-photos/${P1}`)).statusCode).toBe(200);
    expect(existsSync(join(dataDir, 'trip-photos', P1))).toBe(false);
    expect((await req('B', 'GET', '/api/trips/t/photos')).json().photos).toHaveLength(0);
  });

  it('여행 끝나고 30일이 지나면 올리기 거절·정리, 받기 안내 목록', async () => {
    await put('A');
    const keep = await req('B', 'GET', '/api/me/photo-keep');
    expect(keep.json().trips).toEqual([
      { tripId: 't', endDate: '2099-01-01', keepUntil: '2099-01-31', count: 1 },
    ]);
    expect((await req('X', 'GET', '/api/me/photo-keep')).json().trips).toEqual([]);
    const dir = tripPhotosDir(dataDir);
    writeFileSync(join(dir, P2), 'orphan');
    // 30일째(1.31)는 남고, 다음 날 지움
    expect(purgeTripPhotos(db, dir, new Date('2099-01-31T03:00:00Z'))).toBe(1);
    expect(existsSync(join(dir, P1))).toBe(true);
    expect(purgeTripPhotos(db, dir, new Date('2099-02-01T03:00:00Z'))).toBe(1);
    expect(existsSync(join(dir, P1))).toBe(false);
    db.prepare("UPDATE records SET data_json = ? WHERE id = 't'").run(
      JSON.stringify({ endDate: '2000-01-01', timezone: 'Asia/Seoul' }),
    );
    expect((await put('A')).statusCode).toBe(410);
  });

  it('여행에서 빠진 사람이 올린 사진은 정리 때 지운다', async () => {
    await put('B');
    db.prepare("DELETE FROM trip_members WHERE user_id = 'u-B'").run();
    expect(purgeTripPhotos(db, tripPhotosDir(dataDir))).toBe(1);
    expect((await req('A', 'GET', '/api/trips/t/photos')).json().photos).toHaveLength(0);
  });
});

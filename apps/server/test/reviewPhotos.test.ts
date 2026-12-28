import { existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { FastifyInstance } from 'fastify';
import { buildApp, PROXY_HEADER } from '../src/app';
import { createSession } from '../src/auth/session';
import { loadConfig } from '../src/config';
import { openDb, type Db } from '../src/db/database';
import { deleteUserData } from '../src/repositories/userDelete';
import { purgeReviewPhotos, reviewPhotosDir, stripJpegMeta } from '../src/services/reviewPhotos';

const SECRET = 's'.repeat(40);
const ORIGIN = 'https://a.dev';
const pid = (n: number) => `01900000-0000-7000-8000-00000000000${n}`;
const seg = (marker: number, text: string) => {
  const b = Buffer.from(text, 'latin1');
  return Buffer.concat([Buffer.from([0xff, marker, 0, b.length + 2]), b]);
};
const SOI = Buffer.from([0xff, 0xd8]);
const SCAN = Buffer.concat([seg(0xda, 'x'), Buffer.from([1, 2, 0xff, 0, 3, 0xff, 0xd9])]);
const JPEG = Buffer.concat([SOI, seg(0xe0, 'JFIF'), seg(0xe1, 'Exif GPS'), SCAN]);
const CLEAN = Buffer.concat([SOI, seg(0xe0, 'JFIF'), SCAN]);

let db: Db;
let app: FastifyInstance;
let dataDir = '';
const sid: Record<string, string> = {};

const call = (
  who: string | null,
  method: 'GET' | 'PUT' | 'POST' | 'DELETE',
  url: string,
  payload?: object | Buffer,
  extra: Record<string, string> = {},
) =>
  app.inject({
    method,
    url,
    headers: {
      [PROXY_HEADER]: SECRET,
      origin: ORIGIN,
      ...(who ? { cookie: `__Host-sid=${sid[who]}` } : {}),
      ...extra,
    },
    ...(payload ? { payload } : {}),
  });
const review = async (placeKey: string | null = 'k:123') =>
  (
    await call('A', 'PUT', '/api/reviews', {
      tripId: 't',
      itemId: 'i',
      kind: 'lodging',
      placeKey,
      placeName: '바다 호텔',
      ratings: { overall: 4 },
    })
  ).json().review.id as string;
const put = (who: string, reviewId: string, id = pid(1), body = JPEG) =>
  call(who, 'PUT', `/api/review-photos/${id}`, body, {
    'content-type': 'image/jpeg',
    'x-review-id': reviewId,
  });
const see = async (who: string | null, id = pid(1)) =>
  (await call(who, 'GET', `/api/review-photos/${id}`)).statusCode;

beforeEach(async () => {
  dataDir = mkdtempSync(join(tmpdir(), 'tp-review-photo-'));
  db = openDb(':memory:');
  app = await buildApp(
    loadConfig({ NODE_ENV: 'test', WEB_ORIGIN: ORIGIN, PROXY_SECRET: SECRET, DATA_DIR: dataDir }),
    db,
  );
  // A = 쓴 사람, B = 같은 여행 보기 전용, X = 남
  for (const n of ['A', 'B', 'X']) {
    db.prepare('INSERT INTO users (id, nickname, created_at) VALUES (?, ?, ?)').run(
      `u-${n}`,
      n,
      `2026-01-0${n.charCodeAt(0) % 9}`,
    );
    sid[n] = createSession(db, `u-${n}`, 't');
  }
  for (const [u, role] of [
    ['u-A', 'owner'],
    ['u-B', 'viewer'],
  ] as const)
    db.prepare(
      'INSERT INTO trip_members (trip_id, user_id, role, created_at) VALUES (?, ?, ?, ?)',
    ).run('t', u, role, 'x');
  const rec = db.prepare(
    'INSERT INTO records (table_name, id, trip_id, owner_user_id, data_json, updated_at, rev) VALUES (?, ?, ?, ?, ?, ?, 1)',
  );
  rec.run('trips', 't', null, 'u-A', '{"timezone":"Asia/Seoul"}', 'x');
  rec.run('items', 'i', 't', 'u-A', '{"date":"2020-01-01"}', 'x');
});
afterEach(async () => {
  await app.close();
  db.close();
  rmSync(dataDir, { recursive: true, force: true });
});

describe('후기 사진 (ADR-0017)', () => {
  it('촬영 정보는 지우고 저장, 장소에 연결된 후기는 남도 본다, 로그인 안 하면 못 본다', async () => {
    const id = await review();
    expect((await put('A', id)).statusCode).toBe(200);
    const got = await call('X', 'GET', `/api/review-photos/${pid(1)}`);
    expect(got.rawPayload.equals(CLEAN)).toBe(true);
    expect(await see(null)).toBe(401);
    // 여행 멤버가 아니어도 장소로 찾으면 후기와 사진
    const place = (await call('X', 'GET', '/api/reviews/place?key=k:123')).json();
    expect(place).toMatchObject({
      summary: { count: 1 },
      reviews: [{ mine: false, photos: [pid(1)] }],
    });
    const counts = await call('X', 'POST', '/api/reviews/places', { keys: ['k:123', 'k:9'] });
    expect(counts.json()).toEqual({ places: { 'k:123': { count: 1, overall: 4 } } });
  });

  it('인가: 남의 후기에 붙이기·빼기, 로그인 없이 요약 보기는 안 된다', async () => {
    const id = await review();
    expect((await put('X', id)).statusCode).toBe(404);
    expect((await put('B', id)).statusCode).toBe(404);
    await put('A', id);
    expect((await call('X', 'DELETE', `/api/review-photos/${pid(1)}`)).statusCode).toBe(404);
    expect(await see('X')).toBe(200);
    expect((await call(null, 'GET', '/api/reviews/place?key=k:123')).statusCode).toBe(401);
    expect((await call(null, 'POST', '/api/reviews/places', { keys: [] })).statusCode).toBe(401);
    expect((await call('X', 'GET', '/api/reviews/place?key=bad')).statusCode).toBe(400);
  });

  it('장소 연결 전 후기의 사진은 여행 멤버만, 운영자가 숨기면 아무도 못 본다', async () => {
    const id = await review(null);
    await put('A', id);
    expect([await see('A'), await see('B'), await see('X')]).toEqual([200, 200, 404]);
    await review('k:123');
    expect(await see('X')).toBe(200);
    db.prepare('UPDATE reviews SET hidden = 1 WHERE id = ?').run(id);
    expect([await see('A'), await see('X')]).toEqual([404, 404]);
    const counts = await call('X', 'POST', '/api/reviews/places', { keys: ['k:123'] });
    expect(counts.json()).toEqual({ places: {} });
  });

  it('5장까지, JPEG만. 후기를 지우면 사진 파일도 지운다', async () => {
    const id = await review();
    for (let n = 1; n <= 5; n++) expect((await put('A', id, pid(n))).statusCode).toBe(200);
    expect((await put('A', id, pid(6))).statusCode).toBe(507);
    // 같은 사진 다시 보내기는 된다
    expect((await put('A', id, pid(5))).statusCode).toBe(200);
    expect((await put('A', id, pid(5), Buffer.from('<html>'))).statusCode).toBe(415);
    await call('A', 'DELETE', `/api/review-photos/${pid(5)}`);
    expect(readdirSync(reviewPhotosDir(dataDir))).toHaveLength(4);
    await call('A', 'DELETE', `/api/reviews/${id}`);
    expect(readdirSync(reviewPhotosDir(dataDir))).toHaveLength(0);
    expect(db.prepare('SELECT COUNT(*) AS n FROM review_photos').get()).toEqual({ n: 0 });
  });

  it('탈퇴해도 후기와 사진은 남고 이름만 User#N (사용자 결정 2026-12-28)', async () => {
    await put('A', await review());
    deleteUserData(db, 'u-A');
    const dir = reviewPhotosDir(dataDir);
    writeFileSync(join(dir, pid(9)), 'x');
    // 정리는 주인 없는 파일만
    expect(purgeReviewPhotos(db, dir)).toBe(1);
    expect(existsSync(join(dir, pid(1)))).toBe(true);
    expect(await see('X')).toBe(200);
    const [r] = (await call('X', 'GET', '/api/reviews/place?key=k:123')).json().reviews;
    expect(r.author).toMatch(/^User#\d+$/);
    expect(r.photos).toEqual([pid(1)]);
  });

  it('JPEG 구조가 아니면 받지 않는다, 그림 뒤에 붙은 자료는 버린다', () => {
    expect(stripJpegMeta(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0xff, 0xff]))).toBeNull();
    expect(stripJpegMeta(Buffer.concat([JPEG, Buffer.from('extra')]))?.equals(CLEAN)).toBe(true);
  });
});

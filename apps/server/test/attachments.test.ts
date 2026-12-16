import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { FastifyInstance } from 'fastify';
import { buildApp, PROXY_HEADER } from '../src/app';
import { createSession } from '../src/auth/session';
import { loadConfig } from '../src/config';
import { openDb, type Db } from '../src/db/database';
import { purgeEndedTripFiles } from '../src/services/attachments';

const SECRET = 's'.repeat(40);
const ORIGIN = 'https://a.dev';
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

beforeEach(async () => {
  dataDir = mkdtempSync(join(tmpdir(), 'tp-att-'));
  db = openDb(':memory:');
  app = await buildApp(
    loadConfig({ NODE_ENV: 'test', WEB_ORIGIN: ORIGIN, PROXY_SECRET: SECRET, DATA_DIR: dataDir }),
    db,
  );
  for (const [n, role] of [
    ['A', 'owner'],
    ['V', 'viewer'],
    ['X', null],
  ] as const) {
    db.prepare('INSERT INTO users (id, nickname, created_at) VALUES (?, ?, ?)').run(
      `u-${n}`,
      n,
      'x',
    );
    sid[n] = createSession(db, `u-${n}`, 't');
    if (role)
      db.prepare(
        "INSERT INTO trip_members (trip_id, user_id, role, created_at) VALUES ('t', ?, ?, 'x')",
      ).run(`u-${n}`, role);
  }
  record('trips', 't', null, { endDate: '2099-01-01', timezone: 'Asia/Seoul' });
  record('bookings', 'b', 't', {});
  record('items', 'i', 't', {});
});
afterEach(async () => {
  await app.close();
  db.close();
  rmSync(dataDir, { recursive: true, force: true });
});

const upload = (who: string, body: Buffer, type = 'application/pdf') =>
  app.inject({
    method: 'POST',
    url: '/api/trips/t/bookings/b/attachments',
    headers: headers(who, {
      'content-type': type,
      'x-file-name': encodeURIComponent('이티켓.pdf'),
    }),
    payload: body,
  });

describe('예약 문서 (docs/20 G2)', () => {
  it('올리기·목록·받기·지우기 — 멤버만, 보기 전용은 올리기·지우기 불가, 남은 못 봄', async () => {
    const res = await upload('A', Buffer.from('%PDF-1.4 test'));
    expect(res.statusCode).toBe(200);
    const att = res.json() as { id: string; name: string; size: number };
    expect(att).toMatchObject({ name: '이티켓.pdf', size: 13 });
    expect((await upload('V', Buffer.from('x'))).statusCode).toBe(403);
    expect((await upload('X', Buffer.from('x'))).statusCode).toBe(404);
    const list = await app.inject({
      method: 'GET',
      url: '/api/trips/t/attachments',
      headers: headers('V'),
    });
    expect(list.json().attachments).toHaveLength(1);
    const file = await app.inject({
      method: 'GET',
      url: `/api/attachments/${att.id}`,
      headers: headers('V'),
    });
    expect(file.headers['content-type']).toBe('application/pdf');
    expect(file.body).toBe('%PDF-1.4 test');
    expect(
      (
        await app.inject({
          method: 'GET',
          url: `/api/attachments/${att.id}`,
          headers: headers('X'),
        })
      ).statusCode,
    ).toBe(404);
    expect(
      (
        await app.inject({
          method: 'DELETE',
          url: `/api/attachments/${att.id}`,
          headers: headers('V'),
        })
      ).statusCode,
    ).toBe(403);
    expect(
      (
        await app.inject({
          method: 'DELETE',
          url: `/api/attachments/${att.id}`,
          headers: headers('A'),
        })
      ).statusCode,
    ).toBe(200);
    expect(existsSync(join(dataDir, 'attachments', att.id))).toBe(false);
  });

  it('10MB 넘으면 거절, 허용 안 된 형식 거절, 끝난 여행은 받지 않음', async () => {
    expect((await upload('A', Buffer.alloc(10 * 1024 * 1024 + 1))).statusCode).toBe(413);
    expect((await upload('A', Buffer.from('x'), 'text/html')).statusCode).toBe(415);
    db.prepare("UPDATE records SET data_json = ? WHERE id = 't'").run(
      JSON.stringify({ endDate: '2020-01-01', timezone: 'Asia/Seoul' }),
    );
    expect((await upload('A', Buffer.from('%PDF-'))).json().error).toBe('trip_ended');
  });

  it('여행이 끝나면 서버 문서를 지운다 (기기에만 남음)', async () => {
    const att = (await upload('A', Buffer.from('%PDF-'))).json() as { id: string };
    expect(
      purgeEndedTripFiles(db, join(dataDir, 'attachments'), new Date('2026-10-25T00:00:00Z')),
    ).toBe(0);
    db.prepare("UPDATE records SET data_json = ? WHERE id = 't'").run(
      JSON.stringify({ endDate: '2026-10-24', timezone: 'Asia/Seoul' }),
    );
    expect(
      purgeEndedTripFiles(db, join(dataDir, 'attachments'), new Date('2026-10-25T00:00:00Z')),
    ).toBe(1);
    expect(existsSync(join(dataDir, 'attachments', att.id))).toBe(false);
    expect(db.prepare('SELECT COUNT(*) n FROM attachments').get()).toEqual({ n: 0 });
    // 정리한 id는 목록에 purged로 (날짜를 늘려 다시 열려도 기기가 받아 둔 문서를 지우지 않게, F06)
    db.prepare("UPDATE records SET data_json = ? WHERE id = 't'").run(
      JSON.stringify({ endDate: '2099-01-01', timezone: 'Asia/Seoul' }),
    );
    const list = await app.inject({
      method: 'GET',
      url: '/api/trips/t/attachments',
      headers: headers('A'),
    });
    expect(list.json()).toEqual({ attachments: [], purged: [att.id] });
  });
});

describe('문서 용량·이름 바꾸기 (2026-11-04)', () => {
  const fake = (id: string, trip: string, owner: string, size: number) =>
    db
      .prepare(
        `INSERT INTO attachments (id, trip_id, booking_id, owner_user_id, name, mime, size, created_at)
         VALUES (?, ?, 'b', ?, 'f', 'application/pdf', ?, 'x')`,
      )
      .run(id, trip, owner, size);
  const MB = 1024 * 1024;

  it('개수 제한은 없고, 여행 250MB·계정 500MB를 넘으면 507 — 지워지면 다시 올릴 수 있다', async () => {
    for (let i = 0; i < 12; i++)
      expect((await upload('A', Buffer.from(`%PDF- ${i}`))).statusCode).toBe(200);
    fake('00000000-0000-0000-0000-000000000001', 't', 'u-A', 250 * MB);
    const full = await upload('A', Buffer.from('%PDF- x'));
    expect(full.statusCode).toBe(507);
    expect(full.json()).toEqual({ error: 'quota_trip' });
    db.prepare("DELETE FROM attachments WHERE id = '00000000-0000-0000-0000-000000000001'").run();
    // 다른 여행 문서로 계정 500MB가 찼을 때
    fake('00000000-0000-0000-0000-000000000002', 'other', 'u-A', 500 * MB);
    expect((await upload('A', Buffer.from('%PDF- y'))).json()).toEqual({ error: 'quota_user' });
    db.prepare("DELETE FROM attachments WHERE id = '00000000-0000-0000-0000-000000000002'").run();
    expect((await upload('A', Buffer.from('%PDF- z'))).statusCode).toBe(200);
  });

  it('이름 바꾸기: 편집 멤버만, 보기 전용·남은 안 됨', async () => {
    const att = (await upload('A', Buffer.from('%PDF-'))).json() as { id: string };
    const rename = (who: string, name: string) =>
      app.inject({
        method: 'PATCH',
        url: `/api/attachments/${att.id}`,
        headers: headers(who),
        payload: { name },
      });
    expect((await rename('V', 'x')).statusCode).toBe(403);
    expect((await rename('X', 'x')).statusCode).toBe(404);
    expect((await rename('A', '  ')).statusCode).toBe(400);
    expect((await rename('A', '입장권.pdf')).json()).toMatchObject({ name: '입장권.pdf' });
  });

  it('서버 저장 용량: 내 문서 합·한도·곧 지워질 양·여행별', async () => {
    record('trips', 'soon', null, {
      title: '오사카',
      endDate: '2026-11-05',
      timezone: 'Asia/Seoul',
    });
    db.prepare(
      "INSERT INTO trip_members (trip_id, user_id, role, created_at) VALUES ('soon', 'u-A', 'owner', 'x')",
    ).run();
    fake('00000000-0000-0000-0000-000000000003', 't', 'u-A', 10 * MB);
    fake('00000000-0000-0000-0000-000000000004', 'soon', 'u-A', 4 * MB);
    fake('00000000-0000-0000-0000-000000000005', 't', 'u-V', 1 * MB);
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-04T03:00:00Z'));
    try {
      const r = await app.inject({ method: 'GET', url: '/api/me/storage', headers: headers('A') });
      const s = r.json() as {
        used: number;
        expiring: number;
        limit: number;
        trips: { tripId: string; used: number; expiring: number; mine: number; limit: number }[];
      };
      expect(s).toMatchObject({ used: 14 * MB, expiring: 4 * MB, limit: 500 * MB });
      expect(s.trips.find((x) => x.tripId === 't')).toMatchObject({
        used: 11 * MB,
        mine: 10 * MB,
        expiring: 0,
        limit: 250 * MB,
      });
      expect(s.trips.find((x) => x.tripId === 'soon')).toMatchObject({
        used: 4 * MB,
        expiring: 4 * MB,
      });
      expect(
        (
          await app.inject({
            method: 'GET',
            url: '/api/me/storage',
            headers: { [PROXY_HEADER]: SECRET, origin: ORIGIN },
          })
        ).statusCode,
      ).toBe(401);
    } finally {
      vi.useRealTimers();
    }
  });

  it('일정 메모 사진·문서 (2026-12-03): 같은 규칙 — 멤버만, 보기 전용·남 거절, 없는 일정은 409', async () => {
    const up = (who: string, item = 'i') =>
      app.inject({
        method: 'POST',
        url: `/api/trips/t/items/${item}/attachments`,
        headers: headers(who, {
          'content-type': 'image/jpeg',
          'x-file-name': encodeURIComponent('메뉴.jpg'),
        }),
        payload: Buffer.from([0xff, 0xd8, 0xff, 0xe0]),
      });
    const res = await up('A');
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ bookingId: 'item:i', name: '메뉴.jpg' });
    expect((await up('V')).statusCode).toBe(403);
    expect((await up('X')).statusCode).toBe(404);
    expect((await up('A', 'nope')).statusCode).toBe(409);
    // 다른 여행의 일정 id로는 못 붙인다
    record('items', 'other', 'elsewhere', {});
    expect((await up('A', 'other')).statusCode).toBe(409);
    const list = await app.inject({
      method: 'GET',
      url: '/api/trips/t/attachments',
      headers: headers('V'),
    });
    expect((list.json() as { attachments: { bookingId: string }[] }).attachments).toEqual([
      expect.objectContaining({ bookingId: 'item:i' }),
    ]);
  });

  it('다른 여행 문서의 id로 올리면 거절 — 남의 파일을 덮어쓰지 못하고 정보도 받지 못함 (인가)', async () => {
    const victim = '00000000-0000-0000-0000-0000000000aa';
    record('trips', 't2', null, { endDate: '2099-01-01', timezone: 'Asia/Seoul' });
    record('bookings', 'b2', 't2', {});
    db.prepare(
      "INSERT INTO trip_members (trip_id, user_id, role, created_at) VALUES ('t2', 'u-X', 'owner', 'x')",
    ).run();
    const own = await app.inject({
      method: 'POST',
      url: '/api/trips/t2/bookings/b2/attachments',
      headers: headers('X', { 'content-type': 'application/pdf', 'x-attachment-id': victim }),
      payload: Buffer.from('%PDF- secret'),
    });
    expect(own.statusCode).toBe(200);
    // A는 자기 여행(t)으로 X의 문서 id를 보낸다
    const res = await app.inject({
      method: 'POST',
      url: '/api/trips/t/bookings/b/attachments',
      headers: headers('A', { 'content-type': 'application/pdf', 'x-attachment-id': victim }),
      payload: Buffer.from('%PDF- evil'),
    });
    expect(res.statusCode).toBe(400);
    expect(res.json()).toEqual({ error: 'bad_id' });
    const file = await app.inject({
      method: 'GET',
      url: `/api/attachments/${victim}`,
      headers: headers('X'),
    });
    expect(file.body).toBe('%PDF- secret');
    // 같은 여행·예약으로 다시 올리는 것(재시도)은 된다
    const retry = await app.inject({
      method: 'POST',
      url: '/api/trips/t2/bookings/b2/attachments',
      headers: headers('X', { 'content-type': 'application/pdf', 'x-attachment-id': victim }),
      payload: Buffer.from('%PDF- secret'),
    });
    expect(retry.statusCode).toBe(200);
  });

  it('같은 id로 다시 올리면 크기·형식을 새로 적고, 늘어난 만큼 용량을 다시 센다 (2026-12-16 F11)', async () => {
    const id = '00000000-0000-0000-0000-0000000000bb';
    const send = (body: Buffer, type: string) =>
      app.inject({
        method: 'POST',
        url: '/api/trips/t/bookings/b/attachments',
        headers: headers('A', { 'content-type': type, 'x-attachment-id': id }),
        payload: body,
      });
    expect((await send(Buffer.from('%PDF- small'), 'application/pdf')).statusCode).toBe(200);
    const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(2000)]);
    const res = await send(jpeg, 'image/jpeg');
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ size: jpeg.length });
    const file = await app.inject({
      method: 'GET',
      url: `/api/attachments/${id}`,
      headers: headers('A'),
    });
    expect(file.headers['content-type']).toContain('image/jpeg');
    // 여행 용량이 거의 찬 상태에서 같은 id를 더 큰 파일로 바꾸면 거절
    db.prepare(
      "INSERT INTO attachments (id, trip_id, booking_id, owner_user_id, name, mime, size, created_at) VALUES ('big', 't', 'b', 'u-A', 'x', 'application/pdf', ?, 'x')",
    ).run(250 * 1024 * 1024 - jpeg.length - 10);
    const bigger = Buffer.concat([jpeg, Buffer.alloc(100)]);
    expect((await send(bigger, 'image/jpeg')).json()).toEqual({ error: 'quota_trip' });
  });

  it('파일 형식이어도 올리기 경로가 아니면 기본 본문 상한(1MB)', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/sync/push',
      headers: headers('A', { 'content-type': 'image/jpeg' }),
      payload: Buffer.alloc(2 * 1024 * 1024),
    });
    expect(res.statusCode).toBe(413);
    // 올리기 경로는 그대로 10MB까지
    expect(
      (await upload('A', Buffer.concat([Buffer.from('%PDF--'), Buffer.alloc(5 * 1024 * 1024)])))
        .statusCode,
    ).toBe(200);
  });
});

describe('파일 내용 검사 (2026-12-12 보안 점검)', () => {
  it('형식 이름만 바꾼 파일(HTML·실행 파일)은 415로 거부한다', async () => {
    const { matchesSignature } = await import('../src/services/fileSignature');
    expect(
      matchesSignature('application/pdf', Buffer.from('<html><script>alert(1)</script>')),
    ).toBe(false);
    expect(matchesSignature('image/jpeg', Buffer.from('MZ\x90\x00 exe', 'latin1'))).toBe(false);
    expect(matchesSignature('image/png', Buffer.from('<svg onload=alert(1)>'))).toBe(false);
    expect(matchesSignature('image/jpeg', Buffer.from([0xff, 0xd8, 0xff, 0xe0]))).toBe(true);
    expect(matchesSignature('image/heic', Buffer.from('\0\0\0\x18ftypheic0000', 'latin1'))).toBe(
      true,
    );
    expect(matchesSignature('image/webp', Buffer.from('RIFF\0\0\0\0WEBPVP8 ', 'latin1'))).toBe(
      true,
    );
    expect(matchesSignature('text/html', Buffer.from('<html>'))).toBe(false);
  });
});

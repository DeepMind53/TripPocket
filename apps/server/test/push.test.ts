import type { FastifyInstance } from 'fastify';
import { buildApp, PROXY_HEADER } from '../src/app';
import { createSession } from '../src/auth/session';
import { loadConfig } from '../src/config';
import { openDb, type Db } from '../src/db/database';
import { markAlertsSent, planAlertPushes } from '../src/services/alertPush';
import { resetAlertCache } from '../src/services/alerts';
import { planPushes } from '../src/services/pushScheduler';

const SECRET = 's'.repeat(40);
const ORIGIN = 'https://a.dev';
let db: Db;
let app: FastifyInstance;
let sid = '';

const call = (method: 'GET' | 'PUT' | 'DELETE', url: string, payload?: object, auth = true) =>
  app.inject({
    method,
    url,
    headers: {
      [PROXY_HEADER]: SECRET,
      origin: ORIGIN,
      ...(auth ? { cookie: `__Host-sid=${sid}` } : {}),
    },
    ...(payload ? { payload } : {}),
  });
const record = (table: string, id: string, trip: string | null, data: object) =>
  db
    .prepare(
      'INSERT INTO records (table_name, id, trip_id, owner_user_id, data_json, updated_at, rev) VALUES (?, ?, ?, ?, ?, ?, 1)',
    )
    .run(table, id, trip, 'u', JSON.stringify(data), 'x');

beforeEach(async () => {
  db = openDb(':memory:');
  app = await buildApp(
    loadConfig({
      NODE_ENV: 'test',
      WEB_ORIGIN: ORIGIN,
      PROXY_SECRET: SECRET,
      VAPID_PUBLIC_KEY: 'pub-key-123',
    }),
    db,
  );
  db.prepare("INSERT INTO users (id, nickname, created_at) VALUES ('u', 'u', 'x')").run();
  sid = createSession(db, 'u', 't');
});
afterEach(async () => {
  await app.close();
  db.close();
});

const sub = {
  endpoint: 'https://fcm.googleapis.com/fcm/send/abc',
  keys: { p256dh: 'BKey_1234567890abc', auth: 'auth_123456789' },
};

describe('알림 (docs/20 G1)', () => {
  it('구독 등록·종류 바꾸기·끄기, 로그인 필요, 이상한 값 400', async () => {
    expect((await call('GET', '/api/push/key')).json()).toEqual({ key: 'pub-key-123' });
    expect((await call('PUT', '/api/push/subscription', sub, false)).statusCode).toBe(401);
    expect(
      (await call('PUT', '/api/push/subscription', { ...sub, endpoint: 'http://x' })).statusCode,
    ).toBe(400);
    const res = await call('PUT', '/api/push/subscription', { ...sub, prefs: { itemSoon: false } });
    expect(res.json().prefs).toEqual({
      departure: true,
      entry: true,
      itemSoon: false,
      sharing: true,
      alert: true,
      flight: true,
      docs: true,
    });
    await call('PUT', '/api/push/subscription', { ...sub, prefs: { itemSoon: true } });
    expect(db.prepare('SELECT COUNT(*) n FROM push_subscriptions').get()).toEqual({ n: 1 });
    await call('DELETE', '/api/push/subscription', { endpoint: sub.endpoint });
    expect(db.prepare('SELECT COUNT(*) n FROM push_subscriptions').get()).toEqual({ n: 0 });
  });

  it('보낼 알림 계산: 출발 하루 전·입국신고 기간(체크 안 한 것만)·30분 전 일정', async () => {
    await call('PUT', '/api/push/subscription', sub);
    db.prepare(
      "INSERT INTO trip_members (trip_id, user_id, role, created_at) VALUES ('t', 'u', 'owner', 'x')",
    ).run();
    // 지금 = 방콕 2026-10-31 10:40 → 내일 출발, TDAC(3일 전부터) 대상
    const now = new Date('2026-10-31T03:40:00Z');
    record('trips', 't', null, {
      id: 't',
      title: '방콕',
      startDate: '2026-11-01',
      endDate: '2026-11-03',
      timezone: 'Asia/Bangkok',
      destinations: [{ countryCode: 'TH' }],
    });
    let plan = planPushes(db, now);
    // 출발 전날이라 기한 알림이 한 번 더 (docs/35 B3)
    expect(plan.map((p) => p.key).sort()).toEqual([
      'dep:t:2026-11-01',
      'entry-last:t:TH:arrival',
      'entry:t:TH:arrival',
    ]);
    expect(plan.find((p) => p.kind === 'entry')?.msg).toMatchObject({
      title: '디지털 입국카드 (TDAC) 할 때예요',
      body: '출발 1일 전',
    });
    // TDAC를 체크하면 빠진다
    record('checklistItems', 'c', 't', { list: 'essentials', text: 'TH:arrival', checked: true });
    plan = planPushes(db, now);
    expect(plan.map((p) => p.kind)).toEqual(['departure']);
    // 여행 당일 11:10 시작 일정 → 10:40에 30분 전 알림
    const day = new Date('2026-11-01T03:40:00Z');
    record('items', 'i', 't', { id: 'i', date: '2026-11-01', title: '왓포', startTime: '11:10' });
    record('items', 'j', 't', { id: 'j', date: '2026-11-01', title: '저녁', startTime: '19:00' });
    plan = planPushes(db, day);
    expect(plan.filter((p) => p.kind === 'itemSoon').map((p) => p.msg.title)).toEqual([
      '11:10 왓포',
    ]);
    // 비행기로 가는 도착 공항은 알리지 않고, 출발 공항은 알린다 (2026-12-29)
    for (const [id, name, more] of [
      ['leg', '인천', { startTime: '09:00', transport: { mode: 'flight' } }],
      ['arr', '방콕', { startTime: '11:00' }],
      ['dep', '인천', { startTime: '11:00' }],
    ] as const)
      record('items', id, 't', {
        id,
        date: '2026-11-01',
        title: id,
        kind: 'transport',
        bookingId: 'f',
        place: { name },
        ...more,
      });
    expect(
      planPushes(db, day)
        .filter((p) => p.kind === 'itemSoon')
        .map((p) => p.msg.title)
        .sort(),
    ).toEqual(['11:00 dep', '11:10 왓포']);
  });

  it('여행 마지막 날 저녁: 일행이 올리고 내가 아직 안 받은 문서가 있으면 (docs/35 B10)', async () => {
    await call('PUT', '/api/push/subscription', sub);
    db.prepare(
      "INSERT INTO trip_members (trip_id, user_id, role, created_at) VALUES ('t', 'u', 'owner', 'x')",
    ).run();
    db.prepare("INSERT INTO users (id, nickname, created_at) VALUES ('f', 'f', 'x')").run();
    record('trips', 't', null, {
      id: 't',
      title: '제주',
      startDate: '2026-11-01',
      endDate: '2026-11-03',
      timezone: 'Asia/Seoul',
    });
    const doc = (id: string, owner: string) =>
      db
        .prepare(
          "INSERT INTO attachments (id, trip_id, booking_id, owner_user_id, name, mime, size, created_at) VALUES (?, 't', 'b', ?, 'x.pdf', 'application/pdf', 1, 'x')",
        )
        .run(id, owner);
    doc('00000000-0000-7000-8000-0000000000a1', 'f');
    doc('00000000-0000-7000-8000-0000000000a2', 'f');
    doc('mine', 'u');
    const evening = new Date('2026-11-03T10:00:00Z'); // 한국 19:00
    const docs = () => planPushes(db, evening).filter((p) => p.kind === 'docs');
    expect(docs().map((p) => p.msg.title)).toEqual(['제주 문서 2개, 내일 정리돼요']);
    // 오후 3시면 아직
    expect(planPushes(db, new Date('2026-11-03T06:00:00Z')).some((p) => p.kind === 'docs')).toBe(
      false,
    );
    // 기기에 받았다고 알리면 빠진다 (내 여행 문서만 남는다)
    const res = await app.inject({
      method: 'POST',
      url: '/api/attachments/received',
      headers: { [PROXY_HEADER]: SECRET, origin: ORIGIN, cookie: `__Host-sid=${sid}` },
      payload: {
        ids: ['00000000-0000-7000-8000-0000000000a1', '00000000-0000-7000-8000-0000000000a2'],
      },
    });
    expect(res.statusCode).toBe(200);
    expect(docs()).toEqual([]);
    // 내가 멤버가 아닌 여행 문서 id는 남기지 않는다 (인가 누락 방지)
    db.prepare(
      "INSERT INTO attachments (id, trip_id, booking_id, owner_user_id, name, mime, size, created_at) VALUES ('00000000-0000-7000-8000-0000000000b1', 'other', 'b', 'f', 'x', 'application/pdf', 1, 'x')",
    ).run();
    await app.inject({
      method: 'POST',
      url: '/api/attachments/received',
      headers: { [PROXY_HEADER]: SECRET, origin: ORIGIN, cookie: `__Host-sid=${sid}` },
      payload: { ids: ['00000000-0000-7000-8000-0000000000b1'] },
    });
    expect(
      db
        .prepare("SELECT COUNT(*) AS n FROM attachment_received WHERE attachment_id LIKE '%b1'")
        .get(),
    ).toEqual({ n: 0 });
  });

  it('나갈 시각 (ADR-0013): 시각만 받고, 멤버·그 여행 일정만, 그 시각에 30분 전 알림 대신 한 번', async () => {
    await call('PUT', '/api/push/subscription', sub);
    record('trips', 't', null, {
      id: 't',
      title: '방콕',
      startDate: '2026-11-01',
      endDate: '2026-11-03',
      timezone: 'Asia/Bangkok',
    });
    record('items', 'i', 't', { id: 'i', date: '2026-11-01', title: '왓포', startTime: '11:10' });
    const body = { tripId: 't', itemId: 'i', date: '2026-11-01', leaveAt: '10:35' };
    // 로그인 필요 · 멤버가 아니면 404 (있는지조차 알리지 않음)
    expect((await call('PUT', '/api/push/leave', body, false)).statusCode).toBe(401);
    expect((await call('PUT', '/api/push/leave', body)).statusCode).toBe(404);
    db.prepare(
      "INSERT INTO trip_members (trip_id, user_id, role, created_at) VALUES ('t', 'u', 'viewer', 'x')",
    ).run();
    // 이상한 값·다른 여행의 일정
    expect((await call('PUT', '/api/push/leave', { ...body, leaveAt: '25:00' })).statusCode).toBe(
      400,
    );
    expect((await call('PUT', '/api/push/leave', { ...body, itemId: 'x' })).statusCode).toBe(404);
    expect((await call('PUT', '/api/push/leave', body)).statusCode).toBe(200);
    // 좌표 같은 다른 값은 저장하지 않는다
    expect(Object.keys(db.prepare('SELECT * FROM push_leave').get() as object).sort()).toEqual([
      'date',
      'item_id',
      'leave_at',
      'trip_id',
      'updated_at',
      'user_id',
    ]);
    // 방콕 10:30 — 아직 / 10:40 — 나갈 시각 알림, 30분 전 알림은 없음
    expect(planPushes(db, new Date('2026-11-01T03:30:00Z'))).toEqual([]);
    const plan = planPushes(db, new Date('2026-11-01T03:40:00Z'));
    expect(plan.map((p) => [p.key, p.msg.title])).toEqual([
      ['leave:i:2026-11-01', '지금 나가면 11:10 왓포에 맞춰요'],
    ]);
    // 지우면 다시 30분 전 알림
    await call('DELETE', '/api/push/leave', { itemId: 'i' });
    expect(planPushes(db, new Date('2026-11-01T03:40:00Z')).map((p) => p.msg.title)).toEqual([
      '11:10 왓포',
    ]);
  });
});

describe('여행지 특보 알림 (docs/24, ADR-0008)', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('출발 7일 전부터 빨강 특보가 새로 생기면 1번, 같은 것은 다시 알리지 않는다', async () => {
    resetAlertCache();
    let level = 'Red';
    vi.stubGlobal('fetch', async (input: string | URL) => {
      const url = String(input);
      if (url.includes('gdacs'))
        return Response.json({
          features: [
            {
              properties: {
                eventtype: 'TC',
                eventid: 7,
                name: 'Tropical Cyclone X',
                alertlevel: level,
                iscurrent: 'true',
                affectedcountries: [{ iso2: 'JP' }],
              },
            },
          ],
        });
      return Response.json({ features: [] });
    });
    await call('PUT', '/api/push/subscription', sub);
    db.prepare(
      "INSERT INTO trip_members (trip_id, user_id, role, created_at) VALUES ('t', 'u', 'owner', 'x')",
    ).run();
    record('trips', 't', null, {
      id: 't',
      title: '도쿄',
      startDate: '2026-11-05',
      endDate: '2026-11-07',
      timezone: 'Asia/Tokyo',
      destinations: [{ countryCode: 'JP' }],
    });
    // 출발 8일 전: 아직
    expect(await planAlertPushes(db, {}, new Date('2026-10-28T03:00:00Z'))).toEqual([]);
    const now = new Date('2026-10-30T03:00:00Z');
    const plan = await planAlertPushes(db, {}, now);
    expect(plan).toHaveLength(1);
    expect(plan[0]).toMatchObject({ kind: 'alert', key: 'alertday:t:2026-10-30' });
    expect(plan[0]!.msg.body).toContain('태풍 빨강 경보');
    expect(plan[0]!.msg.url).toBe('/trips/t/weather');
    // 보내지 못했으면(기록 없음) 다음 회차에 다시 후보
    expect(await planAlertPushes(db, {}, now)).toHaveLength(1);
    // 보낸 뒤에는 같은 특보를 다음 날에도 다시 알리지 않는다
    markAlertsSent(db, plan[0]!, now);
    resetAlertCache();
    expect(await planAlertPushes(db, {}, new Date('2026-10-31T03:00:00Z'))).toEqual([]);
    // 주황은 알리지 않는다
    level = 'Orange';
    resetAlertCache();
    db.prepare('DELETE FROM push_sent').run();
    expect(await planAlertPushes(db, {}, now)).toEqual([]);
  });

  it('오늘 이미 알렸으면 새 빨강 특보는 기록하지 않고 내일로 미룬다', async () => {
    resetAlertCache();
    vi.stubGlobal('fetch', async (input: string | URL) =>
      String(input).includes('gdacs')
        ? Response.json({
            features: [
              {
                properties: {
                  eventtype: 'EQ',
                  eventid: 9,
                  name: 'Earthquake',
                  alertlevel: 'Red',
                  iscurrent: 'true',
                  affectedcountries: [{ iso2: 'JP' }],
                },
              },
            ],
          })
        : Response.json({ features: [] }),
    );
    await call('PUT', '/api/push/subscription', sub);
    db.prepare(
      "INSERT INTO trip_members (trip_id, user_id, role, created_at) VALUES ('t', 'u', 'owner', 'x')",
    ).run();
    record('trips', 't', null, {
      id: 't',
      title: '도쿄',
      startDate: '2026-11-05',
      endDate: '2026-11-07',
      timezone: 'Asia/Tokyo',
      destinations: [{ countryCode: 'JP' }],
    });
    db.prepare(
      "INSERT INTO push_sent (user_id, key, sent_at) VALUES ('u', 'alertday:t:2026-10-30', 'x')",
    ).run();
    expect(await planAlertPushes(db, {}, new Date('2026-10-30T06:00:00Z'))).toEqual([]);
    expect(await planAlertPushes(db, {}, new Date('2026-10-31T03:00:00Z'))).toHaveLength(1);
  });
});

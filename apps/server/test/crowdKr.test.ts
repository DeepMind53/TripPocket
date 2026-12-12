import type { FastifyInstance } from 'fastify';
import { buildApp, PROXY_HEADER } from '../src/app';
import { createSession } from '../src/auth/session';
import { loadConfig } from '../src/config';
import { openDb, type Db } from '../src/db/database';
import { parseCrowd } from '../src/services/crowdKr';
import { resetDataGoKrMemo } from '../src/services/dataGoKr';

/** 한국관광공사 관광지 집중률 방문자 추이 예측 (15128555) — 실제 응답 모양 (2026-12-12 확인) */
const SECRET = 's'.repeat(40);
const ORIGIN = 'https://a.dev';
const row = (baseYmd: string, tAtsNm: string, cnctrRate: string) => ({
  baseYmd,
  areaCd: '11',
  areaNm: '서울특별시',
  signguCd: '11110',
  signguNm: '종로구',
  tAtsNm,
  cnctrRate,
});
const body = (item: unknown) => ({
  response: { header: { resultCode: '0000', resultMsg: 'OK' }, body: { items: { item } } },
});

it('파서: 관광지마다 날짜 순 집중률(반올림), 없는 날은 null', () => {
  expect(
    parseCrowd(
      body([
        row('20261213', '경복궁', '77.32'),
        row('20261212', '경복궁', '98.18'),
        row('20261212', '가회민화박물관', '59.99'),
      ]),
    ),
  ).toEqual({
    days: ['2026-12-12', '2026-12-13'],
    spots: [
      { name: '경복궁', rates: [98, 77] },
      { name: '가회민화박물관', rates: [60, null] },
    ],
  });
  // 필수값 없음(맨 위 resultCode 11)은 실패
  expect(() => parseCrowd({ resultCode: '11', resultMsg: 'NO_MANDATORY' })).toThrow();
});

describe('GET /api/info/crowd-kr', () => {
  let db: Db;
  let app: FastifyInstance;
  let sid: string;
  let urls: string[];
  beforeEach(async () => {
    resetDataGoKrMemo();
    urls = [];
    db = openDb(':memory:');
    app = await buildApp(
      loadConfig({
        NODE_ENV: 'test',
        WEB_ORIGIN: ORIGIN,
        PROXY_SECRET: SECRET,
        DATA_GO_KR_KEY: 'k',
      }),
      db,
    );
    db.prepare("INSERT INTO users (id, nickname, created_at) VALUES ('u1', '홍길동', 'x')").run();
    sid = createSession(db, 'u1', 't');
    vi.stubGlobal('fetch', async (u: string) => {
      urls.push(String(u));
      return Response.json(body([row('20261212', '경복궁', '98.18')]));
    });
  });
  afterEach(async () => {
    vi.unstubAllGlobals();
    await app.close();
    db.close();
  });
  const get = (url: string, cookie = true) =>
    app.inject({
      method: 'GET',
      url,
      headers: {
        [PROXY_HEADER]: SECRET,
        origin: ORIGIN,
        ...(cookie ? { cookie: `__Host-sid=${sid}` } : {}),
      },
    });

  it('로그인 필요, 표에 없는 코드는 400, 시군구 코드만 보내고 하루 한 번만 부른다', async () => {
    expect((await get('/api/info/crowd-kr?signgu=11110', false)).statusCode).toBe(401);
    expect((await get('/api/info/crowd-kr?signgu=99999')).statusCode).toBe(400);
    expect((await get('/api/info/crowd-kr')).statusCode).toBe(400);
    const res = await get('/api/info/crowd-kr?signgu=11110');
    expect(res.json()).toEqual({
      crowd: { days: ['2026-12-12'], spots: [{ name: '경복궁', rates: [98] }] },
    });
    await get('/api/info/crowd-kr?signgu=11110');
    expect(urls).toHaveLength(1);
    expect(urls[0]).toContain('areaCd=11&signguCd=11110');
    expect(urls[0]).not.toMatch(/홍길동|u1|lat|lng/);
  });

  it('관광공사 실패는 503', async () => {
    vi.stubGlobal('fetch', async () => new Response('', { status: 500 }));
    expect((await get('/api/info/crowd-kr?signgu=50110')).statusCode).toBe(503);
  });
});

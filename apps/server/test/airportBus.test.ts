import type { FastifyInstance } from 'fastify';
import { buildApp, PROXY_HEADER } from '../src/app';
import { createSession } from '../src/auth/session';
import { loadConfig } from '../src/config';
import { openDb, type Db } from '../src/db/database';
import { hhmm, parseIcnBus, parseKacBus } from '../src/services/airportBus';
import { resetDataGoKrMemo } from '../src/services/dataGoKr';

/** 공항 버스 — 실제 응답 모양 (2026-12-12 확인) */
const SECRET = 's'.repeat(40);
const ORIGIN = 'https://a.dev';
const icn = {
  response: {
    header: { resultCode: '00', resultMsg: 'NORMAL SERVICE.' },
    body: {
      totalCount: 1,
      items: [
        {
          area: '1',
          busnumber: '6009(가락1동주민센터)',
          toawfirst: '0520',
          toawlast: '2312',
          t1endfirst: '0540',
          t2endfirst: '0520',
          t1endlast: '2312',
          t2endlast: '2252',
          adultfare: '17000, 17000',
          busclass: '우등',
          routeinfo: '인천공항T2, 인천공항, 신사역, 강남역',
          t1ridelo: '4B, 11A',
          t2ridelo: null,
        },
        { area: '3', busnumber: '', busclass: '일반' },
      ],
    },
  },
};
const kac = {
  response: {
    header: { resultCode: '00' },
    body: {
      items: {
        item: [
          {
            BUS_CATEGORY_KOR_NAME: '리무진버스',
            BUS_DATA_GETON_KOR: '국내선: 5번',
            BUS_DATA_BUS_NUM: '6019',
            BUS_DATA_MONEY: '18,000',
            BUS_DATA_ROUTE_KOR: '김포공항-잠실',
            BUS_DATA_FIRST_TIME: '05:50',
            BUS_DATA_END_TIME: '22:40',
          },
        ],
      },
    },
  },
};

it('파서: 인천은 T1·T2 첫차·막차와 첫 요금, 한국공항공사는 첫차·막차·타는 곳', () => {
  expect(hhmm('0450')).toBe('04:50');
  expect(hhmm('7:20')).toBe('07:20');
  expect(hhmm('')).toBe('');
  expect(parseIcnBus(icn)).toEqual([
    {
      no: '6009(가락1동주민센터)',
      kind: '우등',
      fare: '17000',
      times: [
        { label: 'T1', first: '05:40', last: '23:12' },
        { label: 'T2', first: '05:20', last: '22:52' },
      ],
      stop: '4B, 11A',
      route: '인천공항T2, 인천공항, 신사역, 강남역',
    },
  ]);
  expect(parseKacBus(kac)).toEqual([
    {
      no: '6019',
      kind: '리무진버스',
      fare: '18,000',
      times: [{ first: '05:50', last: '22:40' }],
      stop: '국내선: 5번',
      route: '김포공항-잠실',
    },
  ]);
});

describe('GET /api/info/airport-bus/:iata', () => {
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
      return Response.json(String(u).includes('B551177') ? icn : kac);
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

  it('로그인 필요, 국내 공항만, 공항 코드만 보내고 7일 안에는 다시 부르지 않는다', async () => {
    expect((await get('/api/info/airport-bus/GMP', false)).statusCode).toBe(401);
    expect((await get('/api/info/airport-bus/NRT')).statusCode).toBe(400);
    const gmp = await get('/api/info/airport-bus/gmp');
    expect(gmp.json().routes[0].no).toBe('6019');
    await get('/api/info/airport-bus/GMP');
    expect((await get('/api/info/airport-bus/ICN')).json().routes).toHaveLength(1);
    expect(urls).toHaveLength(2);
    expect(urls[0]).toContain('schAirport=GMP');
    expect(urls.join()).not.toMatch(/홍길동|u1|lat|lng/);
  });

  it('공항공사 실패는 503', async () => {
    vi.stubGlobal('fetch', async () => new Response('', { status: 500 }));
    expect((await get('/api/info/airport-bus/CJU')).statusCode).toBe(503);
  });
});

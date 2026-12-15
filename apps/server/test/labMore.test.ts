import type { FastifyInstance } from 'fastify';
import { buildApp, PROXY_HEADER } from '../src/app';
import { createSession } from '../src/auth/session';
import { loadConfig } from '../src/config';
import { openDb, type Db } from '../src/db/database';
import { resetDataGoKrMemo } from '../src/services/dataGoKr';
import { fxTrend, parseTourNear, parseWikiNear } from '../src/services/labMore';

/** 실험실 2차 (2026-12-14): 근처 관광공사 추천·근처 위키 명소·환율 2주 흐름 */
const SECRET = 's'.repeat(40);
const ORIGIN = 'https://a.dev';

const kto = (item: unknown) => ({
  response: { header: { resultCode: '0000' }, body: { items: { item } } },
});

describe('파서', () => {
  it('관광공사 위치기반: 관광지·음식점·문화시설만, 좌표 없는 것은 뺀다', () => {
    expect(
      parseTourNear(
        kto([
          {
            title: '경복궁',
            contenttypeid: '12',
            mapx: '126.9767',
            mapy: '37.5760',
            dist: '441.3',
            addr1: '서울특별시 종로구 사직로 161',
          },
          { title: '토속촌', contenttypeid: '39', mapx: '126.97', mapy: '37.57', dist: '600' },
          { title: '숙소', contenttypeid: '32', mapx: '126.97', mapy: '37.57', dist: '10' },
          { title: '좌표 없음', contenttypeid: '12', mapx: '0', mapy: '0', dist: '1' },
        ]),
      ),
    ).toEqual([
      {
        title: '경복궁',
        kind: 'spot',
        meters: 441,
        lat: 37.576,
        lng: 126.9767,
        address: '서울특별시 종로구 사직로 161',
      },
      { title: '토속촌', kind: 'food', meters: 600, lat: 37.57, lng: 126.97 },
    ]);
  });

  it('위키백과 좌표 검색: 문서 주소를 만든다', () => {
    expect(
      parseWikiNear(
        { query: { geosearch: [{ title: '에펠탑', lat: 48.8583, lon: 2.2945, dist: 50.2 }, {}] } },
        'ko',
      ),
    ).toEqual([
      {
        title: '에펠탑',
        kind: 'wiki',
        meters: 50,
        lat: 48.8583,
        lng: 2.2945,
        url: 'https://ko.m.wikipedia.org/wiki/%EC%97%90%ED%8E%A0%ED%83%91',
      },
    ]);
    expect(parseWikiNear({}, 'en')).toEqual([]);
  });
});

describe('/api/labs/tour-near · wiki-near · fx-trend', () => {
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
      if (String(u).includes('wikipedia.org'))
        return Response.json({
          query: {
            geosearch: String(u).startsWith('https://ko.')
              ? [{ title: '에펠탑', lat: 48.8583, lon: 2.2945, dist: 50 }]
              : [{ title: 'Pont d’Iéna', lat: 48.8597, lon: 2.2922, dist: 279 }],
          },
        });
      return Response.json(
        kto([{ title: '경복궁', contenttypeid: '12', mapx: '126.98', mapy: '37.58', dist: '400' }]),
      );
    });
  });
  afterEach(async () => {
    vi.unstubAllGlobals();
    await app.close();
    db.close();
  });
  const req = (method: 'GET' | 'POST', url: string, payload?: unknown, cookie = true) =>
    app.inject({
      method,
      url,
      ...(payload ? { payload: payload as Record<string, unknown> } : {}),
      headers: {
        [PROXY_HEADER]: SECRET,
        origin: ORIGIN,
        ...(cookie ? { cookie: `__Host-sid=${sid}` } : {}),
      },
    });

  it('모두 로그인 필요', async () => {
    const at = { lat: 37.58, lng: 126.98 };
    expect((await req('POST', '/api/labs/tour-near', at, false)).statusCode).toBe(401);
    expect((await req('POST', '/api/labs/wiki-near', at, false)).statusCode).toBe(401);
    expect((await req('GET', '/api/labs/fx-trend/JPY', undefined, false)).statusCode).toBe(401);
    expect((await req('GET', '/api/labs/fx-year/TWD', undefined, false)).statusCode).toBe(401);
    expect(urls).toEqual([]);
  });

  it('1년 환율: 서버에 쌓인 보조 환율 기록만 (외부 호출 없음)', async () => {
    db.prepare(
      "INSERT INTO fx_history (date, currency, rate) VALUES ('2026-12-13', 'TWD', 45), ('2026-12-14', 'TWD', 46)",
    ).run();
    expect((await req('GET', '/api/labs/fx-year/TWD')).json()).toEqual({
      days: [
        { date: '2026-12-13', rate: 45 },
        { date: '2026-12-14', rate: 46 },
      ],
    });
    expect((await req('GET', '/api/labs/fx-year/twd')).statusCode).toBe(400);
    expect(urls).toEqual([]);
  });

  it('잘못된 값은 400 (좌표 없음·통화 코드 모양)', async () => {
    expect((await req('POST', '/api/labs/tour-near', { lat: 'x' })).statusCode).toBe(400);
    expect((await req('POST', '/api/labs/wiki-near', { lng: 1 })).statusCode).toBe(400);
    expect((await req('GET', '/api/labs/fx-trend/jpy')).statusCode).toBe(400);
    expect(urls).toEqual([]);
  });

  it('관광공사: 좌표는 약 100m로 줄여 보내고 사용자 정보는 보내지 않는다, 종류마다 한 번', async () => {
    const res = await req('POST', '/api/labs/tour-near', { lat: 37.57961, lng: 126.97702 });
    expect(res.json().picks).toHaveLength(3);
    expect(urls).toHaveLength(3);
    expect(urls[0]).toContain('mapX=126.977&mapY=37.58');
    expect(urls.join(' ')).not.toMatch(/37\.5796|126\.97702|홍길동|u1/);
    // 같은 곳은 다시 부르지 않는다
    await req('POST', '/api/labs/tour-near', { lat: 37.5796, lng: 126.977 });
    expect(urls).toHaveLength(3);
  });

  it('위키백과: 한국어가 3개보다 적으면 영어로 채운다', async () => {
    const res = await req('POST', '/api/labs/wiki-near', { lat: 48.85841, lng: 2.29451 });
    expect(res.json().picks.map((p: { title: string }) => p.title)).toEqual([
      '에펠탑',
      'Pont d’Iéna',
    ]);
    expect(urls.map((u) => u.slice(0, 11))).toEqual(['https://ko.', 'https://en.']);
    expect(urls[0]).toContain('gscoord=48.858%7C2.295');
  });

  it('환율 흐름: 쌓인 고시 환율을 오래된 날부터, 외부 호출 없음', async () => {
    const put = db.prepare(
      'INSERT INTO fx_rates (date, currency, rate, fetched_at) VALUES (?, ?, ?, ?)',
    );
    put.run('2026-12-10', 'JPY', 9.1, 'x');
    put.run('2026-12-11', 'JPY', 9.2, 'x');
    put.run('2026-12-11', 'USD', 1400, 'x');
    expect((await req('GET', '/api/labs/fx-trend/JPY')).json()).toEqual({
      days: [
        { date: '2026-12-10', rate: 9.1 },
        { date: '2026-12-11', rate: 9.2 },
      ],
    });
    expect(fxTrend(db, 'EUR')).toEqual([]);
    expect(urls).toEqual([]);
  });

  it('환율 흐름: 수출입은행에 없는 통화(대만 달러)는 날짜별 보조 환율로 채운다', async () => {
    vi.stubGlobal('fetch', async (u: string) => {
      urls.push(String(u));
      const date = /currency-api@([\d-]+)\//.exec(String(u))?.[1] ?? '';
      // 하루는 파일이 없다 → 그날만 빠진다
      if (date.endsWith('-10')) return new Response('', { status: 404 });
      return Response.json({ date, krw: { twd: 1 / 45, usd: 1 / 1400 } });
    });
    const days = (await req('GET', '/api/labs/fx-trend/TWD')).json().days as {
      date: string;
      rate: number;
    }[];
    expect(days.length).toBeGreaterThanOrEqual(13);
    expect(days[0]?.rate).toBeCloseTo(45);
    expect(
      urls.every((u) => u.startsWith('https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@')),
    ).toBe(true);
    // 다시 물으면 묶어 둔 값 (외부 호출 없음)
    const n = urls.length;
    await req('GET', '/api/labs/fx-trend/TWD');
    expect(urls).toHaveLength(n);
    // 모르는 통화 이름은 밖으로 묻지 않는다
    expect((await req('GET', '/api/labs/fx-trend/ZZZ')).json()).toEqual({ days: [] });
    expect(urls).toHaveLength(n);
  });

  it('외부 실패는 503', async () => {
    vi.stubGlobal('fetch', async () => new Response('', { status: 500 }));
    expect((await req('POST', '/api/labs/tour-near', { lat: 37, lng: 127 })).statusCode).toBe(503);
    expect((await req('POST', '/api/labs/wiki-near', { lat: 48, lng: 2 })).statusCode).toBe(503);
  });
});

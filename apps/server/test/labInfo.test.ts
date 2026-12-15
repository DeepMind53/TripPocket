import type { FastifyInstance } from 'fastify';
import { buildApp, PROXY_HEADER } from '../src/app';
import { createSession } from '../src/auth/session';
import { loadConfig } from '../src/config';
import { openDb, type Db } from '../src/db/database';
import { parseIcnParking, parseKacParking } from '../src/services/airportParking';
import { resetDataGoKrMemo } from '../src/services/dataGoKr';

/** 실험실 공개 정보 (2026-12-14) — 응답 모양은 2026-12-14 실제 응답·공식 명세로 확인 */
const SECRET = 's'.repeat(40);
const ORIGIN = 'https://a.dev';

describe('파서', () => {
  it('공항 주차: 인천은 주차장마다, 한국공항공사는 공항 이름으로 거른다', () => {
    const body = (item: unknown) => ({
      response: { header: { resultCode: '00' }, body: { items: { item } } },
    });
    expect(
      parseIcnParking(
        body([
          { floor: 'T1 단기주차장 지상층', parking: '397', parkingarea: '894' },
          { floor: '빈 칸', parking: '1', parkingarea: '0' },
        ]),
      ),
    ).toEqual([{ name: 'T1 단기주차장 지상층', total: 894, used: 397 }]);
    const kac = body([
      {
        aprKor: '김포국제공항',
        parkingAirportCodeName: '국내선 제1주차장',
        parkingFullSpace: '2,000',
        parkingIstay: '2100',
      },
      {
        aprKor: '제주국제공항',
        parkingAirportCodeName: 'P1',
        parkingFullSpace: '900',
        parkingIstay: '100',
      },
    ]);
    expect(parseKacParking(kac, 'GMP')).toEqual([
      { name: '국내선 제1주차장', total: 2000, used: 2000 },
    ]);
    expect(parseKacParking(kac, 'ICN')).toEqual([]);
  });
});

describe('/api/labs/*', () => {
  let db: Db;
  let app: FastifyInstance;
  let sid: string;
  let urls: string[];
  let heads: (Record<string, string> | undefined)[];
  beforeEach(async () => {
    resetDataGoKrMemo();
    urls = [];
    heads = [];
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
    vi.stubGlobal('fetch', async (u: string, init?: RequestInit) => {
      urls.push(String(u));
      heads.push(init?.headers as Record<string, string> | undefined);
      return Response.json({ response: { header: { resultCode: '00' }, body: { items: [] } } });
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
    const at = { lat: 35.68, lng: 139.76 };
    expect((await req('GET', '/api/labs/parking/ICN', undefined, false)).statusCode).toBe(401);
    expect((await req('POST', '/api/labs/tour-near', at, false)).statusCode).toBe(401);
    expect(urls).toEqual([]);
  });

  it('잘못된 값은 400 (모르는 공항·좌표 없음)', async () => {
    expect((await req('GET', '/api/labs/parking/NRT')).statusCode).toBe(400);
    expect((await req('POST', '/api/labs/tour-near', { lat: 'x' })).statusCode).toBe(400);
    expect(urls).toEqual([]);
  });

  it('주차: 좌표·사용자 정보를 밖으로 보내지 않는다', async () => {
    expect((await req('GET', '/api/labs/parking/GMP')).json()).toEqual({ lots: [] });
    expect(urls.join(' ')).not.toMatch(/홍길동|u1/);
  });

  it('외부 실패는 503', async () => {
    vi.stubGlobal('fetch', async () => new Response('', { status: 500 }));
    expect((await req('GET', '/api/labs/parking/ICN')).statusCode).toBe(503);
  });
});

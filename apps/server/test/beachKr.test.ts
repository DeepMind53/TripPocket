import type { FastifyInstance } from 'fastify';
import { buildApp, PROXY_HEADER } from '../src/app';
import { createSession } from '../src/auth/session';
import { loadConfig } from '../src/config';
import { openDb, type Db } from '../src/db/database';
import { beachKr, parseBeachTemp, parseBeachTides, parseBeachWaves } from '../src/services/beachKr';
import { kstParts, resetDataGoKrMemo } from '../src/services/dataGoKr';

/** 기상청 전국 해수욕장 날씨 (15102239) — 실제 응답 모양 (2026-12-12 확인) */
const SECRET = 's'.repeat(40);
const ORIGIN = 'https://a.dev';
const wrap = (item: unknown, code = '00') =>
  Response.json({ response: { header: { resultCode: code }, body: { items: { item } } } });

const fc = (date: string, time: string, category: string, value: string) => ({
  beachNum: '1',
  baseDate: '20261212',
  baseTime: '0500',
  category,
  fcstDate: date,
  fcstTime: time,
  fcstValue: value,
  nx: 49,
  ny: 124,
});

describe('파서', () => {
  it('단기예보: WAV만 날짜별 최대', () => {
    const raw = {
      response: {
        header: { resultCode: '00' },
        body: {
          items: {
            item: [
              fc('20261212', '0600', 'TMP', '9'),
              fc('20261212', '0600', 'WAV', '0.5'),
              fc('20261212', '1500', 'WAV', '1.5'),
              fc('20261213', '0600', 'WAV', '0.5'),
              fc('20261213', '0700', 'WAV', '-999'),
            ],
          },
        },
      },
    };
    expect(parseBeachWaves(raw)).toEqual({ '20261212': 1.5, '20261213': 0.5 });
  });

  it('수온: 가장 최근 값, 물때: 철이 아니면("-") 비고 철이면 시간 순', () => {
    const tw = {
      response: {
        header: { resultCode: '00' },
        body: { items: { item: [{ beachNum: '1', tm: '202612121912', tw: '10.6' }] } },
      },
    };
    expect(parseBeachTemp(tw)).toBe(10.6);
    expect(parseBeachTemp({ response: { header: { resultCode: '03' } } })).toBeUndefined();
    const off = {
      response: {
        header: { resultCode: '00' },
        body: { items: { item: [{ beachNum: '1', tiStnld: '인천', tiTime: '', tiType: '-' }] } },
      },
    };
    expect(parseBeachTides(off)).toEqual([]);
    const on = {
      response: {
        header: { resultCode: '00' },
        body: {
          items: {
            item: [
              { tiTime: '09:11', tiType: 'FT1', tilevel: '835' },
              { tiTime: '02:52', tiType: 'ET1', tilevel: '115' },
            ],
          },
        },
      },
    };
    expect(parseBeachTides(on)).toEqual([
      { time: '02:52', type: 'low' },
      { time: '09:11', type: 'high' },
    ]);
    expect(() => parseBeachWaves({ response: { header: { resultCode: '30' } } })).toThrow();
  });
});

describe('beachKr', () => {
  let urls: string[];
  beforeEach(() => {
    resetDataGoKrMemo();
    urls = [];
  });
  afterEach(() => vi.unstubAllGlobals());

  it('오늘: 예보·수온만 부르고(겨울은 물때 안 부름), 같은 해수욕장은 다시 부르지 않는다', async () => {
    const { ymd } = kstParts();
    const date = `${ymd.slice(0, 4)}-${ymd.slice(4, 6)}-${ymd.slice(6)}`;
    vi.stubGlobal('fetch', async (u: string) => {
      urls.push(u);
      if (u.includes('getVilageFcstBeach')) return wrap([fc(ymd, '0600', 'WAV', '0.8')]);
      if (u.includes('getTwBuoyBeach')) return wrap([{ tm: `${ymd}1900`, tw: '12.4' }]);
      return wrap([{ tiTime: '09:11', tiType: 'FT1' }]);
    });
    const r = await beachKr(7, date, 'KEY');
    const summer = ['06', '07', '08'].includes(ymd.slice(4, 6));
    expect(r.wave).toBe(0.8);
    expect(r.waterTemp).toBe(12.4);
    expect(urls.some((u) => u.includes('getTideInfoBeach'))).toBe(summer);
    const n = urls.length;
    await beachKr(7, date, 'KEY');
    expect(urls).toHaveLength(n);
    // 번호·날짜만 (좌표 없음)
    expect(urls.every((u) => u.includes('beach_num=7') && !/lat|lng|nx=|ny=/.test(u))).toBe(true);
  });

  it('먼 겨울 날짜는 아무것도 부르지 않는다', async () => {
    vi.stubGlobal('fetch', async (u: string) => {
      urls.push(u);
      return wrap([]);
    });
    expect(await beachKr(7, '2099-12-01', 'KEY')).toEqual({ tides: [] });
    expect(urls).toEqual([]);
  });
});

describe('GET /api/info/beach-kr', () => {
  let db: Db;
  let app: FastifyInstance;
  let sid: string;
  beforeEach(async () => {
    resetDataGoKrMemo();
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
    vi.stubGlobal('fetch', async () => new Response('', { status: 500 }));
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

  it('로그인 필요, 잘못된 값은 400, 기상청 실패는 503', async () => {
    const { ymd } = kstParts();
    const today = `${ymd.slice(0, 4)}-${ymd.slice(4, 6)}-${ymd.slice(6)}`;
    expect((await get(`/api/info/beach-kr?num=1&date=${today}`, false)).statusCode).toBe(401);
    expect((await get('/api/info/beach-kr?num=0&date=2026-12-12')).statusCode).toBe(400);
    expect((await get('/api/info/beach-kr?num=1&date=12-12')).statusCode).toBe(400);
    expect((await get(`/api/info/beach-kr?num=1&date=${today}`)).statusCode).toBe(503);
  });
});

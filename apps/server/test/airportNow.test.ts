import type { FastifyInstance } from 'fastify';
import { buildApp, PROXY_HEADER } from '../src/app';
import { createSession } from '../src/auth/session';
import { loadConfig } from '../src/config';
import { openDb, type Db } from '../src/db/database';
import {
  isOperating,
  parseIcnDesk,
  parseIcnQueue,
  parseKacCongestion,
  parseKacProcess,
  resetAirportNowCache,
} from '../src/services/airportNow';

/** 출발 날 공항 지금 정보 (docs/33 §2.1 K1, 2026-12-12) — 실제 응답 모양을 줄인 가짜 응답 */
const SECRET = 's'.repeat(40);
const ORIGIN = 'https://a.dev';
const config = loadConfig({
  NODE_ENV: 'test',
  WEB_ORIGIN: ORIGIN,
  PROXY_SECRET: SECRET,
  DATA_GO_KR_KEY: 'k',
});
const kstDay = () =>
  new Date(Date.now() + 9 * 3_600_000).toISOString().slice(0, 10).replace(/-/g, '');
const ok = { resultCode: '00', resultMsg: 'NORMAL SERVICE.' };

const T1 = {
  response: {
    header: ok,
    body: {
      totalCount: 4,
      items: [
        {
          gateId: 'DG1_E',
          terminalId: 'P01',
          waitTime: '6',
          waitLength: '0',
          occurtime: '20261212204700',
          operatingTime: '',
        },
        {
          gateId: 'DG3_W',
          terminalId: 'P01',
          waitTime: '29',
          waitLength: '131',
          occurtime: '20261212204700',
          operatingTime: '00:00~24:00',
        },
        {
          gateId: 'DG3_E',
          terminalId: 'P01',
          waitTime: '29',
          waitLength: '124',
          occurtime: '20261212204700',
          operatingTime: '00:00~24:00',
        },
        {
          gateId: 'DG2_E',
          terminalId: 'P01',
          waitTime: '6',
          waitLength: '0',
          occurtime: '20261212204700',
          operatingTime: '06:00~19:00',
        },
      ],
    },
  },
};
const T2 = {
  response: {
    header: ok,
    body: {
      items: [
        {
          gateId: 'DG1_A',
          terminalId: 'P03',
          waitTime: '7',
          waitLength: '80',
          occurtime: '20261212204810',
          operatingTime: '00:00~24:00',
        },
        {
          gateId: 'DG2_A',
          terminalId: 'P03',
          waitTime: '0',
          waitLength: '0',
          occurtime: '20261212204810',
          operatingTime: '',
        },
      ],
    },
  },
};
const desk = (day: string) => ({
  response: {
    header: ok,
    body: {
      totalCount: 2,
      items: [
        {
          flightId: 'TK091',
          scheduleDatetime: '199901010005',
          chkinRange: 'X',
          gateNumber: '1',
          terminalId: 'P01',
        },
        {
          flightId: 'TK091',
          scheduleDatetime: `${day}0005`,
          chkinRange: 'F08-F18',
          gateNumber: '40',
          terminalId: 'P01',
        },
      ],
    },
  },
});
const PROC = {
  response: {
    header: ok,
    body: {
      items: {
        item: [
          {
            IATA_APCD: 'CJJ',
            OPR_STS_CD: '0',
            PRC_HR: '20:45',
            STY_TCT_AVG_A: 0.0,
            STY_TCT_AVG_ALL: 180.0,
            STY_TCT_AVG_B: 0.0,
            STY_TCT_AVG_C: 180.0,
          },
          {
            IATA_APCD: 'GMP',
            OPR_STS_CD: '1',
            PRC_HR: '20:45',
            STY_TCT_AVG_A: 550.0,
            STY_TCT_AVG_ALL: 876.0,
            STY_TCT_AVG_B: 146.0,
            STY_TCT_AVG_C: 180.0,
          },
        ],
      },
    },
  },
};
const CONG = {
  response: {
    header: ok,
    body: {
      items: {
        item: [
          { IATA_APCD: 'GMP', PRC_HR: '20:45', CGDR_A_LVL: 1.0, CGDR_ALL_LVL: 2.0 },
          { IATA_APCD: 'CJJ', PRC_HR: '20:45', CGDR_ALL_LVL: 0.0 },
        ],
      },
    },
  },
};

describe('파서', () => {
  it('운영 시간: 범위 안만, 비어 있으면 미운영', () => {
    expect(isOperating('00:00~24:00', 0)).toBe(true);
    expect(isOperating('06:00~19:00', 20 * 60)).toBe(false);
    expect(isOperating('06:00~19:00', 6 * 60)).toBe(true);
    expect(isOperating('', 600)).toBe(false);
  });

  it('인천 출국장: 운영 중인 줄만, 번호 순, 발표 시각', () => {
    expect(parseIcnQueue(T1, 'T1', 20 * 60 + 47)).toEqual({
      terminal: 'T1',
      at: '20:47',
      gates: [
        { gate: '3', side: 'E', waitMin: 29, waitPeople: 124 },
        { gate: '3', side: 'W', waitMin: 29, waitPeople: 131 },
      ],
    });
    expect(parseIcnQueue(T2, 'T2', 600)?.gates).toEqual([
      { gate: '1', side: 'A', waitMin: 7, waitPeople: 80 },
    ]);
    expect(parseIcnQueue({ response: { header: ok, body: { items: [] } } }, 'T1')).toBeNull();
    expect(() => parseIcnQueue({ response: { header: { resultCode: '30' } } }, 'T1')).toThrow();
  });

  it('인천 편명: 오늘 출발 줄의 터미널·카운터·탑승구', () => {
    expect(parseIcnDesk(desk('20261212'), '20261212')).toEqual({
      terminal: 'T1',
      counter: 'F08-F18',
      gate: '40',
    });
    expect(parseIcnDesk(desk('20261212'), '20261213')).toBeNull();
  });

  it('한국공항공사: 운영 중 공항만 분으로, 혼잡도 0은 뺀다', () => {
    expect(parseKacProcess(PROC)).toEqual({
      GMP: { totalMin: 15, segmentsMin: [9, 2, 3], at: '20:45' },
    });
    expect(parseKacCongestion(CONG)).toEqual({ GMP: { level: 2, at: '20:45' } });
  });
});

describe('GET /api/flights/airport-now', () => {
  let db: Db;
  let app: FastifyInstance;
  let sid: string;
  let urls: string[];

  beforeEach(async () => {
    resetAirportNowCache();
    db = openDb(':memory:');
    app = await buildApp(config, db);
    db.prepare("INSERT INTO users (id, nickname, created_at) VALUES ('u1', 'n', 'x')").run();
    sid = createSession(db, 'u1', 't');
    urls = [];
    vi.stubGlobal('fetch', async (input: string | URL) => {
      const url = String(input);
      urls.push(url);
      if (url.includes('getDepartureCongestionT2')) return Response.json(T2);
      if (url.includes('getDepartureCongestion')) return Response.json(T1);
      if (url.includes('getDeparturesBaggage')) return Response.json(desk(kstDay()));
      if (url.includes('airport-process-time')) return Response.json(PROC);
      if (url.includes('airport-congestion')) return Response.json(CONG);
      return new Response('', { status: 404 });
    });
  });
  afterEach(async () => {
    vi.unstubAllGlobals();
    await app.close();
    db.close();
  });

  const get = (q: string, cookie = true) =>
    app.inject({
      method: 'GET',
      url: `/api/flights/airport-now?${q}`,
      headers: {
        [PROXY_HEADER]: SECRET,
        origin: ORIGIN,
        ...(cookie ? { cookie: `__Host-sid=${sid}` } : {}),
      },
    });

  it('로그인해야 한다', async () => {
    expect((await get('airport=ICN', false)).statusCode).toBe(401);
    expect(urls).toEqual([]);
  });

  it('모르는 공항·잘못된 편명은 400', async () => {
    expect((await get('airport=NRT')).statusCode).toBe(400);
    expect((await get('airport=ICN&flight=bad!')).statusCode).toBe(400);
    expect(urls).toEqual([]);
  });

  it('인천 + 편명: 편명만 보내고, 그 편 터미널 출국장만, 같은 요청은 다시 부르지 않는다', async () => {
    const res = await get('airport=ICN&flight=tk091');
    expect(res.statusCode).toBe(200);
    const body = res.json<{ desk: unknown; terminals: { terminal: string }[] }>();
    expect(body.desk).toEqual({ terminal: 'T1', counter: 'F08-F18', gate: '40' });
    expect(body.terminals.map((t) => t.terminal)).toEqual(['T1']);
    const bag = urls.find((u) => u.includes('getDeparturesBaggage'))!;
    expect(new URL(bag).searchParams.get('flightId')).toBe('TK091');
    expect(urls.some((u) => u.includes('T2'))).toBe(false);
    const n = urls.length;
    await get('airport=ICN&flight=TK091');
    expect(urls).toHaveLength(n);
  });

  it('김포: 소요시간과 혼잡도 단계 (v1에 있으면 v2는 부르지 않는다)', async () => {
    const res = await get('airport=GMP');
    expect(res.json()).toEqual({
      airport: 'GMP',
      processTime: { totalMin: 15, segmentsMin: [9, 2, 3], at: '20:45' },
      congestion: { level: 2, at: '20:45' },
    });
    expect(urls.some((u) => u.includes('/v2'))).toBe(false);
  });

  it('외부 호출이 모두 실패하면 503', async () => {
    vi.stubGlobal('fetch', async () => new Response('', { status: 500 }));
    expect((await get('airport=ICN')).statusCode).toBe(503);
  });
});

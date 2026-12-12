import type { FastifyInstance } from 'fastify';
import { buildApp, PROXY_HEADER } from '../src/app';
import { createSession } from '../src/auth/session';
import { loadConfig } from '../src/config';
import { openDb, type Db } from '../src/db/database';
import {
  matchFerry,
  parseFerry,
  parseTrainPlan,
  parseTrainStops,
  resetTransportCache,
} from '../src/services/transportStatus';

/** 국내 교통 운행 상태 (코레일 열차운행정보·여객선 운항상태, 2026-12-12) — 실제 응답 모양 그대로 줄인 것 */
const SECRET = 's'.repeat(40);
const ORIGIN = 'https://a.dev';
const kst = (days = 0) =>
  new Date(Date.now() + 9 * 3_600_000 + days * 86_400_000).toISOString().slice(0, 10);

const ok = (item: unknown[], resultCode = '0') => ({
  response: {
    header: { resultCode, resultMsg: '정상' },
    body: { dataType: 'JSON', items: { item }, numOfRows: 10, pageNo: 1, totalCount: item.length },
  },
});

const day = kst().replace(/-/g, '');
const at = (hm: string) => `${kst()} ${hm}:00.0`;
const PLAN = ok([
  {
    arvl_stn_nm: '부산',
    dptre_stn_nm: '행신',
    run_ymd: day,
    trn_no: '00101',
    trn_plan_arvl_dt: at('11:16'),
    trn_plan_dptre_dt: at('07:46'),
  },
]);
const RUN = ok([
  {
    stn_nm: '서울',
    trn_run_sn: '2',
    trn_arvl_dt: at('08:09'),
    trn_dptre_dt: at('08:15'),
    trn_no: '00101',
  },
  {
    stn_nm: '행신',
    trn_run_sn: '1',
    trn_arvl_dt: null,
    trn_dptre_dt: at('07:46'),
    trn_no: '00101',
  },
  {
    stn_nm: '부산',
    trn_run_sn: '9',
    trn_arvl_dt: at('11:25'),
    trn_dptre_dt: null,
    trn_no: '00101',
  },
]);
const row = (o: Record<string, unknown>) => ({
  psnshp_cd: 'F135',
  psnshp_nm: '퀸제누비아',
  rlvt_ymd: day,
  sail_tm: '100',
  lcns_seawy_cd: 'F01',
  lcns_seawy_nm: '목포-제주',
  nvg_seawy_cd: '01',
  nvg_seawy_nm: '목포제주',
  nvg_drc_cd: '1',
  nvg_drc_nm: '정방향',
  portcl_nm: null,
  ...o,
});
const FERRY = ok(
  [
    row({ nvg_stts_nm: '출항중', nvg_stts_chg_dt: `${kst()}T00:58:20`, portcl_nm: '목포' }),
    row({ nvg_stts_nm: '완료', nvg_stts_chg_dt: `${kst()}T05:32:55`, portcl_nm: '제주' }),
    row({ nvg_stts_nm: '운항중', nvg_stts_chg_dt: `${kst()}T01:03:16` }),
    row({
      psnshp_cd: 'D51',
      psnshp_nm: '세종9호',
      sail_tm: '1000',
      lcns_seawy_nm: '장봉-삼목',
      nvg_seawy_cd: '04',
      nvg_drc_cd: '2',
      nvg_stts_nm: '출항중',
      nvg_stts_chg_dt: `${kst()}T10:05:10`,
      portcl_nm: '삼목',
    }),
    row({
      psnshp_cd: 'X1',
      psnshp_nm: '제주쾌속',
      sail_tm: '1530',
      lcns_seawy_nm: '제주-목포',
      nvg_drc_cd: '1',
      nvg_stts_nm: '출항중',
      nvg_stts_chg_dt: `${kst()}T15:31:00`,
    }),
  ],
  '200',
);

describe('파서', () => {
  it('코레일 계획: 출발역·종착역과 시각', () => {
    expect(parseTrainPlan(PLAN)).toEqual({ from: '행신', to: '부산', dep: '07:46', arr: '11:16' });
    expect(parseTrainPlan(ok([]))).toBeUndefined();
  });
  it('코레일 운행 기록: 정차 순서대로, 빈 시각은 뺀다', () => {
    expect(parseTrainStops(RUN)).toEqual([
      { station: '행신', dep: '07:46' },
      { station: '서울', arr: '08:09', dep: '08:15' },
      { station: '부산', arr: '11:25' },
    ]);
  });
  it('공공데이터포털 오류 코드는 실패로', () => {
    expect(() => parseTrainStops(ok([], '30'))).toThrow();
  });
  it('여객선: 운항마다 마지막 상태 하나, 역방향은 항로를 뒤집는다', () => {
    const list = parseFerry(FERRY);
    expect(list).toEqual([
      {
        ship: '퀸제누비아',
        route: '목포-제주',
        from: '목포',
        to: '제주',
        sailTm: '01:00',
        status: '완료',
        at: '05:32',
        port: '제주',
      },
      {
        ship: '세종9호',
        route: '장봉-삼목',
        from: '삼목',
        to: '장봉',
        sailTm: '10:00',
        status: '출항중',
        at: '10:05',
        port: '삼목',
      },
      {
        ship: '제주쾌속',
        route: '제주-목포',
        from: '제주',
        to: '목포',
        sailTm: '15:30',
        status: '출항중',
        at: '15:31',
      },
    ]);
    expect(() => parseFerry(ok([], '99'))).toThrow();
  });
});

describe('여객선 맞추기', () => {
  const list = parseFerry(FERRY);
  it('배 이름이 있으면 그 배만', () => {
    expect(matchFerry(list, '퀸제누비아 2층 객실').map((s) => s.ship)).toEqual(['퀸제누비아']);
  });
  it('양쪽 항구가 다 있으면 글 순서와 같은 방향', () => {
    expect(matchFerry(list, '목포항 → 제주항 여객선').map((s) => s.ship)).toEqual(['퀸제누비아']);
    expect(matchFerry(list, '제주에서 목포 가는 배').map((s) => s.ship)).toEqual(['제주쾌속']);
  });
  it('한쪽 항구만 있으면 그 항구 운항, 시각을 주면 앞뒤 1시간', () => {
    expect(matchFerry(list, '장봉도 배편').map((s) => s.ship)).toEqual(['세종9호']);
    expect(matchFerry(list, '제주 여객선', '15:00').map((s) => s.ship)).toEqual(['제주쾌속']);
  });
  it('맞는 게 없으면 빈 목록', () => {
    expect(matchFerry(list, '울릉도 여객선')).toEqual([]);
    expect(matchFerry(list, '  ')).toEqual([]);
  });
});

describe('라우트', () => {
  let db: Db;
  let app: FastifyInstance;
  let sid: string;
  let urls: string[];

  beforeEach(async () => {
    resetTransportCache();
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
    db.prepare("INSERT INTO users (id, nickname, created_at) VALUES ('u', 'u', 'x')").run();
    sid = createSession(db, 'u', 't');
    urls = [];
    vi.stubGlobal('fetch', async (input: string | URL) => {
      const url = String(input);
      urls.push(url);
      if (url.includes('travelerTrainRunPlan2')) return Response.json(PLAN);
      if (url.includes('travelerTrainRunInfo2')) return Response.json(RUN);
      if (url.includes('ferry-route-info-v4')) return Response.json(FERRY);
      return new Response('', { status: 404 });
    });
  });
  afterEach(async () => {
    vi.unstubAllGlobals();
    await app.close();
    db.close();
  });

  const get = (url: string, auth = true) =>
    app.inject({
      method: 'GET',
      url,
      headers: {
        [PROXY_HEADER]: SECRET,
        origin: ORIGIN,
        ...(auth ? { cookie: `__Host-sid=${sid}` } : {}),
      },
    });

  it('로그인 없으면 401 (밖으로 부르지 않음)', async () => {
    expect((await get(`/api/transport/train/101?date=${kst()}`, false)).statusCode).toBe(401);
    expect((await get(`/api/transport/ferry?date=${kst()}&q=x`, false)).statusCode).toBe(401);
    expect(urls).toEqual([]);
  });

  it('열차: 날짜와 5자리 열차 번호만 보내고, 같은 열차는 다시 부르지 않는다', async () => {
    const r = await get(`/api/transport/train/101?date=${kst()}`);
    expect(r.statusCode).toBe(200);
    expect(r.json().run).toMatchObject({
      trainNo: '101',
      plan: { from: '행신', dep: '07:46' },
      stops: [{ station: '행신' }, { station: '서울' }, { station: '부산', arr: '11:25' }],
    });
    expect(urls).toHaveLength(2);
    const u = new URL(urls[0]!);
    expect(u.searchParams.get('cond[trn_no::EQ]')).toBe('00101');
    expect(u.searchParams.get('cond[run_ymd::EQ]')).toBe(day);
    await get(`/api/transport/train/101?date=${kst()}`);
    expect(urls).toHaveLength(2);
  });

  it('열차: 앞으로의 날짜는 계획만 부른다, 잘못된 값은 400', async () => {
    await get(`/api/transport/train/101?date=${kst(5)}`);
    expect(urls.filter((u) => u.includes('RunInfo2'))).toEqual([]);
    expect((await get(`/api/transport/train/abc?date=${kst()}`)).statusCode).toBe(400);
    expect((await get(`/api/transport/train/101?date=x`)).statusCode).toBe(400);
    expect((await get(`/api/transport/train/101?date=${kst(90)}`)).json()).toEqual({ run: null });
  });

  it('여객선: 오늘만, 하루치를 한 번 받아 서버에서 맞춘다 (밖으로는 날짜만)', async () => {
    const r = await get(
      `/api/transport/ferry?date=${kst()}&q=${encodeURIComponent('목포 → 제주')}`,
    );
    expect(r.json().sailings.map((s: { ship: string }) => s.ship)).toEqual(['퀸제누비아']);
    await get(`/api/transport/ferry?date=${kst()}&q=${encodeURIComponent('장봉도')}`);
    expect(urls).toHaveLength(1);
    const u = new URL(urls[0]!);
    expect(u.searchParams.get('rlvtYmd')).toBe(day);
    expect(urls[0]).not.toContain(encodeURIComponent('목포'));
    expect((await get(`/api/transport/ferry?date=${kst(1)}&q=x`)).json()).toEqual({ sailings: [] });
    expect((await get(`/api/transport/ferry?date=${kst()}`)).statusCode).toBe(400);
    expect(urls).toHaveLength(1);
  });
});

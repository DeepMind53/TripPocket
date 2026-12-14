import type { FastifyInstance } from 'fastify';
import { buildApp, PROXY_HEADER } from '../src/app';
import { createSession } from '../src/auth/session';
import { loadConfig } from '../src/config';
import { openDb, type Db } from '../src/db/database';
import { parseIcnParking, parseKacParking } from '../src/services/airportParking';
import { resetDataGoKrMemo } from '../src/services/dataGoKr';
import { parseStations, parseWbgtCsv } from '../src/services/heatJp';
import { nearestStop, parseEta, parseStops } from '../src/services/hkBus';
import { parseAlerts, parseParks, parksNear } from '../src/services/npsAlerts';
import { parseFaa, toMinutes } from '../src/services/usAirports';

/** 실험실 공개 정보 (2026-12-14) — 응답 모양은 2026-12-14 실제 응답·공식 명세로 확인 */
const SECRET = 's'.repeat(40);
const ORIGIN = 'https://a.dev';

describe('파서', () => {
  it('더위 지수: 값은 ×10, 날짜마다 최고값, 24시는 그날', () => {
    const csv = [
      ',,2026072103,2026072115,2026072124,2026072203',
      '44132,2026/07/21 00:25, 250, 312, 280, 240',
      '11001,2026/07/21 00:25,  ,  , 210, 190',
    ].join('\r\n');
    const all = parseWbgtCsv(csv);
    expect(all.get('44132')).toEqual([
      { date: '2026-07-21', max: 31.2 },
      { date: '2026-07-22', max: 24 },
    ]);
    expect(all.get('11001')).toEqual([
      { date: '2026-07-21', max: 21 },
      { date: '2026-07-22', max: 19 },
    ]);
    const st = parseStations({
      '44132': { lat: [35, 41.5], lon: [139, 45.0], kjName: '東京' },
      bad: { lat: [1, 2], lon: [3, 4] },
    });
    expect(st.get('44132')?.name).toBe('東京');
    expect(st.get('44132')?.at.lat).toBeCloseTo(35.6917, 3);
    expect(st.has('bad')).toBe(false);
  });

  it('FAA: 지상 정지·지상 대기·출발 지연만, 폐쇄는 뺀다', () => {
    const xml = `<AIRPORT_STATUS_INFORMATION>
<Delay_type><Name>Ground Stop Programs</Name><Ground_Stop_List><Program><ARPT>SFO</ARPT><Reason>weather</Reason><End_Time>8:00 pm PST</End_Time></Program></Ground_Stop_List></Delay_type>
<Delay_type><Name>Ground Delay Programs</Name><Ground_Delay_List><Ground_Delay><ARPT>EWR</ARPT><Avg>1 hour and 5 minutes</Avg><Max>2 hours</Max></Ground_Delay></Ground_Delay_List></Delay_type>
<Delay_type><Name>General Arrival/Departure Delay Info</Name><Arrival_Departure_Delay_List><Delay><ARPT>JFK</ARPT><Arrival_Departure Type="Departure"><Min>16 minutes</Min><Max>30 minutes</Max><Trend>Increasing</Trend></Arrival_Departure></Delay></Arrival_Departure_Delay_List></Delay_type>
<Delay_type><Name>Airport Closures</Name><Airport_Closure_List><Airport><ARPT>LAX</ARPT><Reason>CLSD TO GA</Reason></Airport></Airport_Closure_List></Delay_type>
</AIRPORT_STATUS_INFORMATION>`;
    expect(parseFaa(xml)).toEqual([
      { airport: 'SFO', kind: 'groundStop', until: '8:00 pm PST' },
      { airport: 'EWR', kind: 'groundDelay', avgMin: 65, maxMin: 120 },
      { airport: 'JFK', kind: 'departure', avgMin: 16, maxMin: 30 },
    ]);
    expect(toMinutes('nothing')).toBeUndefined();
  });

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

  it('국립공원: 25km 안 공원만, 알림은 공원 이름과', () => {
    const parks = parseParks({
      data: [
        {
          parkCode: 'yose',
          fullName: 'Yosemite National Park',
          latitude: '37.84883288',
          longitude: '-119.5571873',
        },
        { parkCode: 'none', fullName: 'No coords', latitude: '', longitude: '' },
      ],
    });
    expect(parks).toHaveLength(1);
    expect(parksNear(parks, [{ lat: 37.75, lng: -119.6 }]).map((p) => p.code)).toEqual(['yose']);
    expect(parksNear(parks, [{ lat: 34.05, lng: -118.24 }])).toEqual([]);
    expect(
      parseAlerts(
        {
          data: [
            {
              parkCode: 'yose',
              category: 'Park Closure',
              title: 'Tioga Road closed',
              url: 'https://nps.gov/a',
            },
            { title: '' },
          ],
        },
        new Map([['yose', 'Yosemite National Park']]),
      ),
    ).toEqual([
      {
        park: 'Yosemite National Park',
        category: 'Park Closure',
        title: 'Tioga Road closed',
        url: 'https://nps.gov/a',
      },
    ]);
  });

  it('홍콩 버스: 400m 안 정류장, 노선·방향마다 가장 이른 버스', () => {
    const stops = parseStops({
      data: [
        { stop: '18492910339410B1', name_tc: '竹園邨總站', lat: '22.345415', long: '114.192640' },
        { stop: 'bad', lat: '1', long: '2' },
      ],
    });
    expect(stops).toHaveLength(1);
    expect(nearestStop(stops, { lat: 22.3456, lng: 114.1928 })?.stop.name).toBe('竹園邨總站');
    expect(nearestStop(stops, { lat: 22.3, lng: 114.17 })).toBeNull();
    const now = Date.parse('2026-12-14T13:53:00+08:00');
    expect(
      parseEta(
        {
          data: [
            { route: '1', dir: 'O', dest_tc: '尖沙咀碼頭', eta: '2026-12-14T14:11:00+08:00' },
            { route: '1', dir: 'O', dest_tc: '尖沙咀碼頭', eta: '2026-12-14T13:56:00+08:00' },
            { route: '2', dir: 'O', dest_tc: '蘇屋', eta: null },
            { route: '3C', dir: 'I', dest_tc: '中港碼頭', eta: '2026-12-14T13:52:00+08:00' },
          ],
        },
        now,
      ),
    ).toEqual([
      { route: '3C', dest: '中港碼頭', min: 0 },
      { route: '1', dest: '尖沙咀碼頭', min: 3 },
    ]);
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
        NPS_API_KEY: 'npskey',
      }),
      db,
    );
    db.prepare("INSERT INTO users (id, nickname, created_at) VALUES ('u1', '홍길동', 'x')").run();
    sid = createSession(db, 'u1', 't');
    vi.stubGlobal('fetch', async (u: string, init?: RequestInit) => {
      urls.push(String(u));
      heads.push(init?.headers as Record<string, string> | undefined);
      if (String(u).includes('nps.gov') && String(u).includes('/parks'))
        return Response.json({
          data: [{ parkCode: 'yose', fullName: 'Yosemite', latitude: '37.8', longitude: '-119.5' }],
        });
      if (String(u).includes('nps.gov'))
        return Response.json({ data: [{ parkCode: 'yose', category: 'Caution', title: 'Ice' }] });
      if (String(u).includes('/stop-eta/')) return Response.json({ data: [] });
      if (String(u).includes('etabus')) return Response.json({ data: [] });
      if (String(u).includes('faa.gov')) return new Response('<AIRPORT_STATUS_INFORMATION/>');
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
    expect((await req('POST', '/api/labs/heat-jp', at, false)).statusCode).toBe(401);
    expect((await req('GET', '/api/labs/us-airports', undefined, false)).statusCode).toBe(401);
    expect((await req('GET', '/api/labs/parking/ICN', undefined, false)).statusCode).toBe(401);
    expect((await req('POST', '/api/labs/nps', { points: [at] }, false)).statusCode).toBe(401);
    expect((await req('POST', '/api/labs/hk-bus', at, false)).statusCode).toBe(401);
    expect(urls).toEqual([]);
  });

  it('잘못된 값은 400 (모르는 공항·좌표 없음)', async () => {
    expect((await req('GET', '/api/labs/parking/NRT')).statusCode).toBe(400);
    expect((await req('POST', '/api/labs/heat-jp', { lat: 'x' })).statusCode).toBe(400);
    expect((await req('POST', '/api/labs/nps', { points: [] })).statusCode).toBe(400);
    expect(urls).toEqual([]);
  });

  it('국립공원: 키는 머리글로만, 공원 코드만 보낸다 (좌표·사용자 정보 없음)', async () => {
    const res = await req('POST', '/api/labs/nps', { points: [{ lat: 37.75, lng: -119.6 }] });
    expect(res.json()).toEqual({
      alerts: [{ park: 'Yosemite', category: 'Caution', title: 'Ice' }],
    });
    expect(urls.join(' ')).not.toMatch(/npskey|37\.7|119\.6|홍길동|u1/);
    expect(urls[1]).toContain('parkCode=yose');
    expect(heads[0]).toEqual({ 'X-Api-Key': 'npskey' });
  });

  it('주차·버스·FAA: 좌표·사용자 정보를 밖으로 보내지 않는다', async () => {
    expect((await req('GET', '/api/labs/parking/GMP')).json()).toEqual({ lots: [] });
    expect((await req('GET', '/api/labs/us-airports')).json()).toEqual({ delays: [] });
    expect((await req('POST', '/api/labs/hk-bus', { lat: 22.3, lng: 114.17 })).json()).toEqual({
      eta: null,
    });
    expect(urls.join(' ')).not.toMatch(/22\.3|114\.17|홍길동|u1/);
  });

  it('외부 실패는 503', async () => {
    vi.stubGlobal('fetch', async () => new Response('', { status: 500 }));
    expect((await req('GET', '/api/labs/parking/ICN')).statusCode).toBe(503);
    expect((await req('POST', '/api/labs/heat-jp', { lat: 35.6, lng: 139.7 })).statusCode).toBe(
      503,
    );
  });
});

import type { FastifyInstance } from 'fastify';
import { buildApp, PROXY_HEADER } from '../src/app';
import { createSession } from '../src/auth/session';
import { loadConfig } from '../src/config';
import { openDb, type Db } from '../src/db/database';
import {
  countryCodeFromKo,
  parseQuarantine,
  resetQuarantineCache,
} from '../src/services/quarantine';

/** 질병관리청 검역관리지역 (15139251, 2026-12-12) — 실제 응답(resType=2)에서 옮긴 줄 */
const FIXTURE = {
  response: {
    header: { resultCode: '00', resultMsg: 'NORMAL_SERVICE' },
    body: {
      items: {
        item: [
          {
            ntnNm: 'OTHER',
            ovseaIcdKornNm: '코로나19',
            srvlncBgngYmd: '2020-07-01',
            srvlncEndYmd: '2023-07-15',
            useYn: 'Y',
          },
          {
            ntnNm: '태국',
            ovseaIcdKornNm: '뎅기열',
            srvlncBgngYmd: '2024-04-15',
            srvlncEndYmd: '9999-12-31',
            useYn: 'Y',
          },
          {
            ntnNm: '태국',
            ovseaIcdKornNm: '동물인플루엔자인체감염증',
            srvlncBgngYmd: '2005-05-01',
            srvlncEndYmd: '2011-01-31',
            useYn: 'N',
          },
          {
            ntnNm: '태국',
            ovseaIcdKornNm: '엠폭스(원숭이두창)',
            srvlncBgngYmd: '2023-05-08',
            srvlncEndYmd: '2023-07-15',
            useYn: 'Y',
          },
          {
            ntnNm: '태국',
            ovseaIcdKornNm: '지카바이러스',
            srvlncBgngYmd: '2024-04-15',
            srvlncEndYmd: '9999-12-31',
            useYn: 'Y',
          },
          {
            ntnNm: '태국',
            ovseaIcdKornNm: '콜레라 ',
            srvlncBgngYmd: '2005-05-01',
            srvlncEndYmd: '2011-01-31',
            useYn: 'Y',
          },
          {
            ntnNm: '태국',
            ovseaIcdKornNm: '홍역',
            srvlncBgngYmd: '2024-01-01',
            srvlncEndYmd: '9999-12-31',
            useYn: 'Y',
          },
          {
            ntnNm: '일본',
            ovseaIcdKornNm: '치쿤구니야열',
            srvlncBgngYmd: '2026-10-01',
            srvlncEndYmd: '2126-09-01',
            useYn: 'Y',
          },
          {
            ntnNm: '일본',
            ovseaIcdKornNm: '홍역',
            srvlncBgngYmd: '2024-01-01',
            srvlncEndYmd: '9999-12-31',
            useYn: 'N',
          },
          {
            ntnNm: '가나',
            ovseaIcdKornNm: '콜레라 ',
            srvlncBgngYmd: '2017-02-10',
            srvlncEndYmd: '2017-12-31',
            useYn: 'Y',
          },
          {
            ntnNm: '가나',
            ovseaIcdKornNm: '콜레라 ',
            srvlncBgngYmd: '2025-04-01',
            srvlncEndYmd: '9999-12-31',
            useYn: 'Y',
          },
          {
            ntnNm: '콩고민주공화국',
            ovseaIcdKornNm: '에볼라바이러스병',
            srvlncBgngYmd: '2025-09-01',
            srvlncEndYmd: '',
            useYn: 'Y',
          },
          {
            ntnNm: '베트남',
            ovseaIcdKornNm: '뎅기열',
            srvlncBgngYmd: '2027-01-01',
            srvlncEndYmd: '9999-12-31',
            useYn: 'Y',
          },
        ],
      },
      pageNo: 1,
      numOfRows: 2000,
      totalCount: 13,
    },
  },
};

describe('검역관리지역 파서', () => {
  it('나라 이름 → ISO: 내장 이름과 질병관리청 표기 모두, 모르는 이름은 null', () => {
    expect(countryCodeFromKo('일본')).toBe('JP');
    expect(countryCodeFromKo('태국')).toBe('TH');
    expect(countryCodeFromKo('베트남')).toBe('VN');
    expect(countryCodeFromKo('러시아연방')).toBe('RU');
    expect(countryCodeFromKo('콩고민주공화국')).toBe('CD');
    expect(countryCodeFromKo('왈리,푸트나제도')).toBe('WF');
    expect(countryCodeFromKo('아랍에미레이트')).toBe('AE');
    expect(countryCodeFromKo('OTHER')).toBeNull();
    expect(countryCodeFromKo('00')).toBeNull();
    expect(countryCodeFromKo('')).toBeNull();
  });

  it('사용 중이고 지금 기간 안인 줄만, 같은 감염병은 하나로', () => {
    const out = parseQuarantine(FIXTURE, '2026-12-12');
    expect(out.TH).toEqual([
      { name: '뎅기열', since: '2024-04-15' },
      { name: '지카바이러스', since: '2024-04-15' },
      { name: '홍역', since: '2024-01-01' },
    ]);
    expect(out.JP).toEqual([{ name: '치쿤구니야열', since: '2026-10-01' }]);
    expect(out.GH).toEqual([{ name: '콜레라', since: '2025-04-01' }]);
    // 종료일 없음 = 계속
    expect(out.CD).toEqual([{ name: '에볼라바이러스병', since: '2025-09-01' }]);
    // 아직 시작 전
    expect(out.VN).toBeUndefined();
    expect(Object.keys(out).sort()).toEqual(['CD', 'GH', 'JP', 'TH']);
  });

  it('결과 코드가 정상이 아니면 실패', () => {
    expect(() =>
      parseQuarantine({ response: { header: { resultCode: '30' } } }, '2026-12-12'),
    ).toThrow();
  });
});

const SECRET = 's'.repeat(40);
const ORIGIN = 'https://a.dev';
const base = { NODE_ENV: 'test', WEB_ORIGIN: ORIGIN, PROXY_SECRET: SECRET };

let db: Db | undefined;
let app: FastifyInstance | undefined;
let member: string;
let urls: string[];

async function boot(env: Record<string, string> = {}) {
  const d = openDb(':memory:');
  db = d;
  app = await buildApp(loadConfig({ ...base, ...env }), d);
  d.prepare("INSERT INTO users (id, nickname, created_at) VALUES ('m', '홍길동', '2')").run();
  member = createSession(d, 'm', 't');
}

const call = (url: string, sid?: string) =>
  app!.inject({
    method: 'GET',
    url,
    headers: {
      [PROXY_HEADER]: SECRET,
      origin: ORIGIN,
      ...(sid ? { cookie: `__Host-sid=${sid}` } : {}),
    },
  });

describe('/api/info/quarantine/:cc', () => {
  beforeEach(() => {
    resetQuarantineCache();
    urls = [];
    vi.stubGlobal('fetch', async (u: string) => {
      urls.push(String(u));
      return Response.json(FIXTURE);
    });
  });
  afterEach(async () => {
    vi.unstubAllGlobals();
    await app?.close();
    db?.close();
    app = undefined;
  });

  it('로그인 안 했으면 401, 키가 없으면 503', async () => {
    await boot();
    expect((await call('/api/info/quarantine/TH')).statusCode).toBe(401);
    expect((await call('/api/info/quarantine/TH', member)).statusCode).toBe(503);
    expect(urls).toEqual([]);
  });

  it('나라 코드로 거르고, 전체 목록은 한 번만 받는다', async () => {
    await boot({ DATA_GO_KR_KEY: 'k' });
    expect((await call('/api/info/quarantine/th', member)).statusCode).toBe(400);
    const th = await call('/api/info/quarantine/TH', member);
    expect(th.statusCode).toBe(200);
    expect(th.json<{ diseases: { name: string }[] }>().diseases.map((d) => d.name)).toContain(
      '뎅기열',
    );
    const kr = await call('/api/info/quarantine/KR', member);
    expect(kr.json()).toEqual({ diseases: [] });
    expect(urls).toHaveLength(1);
    expect(urls[0]).toContain('/1790387/QuarantineRegion/NationDisease?');
    expect(urls[0]).toContain('resType=2');
  });
});

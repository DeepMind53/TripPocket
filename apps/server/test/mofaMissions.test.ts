import type { FastifyInstance } from 'fastify';
import { buildApp, PROXY_HEADER } from '../src/app';
import { createSession } from '../src/auth/session';
import { loadConfig } from '../src/config';
import { openDb, type Db } from '../src/db/database';
import {
  htmlToText,
  normalizeTel,
  parseLocalContacts,
  parseMissions,
  resetMissionsCache,
} from '../src/services/mofaMissions';
import contactsFixture from './fixtures/mofaContacts.th.json';
import fixture from './fixtures/mofaMissions.jp.json';

/** 재외공관 연락처 (docs/34 §4.4 K6) — 2026-12-12 실제 응답(일본, 4곳만 남김)으로 */
const SECRET = 's'.repeat(40);
const ORIGIN = 'https://a.dev';
const KEY = 'test-data-key';

let db: Db;
let app: FastifyInstance;
let sid: string;
let urls: string[];
let reply: (url: string) => Response;

beforeEach(async () => {
  resetMissionsCache();
  db = openDb(':memory:');
  app = await buildApp(
    loadConfig({ NODE_ENV: 'test', WEB_ORIGIN: ORIGIN, PROXY_SECRET: SECRET, DATA_GO_KR_KEY: KEY }),
    db,
  );
  db.prepare("INSERT INTO users (id, nickname, created_at) VALUES ('u1', '홍길동', 'x')").run();
  sid = createSession(db, 'u1', 't');
  urls = [];
  reply = (u) => Response.json(u.includes('LocalContactService2') ? contactsFixture : fixture);
  vi.stubGlobal('fetch', async (u: string) => {
    urls.push(String(u));
    return reply(String(u));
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
    url: `/api/info/missions?${q}`,
    headers: {
      [PROXY_HEADER]: SECRET,
      origin: ORIGIN,
      ...(cookie ? { cookie: `__Host-sid=${sid}` } : {}),
    },
  });

describe('재외공관 읽기', () => {
  it('이름·분류·주소·전화·긴급 전화·좌표, 대사관 먼저', () => {
    const out = parseMissions(fixture);
    expect(out).toHaveLength(4);
    expect(out[0]).toEqual({
      name: '주 일본 대한민국 대사관',
      type: '대사관',
      address: '1 Chome-2-5 Minamiazabu, Minato City, Tokyo 106-0047 일본',
      tel: '+81-3-3452-7611',
      urgentTel: '+81-70-2153-5454',
      lat: 35.65156,
      lng: 139.73698,
    });
    expect(out[1]).toMatchObject({
      name: '주 후쿠오카 대한민국 총영사관',
      type: '총영사관',
      tel: '+81-92-771-0461',
      urgentTel: '+81-80-8588-2806',
    });
    // 긴급 전화가 없는 곳은 빈 값
    expect(out[3]).toMatchObject({ name: '주 나고야 대한민국 총영사관', urgentTel: '' });
  });

  it('전화번호 모양 맞추기', () => {
    expect(normalizeTel('(81) 92-771-0461')).toBe('+81-92-771-0461');
    expect(normalizeTel('(82)-2-3210-0404')).toBe('+82-2-3210-0404');
    expect(normalizeTel('82)-2-3210-0404')).toBe('+82-2-3210-0404');
    expect(normalizeTel('(1) 671-647-6488/9')).toBe('+1-671-647-6488');
    expect(normalizeTel('+1-808-595-6109')).toBe('+1-808-595-6109');
    expect(normalizeTel(null)).toBe('');
  });

  it('없는 나라는 빈 목록, 키 오류(30)는 실패', () => {
    const empty = { response: { header: { resultCode: '0' }, body: { items: { item: [] } } } };
    expect(parseMissions(empty)).toEqual([]);
    expect(() => parseMissions({ response: { header: { resultCode: '30' } } })).toThrow();
  });
});

describe('현지 연락처 읽기 (HTML → 글자)', () => {
  it('2026-12-12 실제 응답(태국): 줄마다 글자만, 태그·엔티티 없음', () => {
    const text = parseLocalContacts(contactsFixture);
    const lines = text.split('\n');
    expect(lines[0]).toBe('대사관 연락처');
    expect(lines).toContain('ㅇ 관광경찰 : 1155(영어, 한국어)');
    expect(lines).toContain('ㅇ 방콕 기동경찰(사건ㆍ사고 신고센터) : 191');
    expect(text).not.toMatch(/<|>|&[a-z#0-9]+;/i);
  });

  it('엔티티로 감싼 HTML, 스크립트·스타일·버튼·편집기 찌꺼기(gdiv)는 글자까지 버린다', () => {
    const raw =
      '&lt;div style=&quot;x&quot;&gt;&lt;gdiv&gt;&lt;gdiv&gt;Enable Ginger&lt;/gdiv&gt;&lt;/gdiv&gt;' +
      '&lt;p&gt;주재국 신고&lt;/p&gt;&lt;p&gt;ㅇ 경찰&amp;nbsp;:&amp;nbsp;110&lt;br&gt;ㅇ 화재 : 119&lt;/p&gt;' +
      '&lt;script&gt;alert(1)&lt;/script&gt;&lt;button&gt;누르기&lt;/button&gt;&lt;/div&gt;';
    expect(htmlToText(raw)).toBe('주재국 신고\nㅇ 경찰 : 110\nㅇ 화재 : 119');
  });

  it('맨 HTML·숫자 엔티티·표·주석, 글자 속 꺾쇠는 글자로', () => {
    expect(
      htmlToText(
        '<!-- x --><table><tr><td>경찰</td><td>&#49;&#x31;0</td></tr></table><p>A &lt;b&gt; B</p><img src=x onerror=alert(1)>',
      ),
    ).toBe('경찰 110\nA <b> B');
    expect(htmlToText(null)).toBe('');
    expect(htmlToText('&lt;p&gt;&lt;/p&gt;')).toBe('');
  });
});

describe('GET /api/info/missions', () => {
  it('로그인해야 한다 (외부 호출도 하지 않음)', async () => {
    expect((await get('country=JP', false)).statusCode).toBe(401);
    expect(urls).toEqual([]);
  });

  it('나라 코드만 보내고, 같은 나라는 하루 동안 다시 묻지 않는다', async () => {
    const res = await get('country=JP');
    expect(res.statusCode).toBe(200);
    expect(res.json().missions).toHaveLength(4);
    expect(res.json().contacts).toContain('관광경찰 : 1155(영어, 한국어)');
    await get('country=JP');
    expect(urls).toHaveLength(2);
    expect(urls.find((u) => u.includes('EmbassyService2'))).toMatch(
      /^https:\/\/apis\.data\.go\.kr\/1262000\/EmbassyService2\/getEmbassyList2\?/,
    );
    expect(urls.find((u) => u.includes('LocalContactService2'))).toMatch(
      /^https:\/\/apis\.data\.go\.kr\/1262000\/LocalContactService2\/getLocalContactList2\?/,
    );
    for (const u of urls) {
      expect(u).toContain('cond[country_iso_alp2::EQ]=JP');
      expect(u).not.toMatch(/홍길동|u1/);
    }
  });

  it('현지 연락처를 못 받아도 공관 목록은 보낸다', async () => {
    reply = (u) =>
      u.includes('LocalContactService2')
        ? new Response('', { status: 500 })
        : Response.json(fixture);
    const res = await get('country=JP');
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ contacts: '' });
    expect(res.json().missions).toHaveLength(4);
  });

  it('잘못된 나라 코드·한국은 400, 외교부 오류는 503', async () => {
    expect((await get('country=jp')).statusCode).toBe(400);
    expect((await get('country=KR')).statusCode).toBe(400);
    expect((await get('')).statusCode).toBe(400);
    reply = () => new Response('', { status: 500 });
    expect((await get('country=TH')).statusCode).toBe(503);
  });
});

it('키가 없으면 503 (외부 호출 없음)', async () => {
  await app.close();
  db.close();
  db = openDb(':memory:');
  app = await buildApp(
    loadConfig({ NODE_ENV: 'test', WEB_ORIGIN: ORIGIN, PROXY_SECRET: SECRET }),
    db,
  );
  db.prepare("INSERT INTO users (id, nickname, created_at) VALUES ('u1', '홍길동', 'x')").run();
  sid = createSession(db, 'u1', 't');
  expect((await get('country=JP')).statusCode).toBe(503);
  expect(urls).toEqual([]);
});

import type { FastifyInstance } from 'fastify';
import { buildApp, PROXY_HEADER } from '../src/app';
import { createSession } from '../src/auth/session';
import { loadConfig } from '../src/config';
import { openDb, type Db } from '../src/db/database';
import { resetDataGoKrMemo } from '../src/services/dataGoKr';
import { resetLlmCooldown } from '../src/services/llm';
import {
  bloggerOf,
  isAiWritten,
  isSelfPaid,
  isSponsored,
  keepNamed,
  mentionedIn,
  tagPosts,
} from '../src/services/recommendQuality';
import { parseListings } from '../src/services/recommendSources';

/** AI 추천 "정확도 높이기" (실험실 aiQuality, 2026-12-17 사용자 요청, docs/14 §6.1) */
const post = (id: string, title: string, link = `https://blog.naver.com/u${id}/1`) => ({
  id,
  title,
  link,
  postdate: '20261201',
});

describe('글 꼬리표', () => {
  it('블로그 아이디로 글쓴이를 구분한다', () => {
    expect(bloggerOf('https://blog.naver.com/Abc/2231')).toBe('naver:abc');
    expect(bloggerOf('https://m.blog.naver.com/abc/1')).toBe('naver:abc');
    expect(bloggerOf('https://foo.tistory.com/12')).toBe('foo.tistory.com');
    expect(bloggerOf('주소 아님')).toBeUndefined();
  });

  it('협찬 표시는 협찬으로, 내돈내산은 아니다', () => {
    expect(isSponsored('업체로부터 소정의 원고료를 받아 작성')).toBe(true);
    expect(isSponsored('[체험단] 성수 카페')).toBe(true);
    expect(isSponsored('내돈내산 후기 협찬 아님')).toBe(false);
    expect(isSponsored('어니언 빵 후기')).toBe(false);
    expect(isSelfPaid('내돈내산 성수 카페')).toBe(true);
    expect(isSelfPaid('영수증 인증 후기')).toBe(true);
    expect(isSelfPaid('영수증 리뷰 이벤트 체험단')).toBe(false);
    expect(isSelfPaid('어니언 빵 후기')).toBe(false);
  });

  it('AI가 쓴 것 같은 말투가 두 가지 이상이면 AI 글로 본다 (하나만이면 사람 글로)', () => {
    expect(isAiWritten('성수 카페 총정리 · 오늘은 성수 카페에 대해 알아보겠습니다')).toBe(true);
    expect(isAiWritten('성수 카페 TOP 10 살펴볼까요')).toBe(true);
    expect(isAiWritten('어니언 다녀왔어요 총정리')).toBe(false);
  });

  it('tagPosts: AI 글은 빼고 글쓴이·협찬을 붙인다', () => {
    const tagged = tagPosts([
      { ...post('p0', '어니언 후기'), description: '내돈내산' },
      { ...post('p1', '어니언 체험단'), description: '제공받아 작성' },
      { ...post('p2', '성수 카페 총정리'), description: '오늘은 카페에 대해 알아보겠습니다' },
    ]);
    expect(tagged.map((p) => p.id)).toEqual(['p0', 'p1']);
    expect(tagged[0]).toMatchObject({ blogger: 'naver:up0' });
    expect(tagged[0]).not.toHaveProperty('sponsored');
    expect(tagged[1]).toMatchObject({ sponsored: true });
  });
});

describe('원문 확인', () => {
  const place = (name: string, sourceIds: string[], localName?: string) => ({
    name,
    category: 'food' as const,
    sourceIds,
    adSuspect: false,
    summary: '',
    ...(localName ? { localName } : {}),
  });

  it('근거 글에 이름(또는 현지어 이름)이 없으면 그 글을 빼고, 하나도 없으면 장소를 뺀다', () => {
    const posts = [
      post('p0', '어니언 성수 후기'),
      post('p1', '성수 카페 산책'),
      post('p2', 'Ichiran Shinjuku review'),
      post('p3', '지어낸 가게 아닌 글'),
    ];
    const out = keepNamed(
      [
        place('어니언 성수', ['p0', 'p1']),
        place('이치란', ['p2'], 'Ichiran Shinjuku'),
        place('없는가게', ['p3']),
      ],
      posts,
    );
    expect(out.map((x) => [x.name, x.sourceIds])).toEqual([
      ['어니언 성수', ['p0']],
      ['이치란', ['p2']],
    ]);
  });

  it('AI가 AI 글로 본 id는 근거에서 뺀다', () => {
    const out = keepNamed([place('어니언', ['p0'])], [post('p0', '어니언 후기')], new Set(['p0']));
    expect(out).toEqual([]);
  });

  it('카페 글은 전체 이름으로만 맞춘다', () => {
    const texts = ['규카츠맛집비교', '어니언성수빵추천'];
    expect(mentionedIn('어니언 성수', undefined, texts)).toBe(true);
    expect(mentionedIn('규카츠 모토무라', undefined, texts)).toBe(false);
  });
});

describe('Wikivoyage 목록 읽기', () => {
  it('see·eat·listing 틀에서 이름·종류·좌표를, 좌표 없는 항목은 뺀다', () => {
    const text = `== See ==
* {{see | name=[[Senso-ji]] | alt={{lang|ja|浅草寺}} | lat=35.7148 | long=139.7967 | content=Old temple.}}
* {{see | name=No coords | lat= | long= }}
== Eat ==
* {{listing | type=eat | name='''Ichiran''' | lat=35.69 | long=139.70 }}`;
    expect(parseListings(text)).toEqual([
      { name: 'Senso-ji', type: 'see', lat: 35.7148, lng: 139.7967 },
      { name: 'Ichiran', type: 'eat', lat: 35.69, lng: 139.7 },
    ]);
  });
});

// ── 라우트 ──
const SECRET = 's'.repeat(40);
const ORIGIN = 'https://a.dev';
const config = loadConfig({
  NODE_ENV: 'test',
  WEB_ORIGIN: ORIGIN,
  PROXY_SECRET: SECRET,
  KAKAO_CLIENT_ID: 'kakao',
  NAVER_CLIENT_ID: 'nid',
  NAVER_CLIENT_SECRET: 'nsec',
  GROQ_API_KEY: 'groq-key',
  GOOGLE_PLACES_KEY: 'gkey',
  DATA_GO_KR_KEY: 'dkey',
});
const ymd = (daysAgo: number) =>
  new Date(Date.now() - daysAgo * 86_400_000).toISOString().slice(0, 10).replace(/-/g, '');

let db: Db;
let app: FastifyInstance;
let sid: string;
let urls: string[];
let aiPlaces: unknown[];
let aiLikeIds: string[];
/** Google 평점 (place id → 평점·리뷰 수) · 인허가 응답 행 */
let ratings: Record<string, { rating: number; userRatingCount: number }>;
let moisRows: Record<string, string>[];

const blogItems = [
  // 같은 블로거(a) 글 둘 → 한 번
  {
    title: '어니언 성수 후기',
    description: '',
    link: 'https://blog.naver.com/a/1',
    postdate: ymd(3),
  },
  {
    title: '어니언 성수 또 감',
    description: '',
    link: 'https://blog.naver.com/a/2',
    postdate: ymd(5),
  },
  // 협찬
  {
    title: '어니언 성수 방문',
    description: '소정의 원고료를 받아 작성',
    link: 'https://blog.naver.com/b/1',
    postdate: ymd(4),
  },
  // AI가 쓴 것 같은 글 → 근거에서 빠짐
  {
    title: '성수 카페 총정리 어니언 성수',
    description: '오늘은 성수 카페에 대해 알아보겠습니다',
    link: 'https://blog.naver.com/c/1',
    postdate: ymd(2),
  },
  // 이름이 없는 글 (AI가 잘못 이음)
  { title: '성수 산책', description: '', link: 'https://blog.naver.com/d/1', postdate: ymd(2) },
  { title: '대림창고 후기', description: '', link: 'https://blog.naver.com/e/1', postdate: ymd(2) },
];

beforeEach(async () => {
  resetLlmCooldown();
  resetDataGoKrMemo();
  db = openDb(':memory:');
  app = await buildApp(config, db);
  db.prepare("INSERT INTO users (id, nickname, created_at) VALUES ('u1', 'n', 'x')").run();
  sid = createSession(db, 'u1', 't');
  urls = [];
  aiLikeIds = [];
  ratings = {};
  moisRows = [];
  aiPlaces = [
    {
      name: '어니언 성수',
      category: 'cafe',
      sourceIds: ['p0', 'p1', 'p2', 'p3', 'p4'],
      summary: '빵',
      cons: '웨이팅',
    },
    // 지도에서 못 찾는 곳 → 빠짐
    { name: '대림창고', category: 'cafe', sourceIds: ['p5'], summary: '' },
  ];
  vi.stubGlobal('fetch', async (input: string | URL, init?: RequestInit) => {
    const url = String(input);
    urls.push(url);
    if (url.includes('search/keyword')) {
      const q = new URL(url).searchParams.get('query') ?? '';
      return Response.json({
        documents: q.includes('대림창고')
          ? []
          : [
              {
                id: '9',
                place_name: '어니언 성수',
                road_address_name: '서울 성동구 아차산로9길 8',
                x: '127.05',
                y: '37.54',
              },
            ],
      });
    }
    if (url.includes('openapi.naver.com/v1/search/cafearticle'))
      return Response.json({
        items: [
          { title: '어니언 성수 빵 추천', description: '', link: 'https://cafe.naver.com/x/1' },
        ],
      });
    if (url.includes('openapi.naver.com/v1/search/blog')) {
      const start = Number(new URL(url).searchParams.get('start'));
      return Response.json({ items: start === 1 ? blogItems : [] });
    }
    if (url.includes('locationBasedList2'))
      return Response.json({
        response: {
          header: { resultCode: '0000' },
          body: { items: { item: [{ title: '어니언 성수', mapx: '127.05', mapy: '37.54' }] } },
        },
      });
    if (url.includes('apis.data.go.kr/1741000/'))
      return Response.json({
        response: { header: { resultCode: '00' }, body: { items: { item: moisRows } } },
      });
    if (url.includes('places.googleapis.com/v1/places/')) {
      const id = url.split('/v1/places/')[1]!;
      return Response.json(ratings[id] ?? {});
    }
    if (url.includes('places.googleapis.com'))
      return Response.json({
        places: [
          {
            id: 'g1',
            displayName: { text: '이치란 신주쿠' },
            location: { latitude: 35.69, longitude: 139.7 },
          },
          {
            id: 'g2',
            displayName: { text: '문 닫은 가게' },
            location: { latitude: 35.691, longitude: 139.701 },
            businessStatus: 'CLOSED_PERMANENTLY',
          },
        ],
      });
    if (url.includes('wikivoyage.org') && url.includes('geosearch'))
      return Response.json({ query: { geosearch: [{ title: 'Tokyo/Shinjuku' }] } });
    if (url.includes('wikivoyage.org'))
      return Response.json({
        parse: {
          wikitext: '* {{eat | name=Ichiran | lat=35.6901 | long=139.7001 }}',
        },
      });
    if (url.includes('api.groq.com')) {
      void init;
      return Response.json({
        choices: [{ message: { content: JSON.stringify({ places: aiPlaces, aiLikeIds }) } }],
      });
    }
    return new Response('', { status: 404 });
  });
});
afterEach(async () => {
  vi.unstubAllGlobals();
  await app.close();
  db.close();
});

const recommend = (body: object) =>
  app.inject({
    method: 'POST',
    url: '/api/v1/ai/recommend',
    headers: { [PROXY_HEADER]: SECRET, origin: ORIGIN, cookie: `__Host-sid=${sid}` },
    payload: body,
  });

describe('정확도 높이기 라우트', () => {
  it('국내: 블로거 단위·협찬 0.3·AI 글과 이름 없는 글 제외·지도 확인된 곳만·카페와 관광공사 확인', async () => {
    const res = await recommend({
      anchor: { type: 'place', name: '성수역', lat: 37.5446, lng: 127.0561 },
      categories: ['cafe'],
      domestic: true,
      quality: true,
    });
    expect(res.statusCode).toBe(200);
    const cafe = res.json().categories.cafe;
    expect(cafe.byBlogger).toBe(true);
    expect(cafe.places.map((p: { name: string }) => p.name)).toEqual(['어니언 성수']);
    const top = cafe.places[0];
    // 블로거 a(2글 → 1) + b(협찬) = 2명, AI 글(c)·이름 없는 글(d)은 빠짐
    expect(top.mentions).toBe(2);
    expect(top.sources.map((s: { link: string }) => s.link)).not.toContain(
      'https://blog.naver.com/c/1',
    );
    expect(top.also).toEqual(['cafe', 'tour']);
    expect(top.cons).toBe('웨이팅');
    // (1 + 0.3) × (1 + 0.3 × 2)
    expect(top.score).toBe(2.08);
    // 관광공사는 사용자 위치가 아니라 가게 좌표로
    const tour = urls.find((u) => u.includes('locationBasedList2'))!;
    expect(tour).toContain('mapX=127.05&mapY=37.54');
  });

  it('끄면 예전 그대로 (글 수, 카페·관광공사 부르지 않음)', async () => {
    const res = await recommend({
      anchor: { type: 'place', name: '성수역', lat: 37.5446, lng: 127.0561 },
      categories: ['cafe'],
      domestic: true,
    });
    const cafe = res.json().categories.cafe;
    expect(cafe.byBlogger).toBeUndefined();
    expect(cafe.places[0].mentions).toBe(5);
    expect(urls.some((u) => u.includes('cafearticle') || u.includes('locationBasedList2'))).toBe(
      false,
    );
  });

  it('AI가 AI 글로 본 id는 근거에서 뺀다', async () => {
    // 글 id 순서는 정확도순·최신순을 섞은 순서라 모두 표시 → 블로그 근거가 남지 않는다
    aiLikeIds = ['p0', 'p1', 'p2', 'p3', 'p4', 'p5'];
    const res = await recommend({
      anchor: { type: 'place', name: '성수역', lat: 37.5446, lng: 127.0561 },
      categories: ['cafe'],
      domestic: true,
      quality: true,
    });
    const places = res.json().categories.cafe.places as { mentions: number }[];
    expect(places.every((p) => p.mentions === 0)).toBe(true);
  });

  it('해외: 폐업한 곳은 빼고, Wikivoyage 목록과 좌표가 맞으면 표시', async () => {
    aiPlaces = [{ name: '이치란', category: 'food', sourceIds: ['p0'], summary: '' }];
    const res = await recommend({
      anchor: { type: 'place', name: '신주쿠역', lat: 35.6896, lng: 139.7006 },
      categories: ['food'],
      quality: true,
    });
    const food = res.json().categories.food;
    const names = food.places.map((p: { name: string }) => p.name);
    expect(names).toContain('이치란 신주쿠');
    expect(names).not.toContain('문 닫은 가게');
    expect(food.places.find((p: { name: string }) => p.name === '이치란 신주쿠').also).toContain(
      'wikivoyage',
    );
    // Wikivoyage는 가게 좌표로 찾는다 (기준 위치 아님)
    expect(urls.find((u) => u.includes('geosearch'))).toContain('gscoord=35.69%7C139.7');
  });

  it('국내: 행정안전부 인허가에서 폐업이면 뺀다 (같은 건물 다른 가게는 보지 않음)', async () => {
    moisRows = [
      {
        BPLC_NM: '어니언 성수',
        ROAD_NM_ADDR: '서울특별시 성동구 아차산로9길 8',
        SALS_STTS_CD: '03',
        SALS_STTS_NM: '폐업',
      },
      {
        BPLC_NM: '옆집 국밥',
        ROAD_NM_ADDR: '서울특별시 성동구 아차산로9길 8',
        SALS_STTS_CD: '01',
        SALS_STTS_NM: '영업/정상',
      },
    ];
    const res = await recommend({
      anchor: { type: 'place', name: '성수역', lat: 37.5446, lng: 127.0561 },
      categories: ['cafe'],
      domestic: true,
      quality: true,
    });
    expect(res.json().categories.cafe.places.map((p: { name: string }) => p.name)).not.toContain(
      '어니언 성수',
    );
    // 카페는 휴게음식점, 도로명주소로 찾는다
    const q = urls.find((u) => u.includes('/1741000/'))!;
    expect(q).toContain('/1741000/rest_cafes/info?');
    expect(new URL(q).searchParams.get('cond[ROAD_NM_ADDR::LIKE]')).toBe('아차산로9길 8');
  });

  it('국내: 영업 중인 행이 있으면 그대로', async () => {
    moisRows = [{ BPLC_NM: '어니언', SALS_STTS_CD: '01', SALS_STTS_NM: '영업/정상' }];
    const res = await recommend({
      anchor: { type: 'place', name: '성수역', lat: 37.5446, lng: 127.0561 },
      categories: ['cafe'],
      domestic: true,
      quality: true,
    });
    expect(res.json().categories.cafe.places[0].name).toBe('어니언 성수');
  });

  it('해외: 평점은 순위에만, 리뷰 많은데 3.5 미만이면 빼고, 응답에는 평점을 넣지 않는다', async () => {
    aiPlaces = [];
    ratings = { g1: { rating: 3.1, userRatingCount: 500 } };
    const low = await recommend({
      anchor: { type: 'place', name: '신주쿠역', lat: 35.6896, lng: 139.7006 },
      categories: ['food'],
      quality: true,
    });
    expect(low.json().categories.food.places.map((p: { name: string }) => p.name)).not.toContain(
      '이치란 신주쿠',
    );
    expect(urls.find((u) => u.includes('/v1/places/g1'))).toBeDefined();
    // 평점이 좋으면 남고, 응답에 평점 칸이 없다
    ratings = { g1: { rating: 4.6, userRatingCount: 2000 } };
    const good = await recommend({
      anchor: { type: 'place', name: '신주쿠역', lat: 35.6896, lng: 139.7006 },
      categories: ['cafe'],
      quality: true,
    });
    const text = good.body;
    expect(text).toContain('이치란 신주쿠');
    expect(text).not.toMatch(/"rating"|userRatingCount|"q":/);
  });
});

describe('평점 조회 사용량', () => {
  it('장소 상세와 같은 Google SKU로 함께 세고, 합쳐서 95%가 되면 멈춘다', async () => {
    const { initApiUsage, trackApi, apiAllowed } = await import('../src/services/apiUsage');
    initApiUsage(openDb(':memory:'));
    trackApi('google_places_details', 940);
    expect(apiAllowed('google_places_rating')).toBe(true);
    trackApi('google_places_rating', 10);
    // 상세 940 + 평점 10 = 950 (월 1,000회의 95%)
    expect(apiAllowed('google_places_rating')).toBe(false);
    expect(apiAllowed('google_places_details')).toBe(false);
  });
});

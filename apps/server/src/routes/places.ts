import { randomUUID } from 'node:crypto';
import { rankPlaces, type PlaceDetails, type PlaceSummary } from '@trippocket/shared';
import type { FastifyInstance } from 'fastify';
import * as z from 'zod/mini';
import type { Config } from '../config';
import type { Db } from '../db/database';
import { requireUser } from '../auth/session';
import {
  autocompleteGoogle,
  geoapifyLocalName,
  googleBasicDetails,
  googleDetails,
  googleLocalName,
  searchGeoapify,
  searchGoogle,
  searchKakao,
  searchNaver,
} from '../services/places';
import { naverSearchKeys } from '../services/naverBlog';
import { findStations } from '../services/stations';
import { osmHours } from '../services/osmHours';
import { apiAllowed } from '../services/apiUsage';
import { statsRepo } from '../repositories/statsRepo';
import { seoulToday, userDailyRepo } from '../repositories/userDailyRepo';
import { fetchStaticMap, STATIC_MAP_MAX_POINTS } from '../services/staticMap';

/**
 * 사람마다 하루 검색 수 (카카오·네이버는 하루 무료량이 있어서).
 * Google 장소(검색·상세·현지어 이름)는 **월 단위로 과금**되므로 하루 한도 없이 월 무료량의 90%에서 자동 중지만
 * (services/apiUsage.ts, 사용자 결정 2026-10-26)
 */
const PER_USER = { search: 300 } as const;
type Kind = keyof typeof PER_USER;

/** 같은 검색 반복 방지 (메모리 10분, 약관 범위 안 — 평점·영업시간은 캐시하지 않음) */
const cache = new Map<string, { exp: number; value: PlaceSummary[] }>();

/**
 * 장소 검색 프록시 (docs/10 §3.1, 로그인 필요). 국내 = 카카오·네이버(무료), 해외 = Google(무료 한도).
 * 좌표(여행지 기준)는 요청 본문으로만 받는다 — URL·로그에 남지 않게
 */
export function placesRoutes(app: FastifyInstance, config: Config, db: Db): void {
  const auth = { preHandler: requireUser(db) };
  const stats = statsRepo(db);
  const naverKeys = naverSearchKeys(config);
  const today = () => seoulToday();
  const used = (userId: string, kind: Kind | `all-${Kind}`) =>
    (
      db
        .prepare('SELECT count FROM places_usage WHERE user_id = ? AND date = ? AND kind = ?')
        .get(userId, today(), kind) as { count: number } | undefined
    )?.count ?? 0;
  const bump = (userId: string, kind: string) =>
    db
      .prepare(
        `INSERT INTO places_usage (user_id, date, kind, count) VALUES (?, ?, ?, 1)
         ON CONFLICT (user_id, date, kind) DO UPDATE SET count = count + 1`,
      )
      .run(userId, today(), kind);
  /** 사람마다 하루 검색 수가 남았나 */
  const allowed = (userId: string, kind: Kind) => used(userId, kind) < PER_USER[kind];

  const Body = z.object({
    q: z.string().check(z.minLength(1), z.maxLength(60)),
    scope: z.enum(['domestic', 'overseas']),
    near: z.optional(z.object({ lat: z.number(), lng: z.number() })),
  });

  // 해외 역·터미널 (예약 기차·버스 출발/도착역, 2026-11-03) — 도시 이름 또는 여행지 좌표(본문으로만)
  const StationBody = z.object({
    city: z.optional(z.string().check(z.maxLength(60))),
    cc: z.optional(z.string().check(z.regex(/^[A-Z]{2}$/))),
    near: z.optional(z.object({ lat: z.number(), lng: z.number() })),
    kind: z.enum(['train', 'subway', 'bus']),
  });
  app.post('/api/places/stations', auth, async (req, reply) => {
    const body = StationBody.safeParse(req.body);
    if (!body.success || (!body.data.city?.trim() && !body.data.near))
      return reply.code(400).send({ error: 'bad_request' });
    const userId = req.user!.userId;
    if (!allowed(userId, 'search'))
      return reply.code(429).send({ error: 'daily_limit', feature: 'places_search' });
    if (!config.GEOAPIFY_KEY || !apiAllowed('geoapify'))
      return reply.code(503).send({ error: 'unavailable' });
    try {
      bump(userId, 'search');
      return { stations: await findStations(body.data, config.GEOAPIFY_KEY) };
    } catch (e) {
      req.log.warn({ err: String(e) }, 'station search failed');
      return reply.code(503).send({ error: 'unavailable' });
    }
  });

  app.post('/api/places/search', auth, async (req, reply) => {
    const body = Body.safeParse(req.body);
    if (!body.success) return reply.code(400).send({ error: 'bad_request' });
    const { q, scope, near } = body.data;
    const userId = req.user!.userId;
    if (!allowed(userId, 'search'))
      return reply.code(429).send({ error: 'daily_limit', feature: 'places_search' });
    const key = `${scope}|${q.trim().toLowerCase()}|${near ? `${near.lat.toFixed(1)},${near.lng.toFixed(1)}` : ''}`;
    const hit = cache.get(key);
    if (hit && hit.exp > Date.now()) {
      stats.bump('search', `${scope}.cache`);
      return { places: hit.value, google: false };
    }

    const found: PlaceSummary[] = [];
    let usedGoogle = false;
    /** 어느 백업으로 찾았나 (docs/23): 화면에 "다른 검색으로 찾았어요"·출처 표기 */
    let fallback: 'google_autocomplete' | 'geoapify' | undefined;
    /** Google을 써야 했는데 한도·중지로 못 씀 → 결과가 없으면 이유를 알려 준다 (빈 목록으로 조용히 끝내지 않게) */
    let googleBlocked: 'api_paused' | null = null;
    // 국내: 네이버 먼저, 결과가 없거나 실패하면 카카오. Google은 쓰지 않는다 (사용자 결정 2026-11-02)
    if (scope === 'domestic') {
      if (naverKeys) found.push(...(await searchNaver(q, naverKeys).catch(() => [])));
      if (found.length === 0 && config.KAKAO_CLIENT_ID)
        found.push(...(await searchKakao(q, config.KAKAO_CLIENT_ID, near).catch(() => [])));
      if (found.length === 0 && !apiAllowed('naver_search') && !apiAllowed('kakao_keyword'))
        return reply.code(503).send({ error: 'api_paused', api: 'naver_search' });
    }
    // 해외는 Google (무료 한도 안에서만).
    // 이번 달 무료량을 다 쓰면 남은 기간은 백업으로: Google 자동완성(무료 1만) → Geoapify(하루 3,000) (사용자 결정 2026-10-26)
    const needGoogle = scope === 'overseas';
    const gkey = config.GOOGLE_PLACES_KEY;
    if (needGoogle && gkey && apiAllowed('google_places_search')) {
      try {
        found.push(...(await searchGoogle(q, gkey, near)));
        usedGoogle = true;
      } catch (e) {
        req.log.warn({ err: String(e) }, 'google search failed');
      }
    } else if (needGoogle && gkey) googleBlocked = 'api_paused';
    if (needGoogle && !usedGoogle && gkey && apiAllowed('google_autocomplete')) {
      try {
        found.push(...(await autocompleteGoogle(q, gkey, randomUUID(), near)));
        usedGoogle = true;
        fallback = 'google_autocomplete';
      } catch (e) {
        req.log.warn({ err: String(e) }, 'google autocomplete failed');
      }
    }
    if (needGoogle && !usedGoogle && config.GEOAPIFY_KEY && apiAllowed('geoapify')) {
      try {
        found.push(...(await searchGeoapify(q, config.GEOAPIFY_KEY, near)));
        fallback = 'geoapify';
      } catch (e) {
        req.log.warn({ err: String(e) }, 'geoapify search failed');
      }
    }
    bump(userId, 'search');
    if (found.length === 0 && googleBlocked === 'api_paused' && !fallback)
      return reply.code(503).send({ error: 'api_paused', api: 'google_places_search' });
    const places = rankPlaces(q, found);
    // 검색 결과가 없었던 비율 (검색어는 남기지 않음, ADR-0009)
    stats.bump('search', `${scope}.${places.length ? 'found' : 'empty'}`);
    if (fallback) stats.bump('search', `${scope}.${fallback}`);
    // 자동완성 결과는 세션이 한 번 쓰고 끝나므로 캐시하지 않는다
    if (fallback !== 'google_autocomplete') {
      cache.set(key, { exp: Date.now() + 600_000, value: places });
      if (cache.size > 500) cache.delete(cache.keys().next().value!);
    }
    return { places, google: usedGoogle, ...(fallback ? { fallback } : {}) };
  });

  // 일정표 상세 출력의 일차 지도 (2026-11-25): 번호 핀 + 순서선 그림. 서버는 그림을 저장하지 않고 바로 넘긴다.
  // p = "위도,경도,번호;…" (일정 장소 좌표 — 사용자 위치 아님), c = 노선 색 6자리. 한 사람 하루 60장
  const mapUsage = userDailyRepo(db, 'static_map');
  app.get<{ Querystring: { p?: string; c?: string } }>(
    '/api/maps/static',
    auth,
    async (req, reply) => {
      if (!config.GOOGLE_PLACES_KEY) return reply.code(503).send({ error: 'not_configured' });
      const color = /^[0-9a-fA-F]{6}$/.test(req.query.c ?? '') ? req.query.c! : '2F6BFF';
      const points = (req.query.p ?? '')
        .split(';')
        .map((s) => s.split(',').map(Number))
        .filter(
          (v): v is [number, number, number] =>
            v.length === 3 &&
            v.every(Number.isFinite) &&
            Math.abs(v[0]!) <= 90 &&
            Math.abs(v[1]!) <= 180 &&
            Number.isInteger(v[2]) &&
            v[2]! >= 1 &&
            v[2]! <= 99,
        )
        .slice(0, STATIC_MAP_MAX_POINTS)
        .map(([lat, lng, n]) => ({ lat, lng, n }));
      if (points.length === 0) return reply.code(400).send({ error: 'bad_request' });
      const userId = req.user!.userId;
      if (mapUsage.used(userId) >= 60) return reply.code(429).send({ error: 'static_map_daily' });
      if (!apiAllowed('google_static_maps')) return reply.code(503).send({ error: 'api_paused' });
      try {
        const img = await fetchStaticMap(points, color, config.GOOGLE_PLACES_KEY);
        mapUsage.bump(userId);
        // 같은 지도는 이 기기 브라우저가 하루 동안 다시 쓴다 (서버·공용 캐시에는 남기지 않음)
        return reply
          .header('cache-control', 'private, max-age=86400')
          .type(img.type)
          .send(img.body);
      } catch (e) {
        req.log.warn(`static map 실패: ${String(e).slice(0, 80)}`);
        return reply.code(502).send({ error: 'upstream' });
      }
    },
  );

  // 평점·영업시간: 고른 Google 장소를 볼 때만 (저장 금지, 매번 조회 — docs/10 §2.1)
  app.get<{ Params: { id: string } }>('/api/places/google/:id', auth, async (req, reply) => {
    if (!config.GOOGLE_PLACES_KEY) return reply.code(503).send({ error: 'not_configured' });
    if (!/^[\w-]{10,300}$/.test(req.params.id))
      return reply.code(400).send({ error: 'bad_request' });
    reply.header('cache-control', 'no-store');
    // 이번 달 무료량(월 1,000)을 다 쓰면: 트립포켓 후기 별점 + Google 지도 링크 (사용자 결정 2026-10-26, docs/23 §2)
    if (!apiAllowed('google_places_details')) return ourRating(req.params.id);
    return googleDetails(req.params.id, config.GOOGLE_PLACES_KEY);
  });

  /** 그 장소 트립포켓 후기의 종합 별점 평균 (숨긴 후기 제외) */
  function ourRating(placeId: string): PlaceDetails {
    const row = db
      .prepare(
        `SELECT AVG(json_extract(ratings_json, '$.overall')) AS avg, COUNT(*) AS n
         FROM reviews WHERE hidden = 0 AND place_key = ?
           AND json_extract(ratings_json, '$.overall') IS NOT NULL`,
      )
      .get(`g:${placeId}`) as { avg: number | null; n: number };
    return {
      source: 'trippocket',
      ...(row.n > 0 && row.avg !== null
        ? { rating: Math.round(row.avg * 10) / 10, userRatingCount: row.n }
        : {}),
      googleMapsUrl: `https://www.google.com/maps/place/?q=place_id:${encodeURIComponent(placeId)}`,
    };
  }

  // 자동완성 백업에서 고른 장소의 주소·좌표 (같은 세션 → 자동완성 요청 무료 처리, docs/23 §1)
  app.get<{ Params: { id: string }; Querystring: { session?: string } }>(
    '/api/places/google/:id/basic',
    auth,
    async (req, reply) => {
      if (!config.GOOGLE_PLACES_KEY) return reply.code(503).send({ error: 'not_configured' });
      const session = req.query.session;
      if (
        !/^[\w-]{10,300}$/.test(req.params.id) ||
        (session !== undefined && !/^[0-9a-f-]{36}$/.test(session))
      )
        return reply.code(400).send({ error: 'bad_request' });
      reply.header('cache-control', 'no-store');
      return googleBasicDetails(req.params.id, config.GOOGLE_PLACES_KEY, session);
    },
  );

  // 택시 카드 현지어 이름 (백업 포함): Google(월 5,000) → 다 쓰면 Geoapify 역지오코딩(좌표, 본문으로만 받음)
  const LocalBody = z.object({
    placeId: z.optional(z.string().check(z.regex(/^[\w-]{10,300}$/))),
    coords: z.optional(z.object({ lat: z.number(), lng: z.number() })),
    lang: z.string().check(z.regex(/^[a-z]{2,3}(-[A-Z]{2})?$/)),
  });
  app.post('/api/places/local', auth, async (req, reply) => {
    const body = LocalBody.safeParse(req.body);
    if (!body.success) return reply.code(400).send({ error: 'bad_request' });
    const { placeId, coords, lang } = body.data;
    reply.header('cache-control', 'no-store');
    const gkey = config.GOOGLE_PLACES_KEY;
    if (placeId && gkey && apiAllowed('google_places_local'))
      return googleLocalName(placeId, lang, gkey);
    if (coords && config.GEOAPIFY_KEY && apiAllowed('geoapify'))
      return { ...(await geoapifyLocalName(coords, lang, config.GEOAPIFY_KEY)), source: 'osm' };
    return reply.code(503).send({ error: 'api_paused', api: 'google_places_local' });
  });

  // 영업시간 OSM 백업 (실험실 osmHours, docs/23 §2): 네이버·카카오·OSM으로 고른 장소 — 좌표는 본문으로만, 로그에 쓰지 않음
  const OsmHoursBody = z.object({
    coords: z.object({
      lat: z.number().check(z.gte(-90), z.lte(90)),
      lng: z.number().check(z.gte(-180), z.lte(180)),
    }),
    name: z.string().check(z.maxLength(100)),
  });
  app.post('/api/places/osm-hours', auth, async (req, reply) => {
    const body = OsmHoursBody.safeParse(req.body);
    if (!body.success) return reply.code(400).send({ error: 'bad_request' });
    reply.header('cache-control', 'no-store');
    if (!apiAllowed('overpass'))
      return reply.code(503).send({ error: 'api_paused', api: 'overpass' });
    try {
      return await osmHours(body.data.coords, body.data.name);
    } catch {
      return reply.code(502).send({ error: 'upstream' });
    }
  });

  // 택시용 현지어 이름·주소 (docs/20 G4) — 월 무료량 자동 중지만
  app.get<{ Params: { id: string }; Querystring: { lang?: string } }>(
    '/api/places/google/:id/local',
    auth,
    async (req, reply) => {
      if (!config.GOOGLE_PLACES_KEY) return reply.code(503).send({ error: 'not_configured' });
      const lang = req.query.lang ?? '';
      if (!/^[\w-]{10,300}$/.test(req.params.id) || !/^[a-z]{2,3}(-[A-Z]{2})?$/.test(lang))
        return reply.code(400).send({ error: 'bad_request' });
      const local = await googleLocalName(req.params.id, lang, config.GOOGLE_PLACES_KEY);
      reply.header('cache-control', 'no-store');
      return local;
    },
  );
}

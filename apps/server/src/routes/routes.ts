import {
  inKorea,
  LegEtaBody,
  legMeasure,
  RouteEtaBody,
  type LegEta,
  type RouteEta,
} from '@trippocket/shared';
import type { FastifyInstance } from 'fastify';
import type { Config } from '../config';
import type { Db } from '../db/database';
import { requireUser } from '../auth/session';
import { apiAllowed } from '../services/apiUsage';
import {
  geoapifyDrive,
  geoapifyEta,
  geoapifyLeg,
  googleDrive,
  googleEta,
  googleLeg,
} from '../services/routes';
import {
  LEG_DAILY_LIMIT,
  legUsageRepo,
  ROUTE_DAILY_LIMIT,
  routeUsageRepo,
} from '../repositories/routeUsageRepo';

/**
 * 두 곳 사이 걸어서·대중교통 소요 시간 (+ drive: 자동차 시간·거리, 2026-11-13) (일정 화면 "다음 일정" 바·구간 시간).
 * 좌표는 본문으로만 받고(주소창·로그에 남지 않게) 저장하지 않는다
 */
export function routeEtaRoutes(app: FastifyInstance, config: Config, db: Db): void {
  const auth = {
    preHandler: requireUser(db),
    config: { rateLimit: { max: 30, timeWindow: '1 minute' } },
  };
  const usage = routeUsageRepo(db);
  app.post('/api/routes/eta', auth, async (req, reply) => {
    const body = RouteEtaBody.safeParse(req.body);
    if (!body.success) return reply.code(400).send({ error: 'bad_request' });
    const { from, to, google, live = false, drive = false } = body.data;
    reply.header('cache-control', 'no-store');
    // 한 사람 하루 50번 (자동 + 현재 위치, 2026-11-10). 다 쓰면 웹은 직선거리 어림으로 — 한도 팝업은 띄우지 않는다
    const userId = req.user!.userId;
    const n = usage.used(userId);
    if (n >= ROUTE_DAILY_LIMIT)
      return reply.code(429).send({ error: 'route_daily', limit: ROUTE_DAILY_LIMIT, left: 0 });
    usage.bump(userId);
    const left = ROUTE_DAILY_LIMIT - n - 1;
    const gkey = config.GOOGLE_PLACES_KEY;
    const okey = config.GEOAPIFY_KEY;
    // 자동차만 (사용자가 [자동차]를 고를 때, 2026-11-13) — 같은 하루 50번 안에서
    if (drive) {
      let d: RouteEta | null = null;
      if (gkey && apiAllowed('google_routes')) {
        try {
          d = await googleDrive(from, to, gkey, live);
        } catch (e) {
          req.log.warn(`google routes(drive) 실패: ${String(e)}`);
        }
      }
      if (d?.drive === undefined && !google && okey && apiAllowed('geoapify')) {
        try {
          d = await geoapifyDrive(from, to, okey, live);
        } catch (e) {
          req.log.warn(`geoapify routing(drive) 실패: ${String(e)}`);
        }
      }
      if (d?.drive !== undefined) return { ...d, left };
      return reply
        .code(503)
        .send({ error: 'no_route', api: google ? 'google_routes' : 'geoapify', left });
    }
    // 실제 길 기준 시간: 걷기·대중교통 모두 Google Routes가 먼저 (2026-10-27).
    // Google은 나라마다 빈 곳이 있다 — 일본은 대중교통 없음, 한국은 도보 없음 (2026-10-27 실제 응답 확인).
    // 빈 쪽은 Google 좌표가 아닐 때만 무료 Geoapify로 채운다 (Google 좌표는 다른 회사로 보내지 않는다 — 약관)
    let eta: RouteEta | null = null;
    if (gkey && apiAllowed('google_routes')) {
      try {
        const g = await googleEta(from, to, gkey, live);
        if (g.walk !== undefined || g.transit !== undefined) eta = g;
      } catch (e) {
        req.log.warn(`google routes 실패: ${String(e)}`);
      }
    }
    const missing = !eta || eta.walk === undefined || eta.transit === undefined;
    if (missing && !google && okey && apiAllowed('geoapify')) {
      try {
        const o = await geoapifyEta(from, to, okey, live);
        eta = eta ? { ...eta, walk: eta.walk ?? o.walk, transit: eta.transit ?? o.transit } : o;
      } catch (e) {
        req.log.warn(`geoapify routing 실패: ${String(e)}`);
      }
    }
    if (eta && (eta.walk !== undefined || eta.transit !== undefined)) return { ...eta, left };
    return (
      reply
        .code(503)
        // 웹이 직선거리 어림으로 대신하므로 한도 팝업(api_paused)을 띄우지 않는다 (대체 기능 있음, 2026-10-27)
        .send({ error: 'no_route', api: google ? 'google_routes' : 'geoapify', left })
    );
  });

  // 일정 사이 이동 수단으로 재기 (사용자 요청 2026-12-07): 고른 뒤 한 번·[다시 재기]만 — 한 사람 하루 50번(길 조회와 따로, 사용자 결정)
  const legUsage = legUsageRepo(db);
  app.post('/api/routes/leg', auth, async (req, reply) => {
    const body = LegEtaBody.safeParse(req.body);
    if (!body.success) return reply.code(400).send({ error: 'bad_request' });
    const { from, to, google, modes, depart } = body.data;
    const measure = legMeasure(modes);
    if (!measure) return reply.code(400).send({ error: 'bad_request' });
    reply.header('cache-control', 'no-store');
    const userId = req.user!.userId;
    const n = legUsage.used(userId);
    if (n >= LEG_DAILY_LIMIT)
      return reply.code(429).send({ error: 'leg_daily', limit: LEG_DAILY_LIMIT, left: 0 });
    legUsage.bump(userId);
    const left = LEG_DAILY_LIMIT - n - 1;
    const gkey = config.GOOGLE_PLACES_KEY;
    const okey = config.GEOAPIFY_KEY;
    let eta: LegEta | null = null;
    // 한국 안 차 길은 Google에 없다 → 부르지 않는다 (무료량 아끼기, 2026-12-15)
    const krDrive = measure.kind === 'drive' && inKorea(from) && inKorea(to);
    if (gkey && apiAllowed('google_routes') && !krDrive) {
      try {
        eta = await googleLeg(from, to, measure, gkey, depart);
      } catch (e) {
        req.log.warn(`google routes(leg) 실패: ${String(e)}`);
      }
    }
    // Google에 길이 없으면(한국 걷기 등) Google 좌표가 아닐 때만 Geoapify (약관)
    if (eta?.min === undefined && !google && okey && apiAllowed('geoapify')) {
      try {
        eta = await geoapifyLeg(from, to, measure, okey);
      } catch (e) {
        req.log.warn(`geoapify routing(leg) 실패: ${String(e)}`);
      }
    }
    // 길이 없어도 200 — 웹은 "경로 없음"과 직선거리
    return { ...(eta ?? { source: google ? 'google' : 'osm' }), left };
  });
}

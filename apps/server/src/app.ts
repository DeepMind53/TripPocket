import cookie from '@fastify/cookie';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import Fastify, { type FastifyInstance } from 'fastify';
import { timingSafeEqual } from 'node:crypto';
import { webOrigins, type Config } from './config';
import { requireUser } from './auth/session';
import { syncAdmins } from './auth/admins';
import type { Db } from './db/database';
import { adminRoutes } from './routes/admin';
import { authRoutes } from './routes/auth';
import { usageRoutes } from './routes/usage';
import { flightRoutes } from './routes/flights';
import { transportRoutes } from './routes/transport';
import { reviewPhotoRoutes } from './routes/reviewPhotos';
import { reviewRoutes } from './routes/reviews';
import { lodgingRoutes } from './routes/lodging';
import { pushRoutes } from './routes/push';
import { attachmentRoutes } from './routes/attachments';
import { tripPhotoRoutes } from './routes/tripPhotos';
import { alertRoutes } from './routes/alerts';
import { suggestionRoutes } from './routes/suggestions';
import { ApiPaused, initApiUsage, trackApi } from './services/apiUsage';
import { aiRoutes } from './routes/ai';
import { meRoutes } from './routes/me';
import { placesRoutes } from './routes/places';
import { routeEtaRoutes } from './routes/routes';
import { ocrRoutes } from './routes/ocr';
import { visionRoutes } from './routes/vision';
import { shareRoutes } from './routes/share';
import { syncRoutes } from './routes/sync';
import { statsRoutes } from './routes/stats';
import { messageRoutes } from './routes/messages';
import { observeRoutes } from './routes/observe';
import { observeRepo } from './repositories/observeRepo';
import { translateRoutes } from './routes/translate';
import { infoRoutes } from './routes/info';
import { krInfoRoutes } from './routes/krInfo';
import { labInfoRoutes } from './routes/labInfo';
import { statsRepo } from './repositories/statsRepo';
import { latestFx } from './services/fx';

export const PROXY_HEADER = 'x-tp-proxy';
/** 이보다 오래 걸린 요청은 경고 로그로 (동기화 진단, 2026-12-21) */
const SLOW_MS = 1_500;

/**
 * Fastify 앱 조립 (테스트에서는 inject로 바로 부른다).
 * 보안 기본값: docs/09 §7.2 — 본문 1MB, 보안 헤더, 요청 제한, 프록시 비밀 헤더, Origin 검사, 에러 내용 숨김
 */
export async function buildApp(config: Config, db: Db): Promise<FastifyInstance> {
  initApiUsage(db);
  syncAdmins(db, config);
  const app = Fastify({
    bodyLimit: 1024 * 1024,
    // Cloudflare 프록시 뒤 — 실제 접속 IP는 프록시가 알려 준다
    trustProxy: true,
    logger:
      config.NODE_ENV === 'test'
        ? false
        : {
            level: config.LOG_LEVEL,
            // 토큰·쿠키·이메일이 로그에 남지 않게 (docs/09 §7.2)
            redact: [
              'req.headers.cookie',
              'req.headers.authorization',
              `req.headers["${PROXY_HEADER}"]`,
            ],
          },
  });

  await app.register(helmet, {
    // API는 HTML을 주지 않는다 → 아무것도 허용하지 않는 CSP
    contentSecurityPolicy: { directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] } },
    hsts: { maxAge: 31_536_000, includeSubDomains: true },
  });
  await app.register(cookie);
  await app.register(rateLimit, { max: 300, timeWindow: '1 minute' });

  // 터널 주소로 직접 들어온 요청 거부: Cloudflare Pages 프록시만 비밀 헤더를 안다 (ADR-0006)
  const secret = Buffer.from(config.PROXY_SECRET);
  app.addHook('onRequest', async (req, reply) => {
    if (req.url === '/healthz') return;
    const got = Buffer.from(String(req.headers[PROXY_HEADER] ?? ''));
    if (got.length !== secret.length || !timingSafeEqual(got, secret)) {
      return reply.code(404).send({ error: 'not_found' });
    }
    // Cloudflare Pages Functions 무료 하루 10만 요청 — 프록시를 거쳐 온 요청 수 (API 사용량 화면)
    trackApi('cf_functions');
  });

  // CSRF: 상태를 바꾸는 요청은 웹앱 주소에서 온 것만 (docs/09 §7.2)
  app.addHook('onRequest', async (req, reply) => {
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return;
    if (!webOrigins(config).includes(req.headers.origin ?? '')) {
      return reply.code(403).send({ error: 'bad_origin' });
    }
  });

  // 사용 통계 (ADR-0009): 경로 패턴(값 없음)·결과·걸린 시간, 오늘 처음 쓴 사람 수. 누가 했는지는 남기지 않는다
  const stats = statsRepo(db);
  const observe = observeRepo(db);
  // 동기화 진단 (2026-12-21): 서버 처리 시간을 응답에 — 앱이 전체 시간과 비교해 터널·서버 중 어디가 느린지 본다
  app.addHook('onSend', async (_req, reply, payload) => {
    reply.header('server-timing', `app;dur=${Math.round(reply.elapsedTime)}`);
    return payload;
  });
  app.addHook('onResponse', async (req, reply) => {
    const route = req.routeOptions.url;
    if (!route || route === '/healthz') return;
    // 느린 요청은 경로 패턴(값·주소 없음)과 시간만 경고로 남긴다
    if (reply.elapsedTime > SLOW_MS)
      req.log.warn(
        { route: `${req.method} ${route}`, ms: Math.round(reply.elapsedTime) },
        'slow request',
      );
    try {
      stats.request(`${req.method} ${route}`, reply.statusCode, reply.elapsedTime, !!req.user);
      if (req.user) stats.markActive(req.user.userId);
      // 관찰 대상(ADR-0015)이면 사람별로도: 경로 패턴·결과·걸린 시간 (기록 보내기 요청 자체는 빼고)
      if (req.user && route !== '/api/observe/events' && observe.isObserved(req.user.userId))
        observe.addApi(
          req.user.userId,
          `${req.method} ${route}`,
          reply.statusCode,
          reply.elapsedTime,
        );
    } catch (e) {
      req.log.warn({ err: String(e) }, 'stats failed');
    }
  });

  app.setErrorHandler((error, req, reply) => {
    // 관리자가 멈췄거나 이번 달 자동 상한에 닿은 외부 API (API 사용량 화면)
    // 앱은 api(어느 외부 API인지)로 안내 팝업 문구를 고른다
    if (error instanceof ApiPaused)
      return reply.code(503).send({ error: 'api_paused', api: error.api });
    const err = error as { statusCode?: number; code?: string };
    const status = err.statusCode && err.statusCode < 500 ? err.statusCode : 500;
    if (status >= 500) req.log.error(error);
    // 스택·SQL 같은 내부 정보는 응답에 넣지 않는다
    return reply
      .code(status)
      .send({ error: status >= 500 ? 'server_error' : (err.code ?? 'bad_request') });
  });
  app.setNotFoundHandler((_req, reply) => reply.code(404).send({ error: 'not_found' }));

  authRoutes(app, config, db);
  meRoutes(app, db, config);
  adminRoutes(app, db, config);
  usageRoutes(app, db);
  syncRoutes(app, db);
  statsRoutes(app, db);
  observeRoutes(app, db);
  messageRoutes(app, db);
  translateRoutes(app, config, db);
  infoRoutes(app, config, db);
  krInfoRoutes(app, config, db);
  labInfoRoutes(app, config, db);
  aiRoutes(app, config, db);
  shareRoutes(app, db);
  placesRoutes(app, config, db);
  routeEtaRoutes(app, config, db);
  ocrRoutes(app, config, db);
  visionRoutes(app, config, db);
  flightRoutes(app, config, db);
  transportRoutes(app, config, db);
  reviewRoutes(app, config, db);
  reviewPhotoRoutes(app, config, db);
  lodgingRoutes(app, db, config);
  pushRoutes(app, config, db);
  attachmentRoutes(app, config, db);
  tripPhotoRoutes(app, config, db);
  suggestionRoutes(app, config, db);
  alertRoutes(app, config, db);

  // 환율: 로그인한 사람만 (2026-10-24), 사람당 제한, 1시간 캐시 (docs/12 §2.2)
  app.get(
    '/api/fx/latest',
    { preHandler: requireUser(db), config: { rateLimit: { max: 60, timeWindow: '1 minute' } } },
    async (_req, reply) => {
      const fx = latestFx(db);
      if (!fx) return reply.code(404).send({ error: 'no_rates' });
      reply.header('cache-control', 'private, max-age=3600');
      return fx;
    },
  );

  // 상태 확인 (외부 모니터용, 프록시 없이도 응답) — 내부 정보는 내보내지 않는다
  app.get('/healthz', async () => {
    db.prepare('SELECT 1').get();
    return { ok: true };
  });

  return app;
}

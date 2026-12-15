import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import * as z from 'zod/mini';
import type { Config } from '../config';
import type { Db } from '../db/database';
import { requireUser } from '../auth/session';
import { ApiPaused } from '../services/apiUsage';
import { airportParking, isParkingAirport } from '../services/airportParking';
import { fxHistory } from '../services/fxHistory';
import { fxTrendAny, tourNear, wikiNear } from '../services/labMore';

const Point = z.object({
  lat: z.number().check(z.gte(-90), z.lte(90)),
  lng: z.number().check(z.gte(-180), z.lte(180)),
});

/**
 * 실험실 공개 정보 (2026-12-14) — 로그인 필요. 여행 데이터가 아니라 공공 정보라 여행 멤버십은 묻지 않는다.
 * 좌표는 여행지·일정 장소(사용자 현재 위치 아님)이고 주소에 남지 않게 본문(POST)으로만 받는다. 서버는 거리 계산에만 쓰고 저장·기록하지 않는다
 */
export function labInfoRoutes(app: FastifyInstance, config: Config, db: Db): void {
  const user = {
    preHandler: requireUser(db),
    config: { rateLimit: { max: 60, timeWindow: '1 minute' } },
  };
  /** 외부 API 실패·중지·키 없음 → 503 (앱은 그 칸만 비움) */
  const unavailable = (req: FastifyRequest, reply: FastifyReply, err: unknown) => {
    if (!(err instanceof ApiPaused)) req.log.warn({ err: String(err) }, 'lab info api failed');
    return reply.code(503).send({ error: 'unavailable' });
  };

  // 국내 공항 주차장 — 공항 코드만
  app.get<{ Params: { airport: string } }>(
    '/api/labs/parking/:airport',
    user,
    async (req, reply) => {
      const airport = req.params.airport;
      if (!isParkingAirport(airport)) return reply.code(400).send({ error: 'bad_request' });
      if (!config.DATA_GO_KR_KEY) return reply.code(503).send({ error: 'unavailable' });
      try {
        return { lots: await airportParking(airport, config.DATA_GO_KR_KEY) };
      } catch (err) {
        return unavailable(req, reply, err);
      }
    },
  );

  // 국내 일정 장소 근처 관광지·음식점 (관광공사) — 장소 좌표 하나
  app.post('/api/labs/tour-near', user, async (req, reply) => {
    const at = Point.safeParse(req.body);
    if (!at.success) return reply.code(400).send({ error: 'bad_request' });
    if (!config.DATA_GO_KR_KEY) return reply.code(503).send({ error: 'unavailable' });
    try {
      return { picks: await tourNear(at.data, config.DATA_GO_KR_KEY) };
    } catch (err) {
      return unavailable(req, reply, err);
    }
  });

  // 해외 일정 장소 근처 위키백과 명소 — 장소 좌표 하나
  app.post('/api/labs/wiki-near', user, async (req, reply) => {
    const at = Point.safeParse(req.body);
    if (!at.success) return reply.code(400).send({ error: 'bad_request' });
    try {
      return { picks: await wikiNear(at.data) };
    } catch (err) {
      return unavailable(req, reply, err);
    }
  });

  // 환율 2주 흐름 — 서버에 쌓인 고시 환율 (외부 호출 없음)
  app.get<{ Params: { currency: string } }>(
    '/api/labs/fx-trend/:currency',
    user,
    async (req, reply) => {
      const cur = req.params.currency;
      if (!/^[A-Z]{3}$/.test(cur)) return reply.code(400).send({ error: 'bad_request' });
      try {
        return { days: await fxTrendAny(db, cur) };
      } catch (err) {
        return unavailable(req, reply, err);
      }
    },
  );

  // 1년 중 지금 환율 — 서버가 날마다 쌓은 보조 환율 기록 (외부 호출 없음, 2026-12-15)
  app.get<{ Params: { currency: string } }>(
    '/api/labs/fx-year/:currency',
    user,
    async (req, reply) => {
      const cur = req.params.currency;
      if (!/^[A-Z]{3}$/.test(cur)) return reply.code(400).send({ error: 'bad_request' });
      return { days: fxHistory(db, cur) };
    },
  );
}
